"""The admin review website, run on the admin's own computer:  .venv/bin/python -m hndbank review

Upload PDFs, watch them process, compare each extracted paper with the scanned pages side by side, correct anything
(question JSON or paper details), approve or reject, retry failed pages, preview the student PDF, export JSON, and
publish approved papers to Supabase.

It listens on 127.0.0.1 only. Every change needs the session token printed in the page (stops other websites in the
same browser from posting to it).
"""

from __future__ import annotations

import json
import re
import secrets
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import unquote

from .pipeline import Workspace, flat_records

MAX_UPLOAD = 200 * 1024 * 1024
_jobs: dict[str, threading.Thread] = {}
_jobs_lock = threading.Lock()


def _start_job(ws: Workspace, doc_id: str, force: bool = False) -> bool:
    with _jobs_lock:
        t = _jobs.get(doc_id)
        if t and t.is_alive():
            return False

        def run():
            from .reader import GeminiReader

            try:
                ws.process(doc_id, GeminiReader(), force=force, progress=lambda m: print(m, flush=True))
            except Exception as e:  # noqa: BLE001 - recorded in the document's state as "failed"
                print(f"{doc_id}: FAILED: {e}", flush=True)

        t = threading.Thread(target=run, daemon=True)
        _jobs[doc_id] = t
        t.start()
        return True


