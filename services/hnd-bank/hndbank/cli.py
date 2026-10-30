"""Command line for the HND question bank. Run from services/hnd-bank:

    .venv/bin/python -m hndbank ingest "<pdf or folder>" [...]   register + process PDFs (resumable)
    .venv/bin/python -m hndbank status                           every document with its status
    .venv/bin/python -m hndbank retry <doc_id|all-failed>        re-read only the pages that failed
    .venv/bin/python -m hndbank report <doc_id>                  the extraction report (QA issues included)
    .venv/bin/python -m hndbank review [--port 8765]             the local review website (compare, correct, approve)
    .venv/bin/python -m hndbank approve <doc_id> <exam_id> [--override "note"]
    .venv/bin/python -m hndbank reject <doc_id> <exam_id> --note "why"
    .venv/bin/python -m hndbank validate <bundle.json>           schema + QA checks on any bundle file
    .venv/bin/python -m hndbank export <out.json> [--flat]       all approved papers as one JSON bundle
    .venv/bin/python -m hndbank publish [--dry-run]              approved papers -> Supabase (database + storage)
    .venv/bin/python -m hndbank render <request.json> <out.pdf>  a student PDF from the local approved bundle
    .venv/bin/python -m hndbank serve                            the PDF service used by the BoshPlus server
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .env import load_env
from .pipeline import Workspace, flat_records
from .validate import check_bundle, load_bundle


def _pdfs(paths: list[str]) -> list[Path]:
    out: list[Path] = []
    for p in map(Path, paths):
        if p.is_dir():
            out += sorted(x for x in p.iterdir() if x.suffix.lower() == ".pdf")
        elif p.suffix.lower() == ".pdf" and p.is_file():
            out.append(p)
        else:
            print(f"skipped (not a PDF): {p}", file=sys.stderr)
    return out


def _reader():
    from .reader import GeminiReader

    return GeminiReader()


def cmd_ingest(a) -> int:
    ws = Workspace(a.work)
    files = _pdfs(a.paths)
    if not files:
        print("no PDF files given")
        return 2
    docs = [ws.register(f)["document"] for f in files]
    for d in docs:
        print(f"{d['id']}  {d['status']:<13} {d['page_count']:>3} pages  {d['filename']}")

    def run(d):
        try:
            ws.process(d["id"], _reader(), force=a.force, use_ocr=not a.no_ocr, progress=lambda m: print(m, flush=True))
        except Exception as e:  # the document is already marked failed with the reason
            print(f"{d['filename']}: FAILED: {e}", flush=True)

    with ThreadPoolExecutor(max_workers=max(1, a.jobs)) as pool:
        list(pool.map(run, docs))
    return cmd_status(a)


def cmd_status(a) -> int:
    ws = Workspace(a.work)
    for s in ws.documents():
        d = s["document"]
        r = ws.report(d["id"]) or {}
        print(f"{d['id']}  {d['status']:<13} pages {r.get('pages_processed', 0)}/{d['page_count']:<3} papers {len(r.get('papers', [])):<3} "
              f"questions {r.get('questions_extracted', 0):<4} review {r.get('questions_needing_review', 0):<4} failed {len(r.get('failed_pages', []))}  {d['filename']}"
              + (f"\n    error: {d['error']}" if d.get("error") else ""))
    return 0


def cmd_retry(a) -> int:
    ws = Workspace(a.work)
    targets = [s["document"]["id"] for s in ws.documents() if s["document"]["status"] == "failed" or any(p["status"] == "failed" for p in s["pages"].values())] \
        if a.doc == "all-failed" else [a.doc]
    for t in targets:
        try:
            ws.process(t, _reader(), progress=lambda m: print(m, flush=True))
        except Exception as e:
            print(f"{t}: FAILED: {e}")
    return cmd_status(a)


def cmd_report(a) -> int:
    ws = Workspace(a.work)
    print(json.dumps(ws.refresh_report(a.doc), ensure_ascii=False, indent=2))
    return 0


def cmd_set(a, status: str) -> int:
    ws = Workspace(a.work)
    try:
        ex = ws.set_exam_status(a.doc, a.exam, status, a.by, note=a.note or a.override, override=bool(a.override))
    except ValueError as e:
        print(e)
        return 1
    print(f"{ex['id']}: {ex['review_status']}")
    return 0


def cmd_validate(a) -> int:
    try:
        bundle = load_bundle(a.bundle)
    except ValueError as e:
        print(e)
        return 1
    issues = check_bundle(bundle, assets_dir=a.assets)
    for i in issues:
        print(f"{i['level']:<7} {i['code']:<26} {i['exam_id'] or '':<44} {i['message']}")
    errors = sum(1 for i in issues if i["level"] == "error")
    print(f"{len(bundle['exams'])} paper(s), {len(bundle['questions'])} question(s): {errors} error(s), {len(issues) - errors} warning(s)")
    return 1 if errors else 0


def cmd_export(a) -> int:
    ws = Workspace(a.work)
    bundle = ws.approved_bundle()
    out = flat_records(bundle) if a.flat else bundle
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {a.out}: {len(bundle['exams'])} approved paper(s), {len(bundle['questions'])} question(s)")
    return 0


def cmd_publish(a) -> int:
    from .publish import publish_approved

    ws = Workspace(a.work)
    result = publish_approved(ws, dry_run=a.dry_run, progress=lambda m: print(m, flush=True))
    print(json.dumps(result, indent=2))
    return 0


def cmd_render(a) -> int:
    from .render import RenderRequest, render_pdf
    from .store import LocalBank

    ws = Workspace(a.work)
    req = RenderRequest.from_json(json.loads(Path(a.request).read_text()))
    pdf, meta = render_pdf(req, LocalBank(ws))
    Path(a.out).write_bytes(pdf)
    print(f"wrote {a.out}: {meta['pages']} page(s), {meta['questions']} question(s)")
    return 0


def cmd_review(a) -> int:
    from .review_server import serve_review

    serve_review(Workspace(a.work), host=a.host, port=a.port, reviewer=a.by)
    return 0


def cmd_serve(a) -> int:
    from .service import serve

    serve(host=a.host, port=a.port)
    return 0


def main(argv: list[str] | None = None) -> int:
    load_env()
    p = argparse.ArgumentParser(prog="hndbank", description="BoshPlus HND past-question extraction and PDF generation")
    p.add_argument("--work", default=os.environ.get("HND_WORK_DIR"), help="workspace folder (default services/hnd-bank/work)")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("ingest", help="register and process PDFs")
    s.add_argument("paths", nargs="+")
    s.add_argument("--jobs", type=int, default=2, help="documents processed at the same time")
    s.add_argument("--force", action="store_true", help="read every page again, even cached ones")
    s.add_argument("--no-ocr", action="store_true", help="skip local Tesseract OCR even if installed")
    s.set_defaults(fn=cmd_ingest)
    sub.add_parser("status").set_defaults(fn=cmd_status)
    s = sub.add_parser("retry")
    s.add_argument("doc")
    s.set_defaults(fn=cmd_retry)
    s = sub.add_parser("report")
    s.add_argument("doc")
    s.set_defaults(fn=cmd_report)
    for name, status in (("approve", "verified"), ("reject", "rejected")):
        s = sub.add_parser(name)
        s.add_argument("doc")
        s.add_argument("exam")
        s.add_argument("--by", default=os.environ.get("HND_REVIEWER", "admin"))
        s.add_argument("--note")
        s.add_argument("--override", help="approve despite QA errors; the text is saved as the reason")
        s.set_defaults(fn=lambda a, st=status: cmd_set(a, st))
    s = sub.add_parser("validate")
    s.add_argument("bundle")
    s.add_argument("--assets", help="folder the asset paths are relative to (checks the files exist)")
    s.set_defaults(fn=cmd_validate)
    s = sub.add_parser("export")
    s.add_argument("out")
    s.add_argument("--flat", action="store_true", help="one self-contained record per question")
    s.set_defaults(fn=cmd_export)
    s = sub.add_parser("publish")
    s.add_argument("--dry-run", action="store_true")
    s.set_defaults(fn=cmd_publish)
    s = sub.add_parser("render")
    s.add_argument("request")
    s.add_argument("out")
    s.set_defaults(fn=cmd_render)
    s = sub.add_parser("review")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8765)
    s.add_argument("--by", default=os.environ.get("HND_REVIEWER", "admin"))
    s.set_defaults(fn=cmd_review)
    s = sub.add_parser("serve")
    s.add_argument("--host", default=os.environ.get("HOST", "0.0.0.0"))
    s.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8790")))
    s.set_defaults(fn=cmd_serve)
    a = p.parse_args(argv)
    return a.fn(a)
