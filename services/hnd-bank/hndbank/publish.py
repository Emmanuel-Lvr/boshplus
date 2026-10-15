"""Publishing approved papers: source PDF and figures to Supabase Storage, records to the database.

Only papers a reviewer marked "verified" are sent, and synthetic bundles never are. Each paper is written by one database
call (hnd_publish_exam) that replaces that paper as a whole, so publishing again after a correction updates it in place.
"""

from __future__ import annotations

from typing import Any, Callable

from .pipeline import Workspace
from .store import Supabase
from .validate import blocking, schema_errors, walk


def search_text(q: dict[str, Any]) -> str:
    parts = []
    for node in walk(q):
        parts.append(node.get("text", ""))
        parts += [o.get("text", "") for o in node.get("options", [])]
        for t in node.get("tables", []):
            parts += [" ".join(r) for r in t.get("rows", [])]
    return "\n".join(p for p in parts if p)[:20000]


def publish_approved(ws: Workspace, db: Supabase | None = None, dry_run: bool = False, progress: Callable[[str], None] = print) -> dict[str, Any]:
    bundle = ws.approved_bundle()
    if bundle.get("synthetic"):
        raise ValueError("synthetic bundles are never published")
    errs = schema_errors(bundle)
    if errs:
        raise ValueError("the approved bundle does not match the schema: " + "; ".join(errs[:5]))
    if not bundle["exams"]:
        progress("nothing approved yet: approve papers in `hndbank review` first")
        return {"published": [], "dry_run": dry_run}
    db = db if db is not None or dry_run else Supabase()
    docs = {d["id"]: d for d in bundle["documents"]}
    out = []
    for doc_id, doc in docs.items():
        report = ws.report(doc_id) or {}
        exams = [e for e in bundle["exams"] if e["document_id"] == doc_id]
        progress(f"{doc['filename']}: {len(exams)} approved paper(s)")
        if not dry_run:
            db.upload(doc["storage_path"], (ws.doc_dir(doc_id) / "source.pdf").read_bytes(), "application/pdf")
        for ex in exams:
            # A paper approved with an override note still has its errors recorded in the report; say so here too.
            errors = blocking(report.get("issues", []), ex["id"])
            qs = [dict(q, search_text=search_text(q)) for q in bundle["questions"] if q["exam_id"] == ex["id"]]
            assets = [a for a in bundle["assets"] if a["exam_id"] == ex["id"]]
            if dry_run:
                out.append({"exam": ex["id"], "questions": len(qs), "assets": len(assets), "override_errors": len(errors), "dry_run": True})
                continue
            for a in assets:
                db.upload(a["path"], (ws.doc_dir(doc_id) / a["path"]).read_bytes(), "image/png")
            doc_row = {**doc, "report": {k: report.get(k) for k in ("pages_total", "pages_processed", "failed_pages", "questions_extracted", "questions_needing_review", "generated_at")}}
            result = db.rpc("hnd_publish_exam", {"p_document": doc_row, "p_exam": ex, "p_questions": qs, "p_assets": assets})
            if result.get("duplicate_of"):
                progress(f"  note: {ex['id']} looks like {result['duplicate_of']}, already in the bank (both kept)")
            progress(f"  published {ex['id']}: {result['questions']} question(s), {result['assets']} figure(s)")
            out.append({**result, "override_errors": len(errors)})
    return {"published": out, "dry_run": dry_run}