def make_handler(ws: Workspace, token: str, reviewer: str):
    class Handler(BaseHTTPRequestHandler):
        server_version = "hnd-review"

        def log_message(self, fmt, *args):
            pass

        def _send(self, status: int, body: bytes, ctype: str, extra: dict[str, str] | None = None) -> None:
            self.send_response(status)
            self.send_header("content-type", ctype)
            self.send_header("content-length", str(len(body)))
            self.send_header("cache-control", "no-store")
            self.send_header("x-frame-options", "DENY")
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _json(self, value: Any, status: int = 200) -> None:
            self._send(status, json.dumps(value, ensure_ascii=False).encode(), "application/json; charset=utf-8")

        def _err(self, status: int, message: str) -> None:
            self._json({"error": message}, status)

        def _body(self) -> bytes:
            n = int(self.headers.get("content-length") or 0)
            if n > MAX_UPLOAD:
                raise ValueError("too large")
            return self.rfile.read(n)

        def do_GET(self):
            p = self.path.split("?")[0]
            try:
                if p == "/":
                    return self._send(200, PAGE.replace("__TOKEN__", token).replace("__REVIEWER__", reviewer).encode(), "text/html; charset=utf-8")
                if p == "/api/docs":
                    out = []
                    for s in ws.documents():
                        r = ws.report(s["document"]["id"]) or {}
                        out.append({**s["document"], "attempts": s["attempts"], "pages_processed": sum(1 for x in s["pages"].values() if x["status"] == "done"),
                                    "failed_pages": r.get("failed_pages", []), "questions": r.get("questions_extracted", 0),
                                    "needs_review": r.get("questions_needing_review", 0), "papers": r.get("papers", []),
                                    "running": bool(_jobs.get(s["document"]["id"]) and _jobs[s["document"]["id"]].is_alive())})
                    return self._json(out)
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})", p)
                if m:
                    d = m.group(1)
                    return self._json({"state": ws.state(d), "report": ws.report(d), "bundle": ws.bundle(d)})
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/page/(\d+)\.png", p)
                if m:
                    f = ws.doc_dir(m.group(1)) / "pages" / f"{int(m.group(2))}.png"
                    return self._send(200, f.read_bytes(), "image/png") if f.is_file() else self._err(404, "no page image")
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/(assets/[a-z0-9_.-]+/[a-z0-9_.-]+\.png)", p)
                if m:
                    f = ws.doc_dir(m.group(1)) / m.group(2)
                    return self._send(200, f.read_bytes(), "image/png") if f.is_file() else self._err(404, "no asset")
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/preview/([a-z0-9_.-]+)\.pdf", p)
                if m:
                    from .render import RenderRequest, render_pdf
                    from .store import LocalBank

                    pdf, _ = render_pdf(RenderRequest("original", exam_id=m.group(2)), LocalBank(ws, include_unapproved=True))
                    return self._send(200, pdf, "application/pdf")
                if p in ("/api/export", "/api/export-flat"):
                    b = ws.approved_bundle()
                    data = json.dumps(flat_records(b) if p.endswith("flat") else b, ensure_ascii=False, indent=2).encode()
                    return self._send(200, data, "application/json", {"content-disposition": f'attachment; filename="hnd-bank{"-flat" if p.endswith("flat") else ""}.json"'})
                return self._err(404, "not found")
            except (KeyError, FileNotFoundError) as e:
                return self._err(404, str(e))
            except Exception as e:  # noqa: BLE001
                return self._err(500, f"{type(e).__name__}: {e}")

        def do_POST(self):
            if not secrets.compare_digest(self.headers.get("x-review-token", ""), token):
                return self._err(403, "missing or wrong review token (reload the page)")
            p = self.path.split("?")[0]
            try:
                if p == "/api/upload":
                    name = Path(unquote(self.headers.get("x-filename", "upload.pdf"))).name
                    data = self._body()
                    if not data.startswith(b"%PDF"):
                        return self._err(400, f"{name} is not a PDF")
                    with tempfile.TemporaryDirectory() as tmp:
                        f = Path(tmp) / (name if name.lower().endswith(".pdf") else name + ".pdf")
                        f.write_bytes(data)
                        state = ws.register(f)
                    d = state["document"]["id"]
                    started = state["document"]["status"] in ("pending", "failed") and _start_job(ws, d)
                    return self._json({"document": state["document"], "started": started})
                body = json.loads(self._body() or b"{}")
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/(process|retry)", p)
                if m:
                    return self._json({"started": _start_job(ws, m.group(1), force=bool(body.get("force")))})
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/question", p)
                if m:
                    return self._json(ws.update_question(m.group(1), body, reviewer))
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/exam/([a-z0-9_.-]+)", p)
                if m:
                    return self._json(ws.update_exam(m.group(1), m.group(2), body, reviewer))
                m = re.fullmatch(r"/api/doc/(doc_[a-f0-9]{16})/exam/([a-z0-9_.-]+)/status", p)
                if m:
                    return self._json(ws.set_exam_status(m.group(1), m.group(2), body.get("status"), reviewer, note=body.get("note") or None,
                                                         override=bool(body.get("override"))))
                if p == "/api/publish":
                    from .publish import publish_approved

                    log: list[str] = []
                    result = publish_approved(ws, dry_run=bool(body.get("dryRun")), progress=log.append)
                    return self._json({**result, "log": log})
                return self._err(404, "not found")
            except (ValueError, KeyError, RuntimeError) as e:
                return self._err(400, str(e))
            except Exception as e:  # noqa: BLE001
                return self._err(500, f"{type(e).__name__}: {e}")

    return Handler


def serve_review(ws: Workspace, host: str = "127.0.0.1", port: int = 8765, reviewer: str = "admin") -> None:
    if host not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("The review website only runs on this computer (127.0.0.1).")
    token = secrets.token_urlsafe(24)
    httpd = ThreadingHTTPServer((host, port), make_handler(ws, token, reviewer))
    print(f"Review website: http://{host}:{port}/   (workspace {ws.root}, reviewer '{reviewer}'; Ctrl+C to stop)", flush=True)
    httpd.serve_forever()


PAGE = r"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HND bank review</title>
<style>
:root{--bg:#f6f7fb;--card:#fff;--ink:#16182b;--muted:#5f6378;--line:#e1e4ee;--accent:#3d5afe;--ok:#1b7f3a;--warn:#a26200;--err:#b3261e}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink)}
header{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:10px 16px;background:var(--card);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:2}
header h1{font-size:16px;margin:0;flex:1 1 220px}html,body{overflow-x:hidden}img{max-width:100%}button,.btn{font:inherit;padding:6px 12px;border-radius:8px;border:1px solid var(--line);background:#fff;cursor:pointer;color:var(--ink);text-decoration:none}
button.primary{background:var(--accent);color:#fff;border-color:var(--accent)}button.danger{color:var(--err)}button:disabled{opacity:.5}
main{display:grid;grid-template-columns:320px 1fr;min-height:calc(100vh - 50px)}aside{border-right:1px solid var(--line);background:var(--card);overflow:auto;max-height:calc(100vh - 50px);position:sticky;top:50px}
.doc{padding:10px 14px;border-bottom:1px solid var(--line);cursor:pointer}.doc:hover,.doc.sel{background:#eef1ff}.doc small{color:var(--muted);display:block}
.pill{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;background:#eceef5}.pill.verified{background:#dcf3e3;color:var(--ok)}.pill.failed{background:#fbe1df;color:var(--err)}.pill.needs_review{background:#fff1d6;color:var(--warn)}.pill.processing,.pill.pending{background:#e3e8ff;color:var(--accent)}
section{padding:16px}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:14px}
.issues div{padding:2px 0}.error{color:var(--err)}.warning{color:var(--warn)}
.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:start}.pages{position:sticky;top:60px;max-height:calc(100vh - 80px);overflow:auto}
.pages img{width:100%;border:1px solid var(--line);margin-bottom:8px;background:#fff}
.q{border-top:1px solid var(--line);padding:10px 0}.q .lab{font-weight:700}.q .flags span{font-size:12px;margin-right:6px;color:var(--warn)}
.q pre,.sub pre{white-space:pre-wrap;font:inherit;margin:2px 0}.sub{margin-left:22px;border-left:2px solid var(--line);padding-left:10px}
textarea{width:100%;min-height:220px;font:12px/1.4 ui-monospace,Menlo,monospace;border:1px solid var(--line);border-radius:8px;padding:8px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}input[type=text]{font:inherit;padding:6px;border:1px solid var(--line);border-radius:8px;flex:1;min-width:200px}
.figs img{max-width:100%;border:1px dashed var(--line)}.muted{color:var(--muted)}table.meta td{padding:2px 8px 2px 0;vertical-align:top}
@media (max-width:900px){main{grid-template-columns:1fr}.split{grid-template-columns:1fr}aside{position:static;max-height:40vh}.pages{position:static;max-height:none}header{position:static}}
</style></head><body>
<header><h1>HND question bank · review</h1><span class="muted">reviewer: __REVIEWER__</span>
<label class="btn">Upload PDFs<input id="up" type="file" accept="application/pdf" multiple hidden></label>
<a class="btn" href="/api/export">Export approved JSON</a><a class="btn" href="/api/export-flat">Flat JSON</a>
<button onclick="publish(true)">Publish (dry run)</button><button class="primary" onclick="publish(false)">Publish approved</button></header>
<main><aside id="docs"></aside><section id="view"><div class="card muted">Upload HND PDFs, or pick a document on the left.</div></section></main>
<script>
const TOKEN="__TOKEN__";let cur=null,data=null,curExam=null;
const $=s=>document.querySelector(s);const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
async function api(path,opt={}){const r=await fetch(path,{...opt,headers:{...(opt.headers||{}),"x-review-token":TOKEN}});const j=await r.json().catch(()=>({error:r.statusText}));if(!r.ok)throw new Error(j.error||r.statusText);return j}
const post=(p,b)=>api(p,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b||{})});
$("#up").onchange=async e=>{for(const f of e.target.files){try{await api("/api/upload",{method:"POST",headers:{"x-filename":encodeURIComponent(f.name)},body:await f.arrayBuffer()})}catch(err){alert(f.name+": "+err.message)}}e.target.value="";loadDocs()};
async function loadDocs(){const docs=await api("/api/docs");$("#docs").innerHTML=docs.map(d=>`<div class="doc ${d.id===cur?"sel":""}" onclick="openDoc('${d.id}')"><b>${esc(d.filename)}</b>
<small><span class="pill ${d.status}">${d.running?"processing":d.status}</span> pages ${d.pages_processed}/${d.page_count} · ${d.papers.length} paper(s) · ${d.questions} questions · ${d.needs_review} flagged${d.failed_pages.length?` · <span class=error>${d.failed_pages.length} failed page(s)</span>`:""}</small>
${d.error?`<small class=error>${esc(d.error)}</small>`:""}</div>`).join("")||'<div class="doc muted">No documents yet.</div>';
if(docs.some(d=>d.running||d.status==="processing"))setTimeout(loadDocs,4000)}
async function openDoc(id,keepExam){cur=id;data=await api("/api/doc/"+id);if(!keepExam)curExam=null;loadDocs();render()}
function render(){const s=data.state.document,r=data.report||{},b=data.bundle;let h=`<div class="card"><div class="row"><h2 style="margin:0;flex:1">${esc(s.filename)}</h2><span class="pill ${s.status}">${s.status}</span>
<button onclick="retry(false)">Retry failed pages</button><button class="danger" onclick="retry(true)">Re-read everything</button></div>
<p class="muted">${r.pages_processed??0}/${s.page_count} pages read · ${r.questions_extracted??0} questions (+${r.subquestions_extracted??0} parts) · ${r.questions_needing_review??0} flagged for review · reader ${esc(r.reader||data.state.reader||"-")} · attempts ${data.state.attempts}</p>
${(r.failed_pages||[]).length?`<p class=error>Failed pages: ${r.failed_pages.join(", ")}</p>`:""}${(r.skipped_pages||[]).length?`<p class=muted>Skipped (cover/blank): ${r.skipped_pages.map(p=>p.page).join(", ")}</p>`:""}
<div class="row">${(b?.exams||[]).map(e=>`<button class="${e.id===curExam?"primary":""}" onclick="pick('${e.id}')">${esc(e.exam_year??"?")} · ${esc(e.subject||e.specialty||"unknown paper")} <span class="pill ${e.review_status}">${e.review_status}</span></button>`).join("")}</div></div>`;
const docIssues=(r.issues||[]).filter(i=>!i.exam_id);if(docIssues.length)h+=`<div class="card issues">${docIssues.map(i=>`<div class="${i.level}">${i.level}: ${esc(i.message)}</div>`).join("")}</div>`;
if(curExam&&b)h+=examView(b.exams.find(e=>e.id===curExam),b,r);$("#view").innerHTML=h}
function pick(id){curExam=id;render();window.scrollTo(0,0)}
function node(n,ex){return `<div class="sub" id="n-${n.id}"><span class="lab">${esc(n.label)}</span> ${n.marks_text?`<b>${esc(n.marks_text)}</b>`:n.marks!=null?`<b>(${n.marks})</b>`:""}<pre>${esc(n.text)}</pre>
${n.options.map(o=>`<div>${esc(o.label)}. ${esc(o.text)}</div>`).join("")}${tables(n)}${figs(n)}${n.unreadable.map(u=>`<div class=warning>unreadable (p${u.source_page}): ${esc(u.description)}</div>`).join("")}${n.subquestions.map(s=>node(s,ex)).join("")}</div>`}
function tables(n){return n.tables.map(t=>`<table border=1 cellpadding=3 style="border-collapse:collapse;margin:4px 0">${t.rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`).join("")}
function figs(n){const assets=data.bundle.assets;return `<div class=figs>${n.diagrams.map(d=>{const a=assets.find(x=>x.id===d.asset_id);return a?`<img src="/api/doc/${cur}/${a.path}"><div class=muted>${esc(d.caption||"")} (page ${d.source_page})</div>`:`<div class=error>missing figure ${esc(d.asset_id)}</div>`}).join("")}</div>`}
function examView(ex,b,r){const qs=b.questions.filter(q=>q.exam_id===ex.id).sort((a,c)=>a.position-c.position);const issues=(r.issues||[]).filter(i=>i.exam_id===ex.id);
const meta=["authority","exam_title","exam_year","exam_session","specialty","specialty_codes","subject","subject_code","paper_number","paper_type","duration","duration_minutes","total_marks","credit","language","general_instructions","sections"];
const metaObj=Object.fromEntries(meta.map(k=>[k,ex[k]]));
return `<div class="card"><div class="row"><h3 style="margin:0;flex:1">${esc(ex.subject||"Unknown paper")} · ${esc(ex.exam_year??"year?")} <span class="pill ${ex.review_status}">${ex.review_status}</span></h3>
<a class="btn" target="_blank" href="/api/doc/${cur}/preview/${ex.id}.pdf">Preview student PDF</a></div>
<p class="muted">${esc(ex.id)} · pages ${ex.source_pages.join(", ")} · ${qs.length} questions · confidence ${ex.extraction_confidence??"?"}${ex.approved_by?` · approved by ${esc(ex.approved_by)} ${esc(ex.approved_at)}`:""}</p>
<div class="issues">${issues.map(i=>`<div class="${i.level}">${i.level}: ${esc(i.message)}${i.question_id?` <a href="#q-${i.question_id}">→</a>`:""}</div>`).join("")||'<div class="muted">No QA issues.</div>'}</div>
<div class="row" style="margin-top:10px"><input type="text" id="note" placeholder="Note (required to reject, or to approve despite errors)">
<button class="primary" onclick="setStatus('verified',false)">Approve</button><button onclick="setStatus('verified',true)">Approve despite errors</button>
<button class="danger" onclick="setStatus('rejected')">Reject</button><button onclick="setStatus('needs_review')">Back to review</button></div>
<details style="margin-top:10px"><summary>Edit paper details</summary><textarea id="meta">${esc(JSON.stringify(metaObj,null,2))}</textarea><button onclick="saveMeta()">Save paper details</button></details></div>
<div class="split"><div class="card pages"><b>Original scan</b>${ex.source_pages.map(p=>`<div class=muted>page ${p}</div><img loading=lazy src="/api/doc/${cur}/page/${p}.png">`).join("")}</div>
<div class="card"><b>Extracted</b>${qs.map(q=>`<div class="q" id="q-${q.id}"><div class="row"><span class="lab" style="flex:1">${esc(q.question_number)} · page ${q.source_pages.join(", ")} ${q.section_id?`· ${esc((ex.sections.find(s=>s.id===q.section_id)||{}).label||"")}`:""}</span>
<span class="flags">${q.review_flags.map(f=>`<span>${esc(f)}</span>`).join("")}</span><button onclick="edit('${q.id}')">Edit</button></div>${node(q,ex)}<div id="ed-${q.id}"></div></div>`).join("")}</div></div>`}
function edit(id){const q=data.bundle.questions.find(x=>x.id===id);const el=$("#ed-"+CSS.escape(id));el.innerHTML=`<textarea>${esc(JSON.stringify(q,null,2))}</textarea><div class=row><button class=primary onclick="saveQ('${id}')">Save correction</button><button onclick="this.closest('div[id^=ed-]').innerHTML=''">Cancel</button></div>`}
async function saveQ(id){try{await post(`/api/doc/${cur}/question`,JSON.parse($("#ed-"+CSS.escape(id)+" textarea").value));await openDoc(cur,true)}catch(e){alert(e.message)}}
async function saveMeta(){try{await post(`/api/doc/${cur}/exam/${curExam}`,JSON.parse($("#meta").value));await openDoc(cur,true)}catch(e){alert(e.message)}}
async function setStatus(status,override){const note=$("#note").value.trim();if((status==="rejected"||override)&&!note)return alert("Write a note first.");
try{await post(`/api/doc/${cur}/exam/${curExam}/status`,{status,note,override:!!override});await openDoc(cur,true)}catch(e){alert(e.message)}}
async function retry(force){if(force&&!confirm("Read every page again with the AI reader? Reviewer edits on this document will be lost."))return;try{await post(`/api/doc/${cur}/${force?"process":"retry"}`,{force});loadDocs()}catch(e){alert(e.message)}}
async function publish(dry){if(!dry&&!confirm("Publish every approved paper to Supabase now?"))return;try{const r=await post("/api/publish",{dryRun:dry});alert((r.log||[]).join("\n")||JSON.stringify(r.published,null,1))}catch(e){alert(e.message)}}
loadDocs();
</script></body></html>"""
