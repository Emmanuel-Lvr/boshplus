"""Processing a PDF end to end, and the local workspace that holds the results until they are approved.

    work/documents/<document_id>/
        source.pdf          a copy of the uploaded PDF (the id is its SHA-256, so the same file is never processed twice)
        state.json          status (pending|processing|needs_review|verified|failed), attempts, per-page status, errors
        pages/<n>.png       page images (reader input and the review screen's "original" side)
        pages/<n>.json      the reader's normalized answer for that page (a cache: retries only redo failed pages)
        extraction.json     the bundle (hnd-bank schema) for this PDF: exams, questions, assets
        extras.json         reader-side evidence for QA (question numbers seen on the pages, OCR counts)
        report.json         the extraction report: pages, questions, warnings, failed pages, what needs review
        assets/...          cropped figures, at the same relative path they get in storage
        edits.jsonl         every reviewer change, for audit

Retrying a document re-reads only the failed pages and rebuilds with the same ids, so it never duplicates questions.
"""

from __future__ import annotations

import json
import os
import shutil
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import pymupdf

from . import ids
from .assemble import PageReading, assemble, formulas_in
from .reader import PageReader, ReaderError, normalize_page
from .source import count_question_numbers, crop_png, read_page
from .validate import blocking, check_bundle, schema_errors, walk

STATUSES = ("pending", "processing", "needs_review", "verified", "failed")


def now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def default_work_dir() -> Path:
    return Path(os.environ.get("HND_WORK_DIR") or Path(__file__).resolve().parent.parent / "work")


def _write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def _read_json(path: Path, default: Any = None) -> Any:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


class Workspace:
    def __init__(self, root: str | Path | None = None):
        self.root = Path(root) if root else default_work_dir()
        (self.root / "documents").mkdir(parents=True, exist_ok=True)

    def doc_dir(self, doc_id: str) -> Path:
        if not doc_id.startswith("doc_") or "/" in doc_id or ".." in doc_id:
            raise ValueError(f"not a document id: {doc_id}")
        return self.root / "documents" / doc_id

    # ------------------------------------------------------------------ registry

    def register(self, pdf_path: str | Path) -> dict[str, Any]:
        """Adds a PDF (status pending). Registering the same file again returns the existing record."""
        pdf_path = Path(pdf_path)
        digest = ids.sha256_file(pdf_path)
        doc_id = ids.document_id(digest)
        d = self.doc_dir(doc_id)
        state = _read_json(d / "state.json")
        if state:
            return state
        d.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(pdf_path, d / "source.pdf")
        with pymupdf.open(d / "source.pdf") as doc:
            pages = doc.page_count
        state = {
            "document": {"id": doc_id, "filename": pdf_path.name, "sha256": digest, "page_count": pages, "status": "pending",
                         "storage_path": f"sources/{doc_id}.pdf", "error": None},
            "attempts": 0, "pages": {}, "created_at": now(), "updated_at": now(), "reader": None,
        }
        _write_json(d / "state.json", state)
        return state

    def state(self, doc_id: str) -> dict[str, Any]:
        s = _read_json(self.doc_dir(doc_id) / "state.json")
        if not s:
            raise KeyError(f"unknown document {doc_id}")
        return s

    def save_state(self, doc_id: str, state: dict[str, Any]) -> None:
        state["updated_at"] = now()
        _write_json(self.doc_dir(doc_id) / "state.json", state)

    def documents(self) -> list[dict[str, Any]]:
        out = []
        for d in sorted((self.root / "documents").iterdir()):
            s = _read_json(d / "state.json")
            if s:
                out.append(s)
        return out

    def bundle(self, doc_id: str) -> dict[str, Any] | None:
        return _read_json(self.doc_dir(doc_id) / "extraction.json")

    def extras(self, doc_id: str) -> dict[str, Any]:
        return _read_json(self.doc_dir(doc_id) / "extras.json", {})

    def report(self, doc_id: str) -> dict[str, Any] | None:
        return _read_json(self.doc_dir(doc_id) / "report.json")

    # ------------------------------------------------------------------ processing

    def process(self, doc_id: str, reader: PageReader, force: bool = False, use_ocr: bool = True,
                progress: Callable[[str], None] = lambda m: None) -> dict[str, Any]:
        d = self.doc_dir(doc_id)
        state = self.state(doc_id)
        doc = state["document"]
        if doc["status"] == "verified" and not force:
            progress(f"{doc['filename']}: already verified; use --force to process it again")
            return state
        if (d / "edits.jsonl").exists():
            if not force:
                raise RuntimeError(f"{doc['filename']} has reviewer edits; processing again would discard them. Use --force to do it anyway.")
            # Keep the audit trail of the discarded review, under a dated name.
            (d / "edits.jsonl").rename(d / f"edits.{now().replace(':', '')}.jsonl")
        doc["status"], doc["error"] = "processing", None
        state["attempts"] += 1
        state["reader"] = reader.name
        self.save_state(doc_id, state)

        try:
            readings: list[PageReading] = []
            ocr_numbers: dict[int, list[int]] = {}
            with pymupdf.open(d / "source.pdf") as pdf:
                context = ""
                for i in range(pdf.page_count):
                    n = i + 1
                    cache = d / "pages" / f"{n}.json"
                    cached = _read_json(cache)
                    page_state = state["pages"].get(str(n), {})
                    # A page already read successfully is reused (that is what makes a retry cheap and duplicate-free).
                    redo = force or cached is None or page_state.get("status") != "done"
                    if redo:
                        progress(f"{doc['filename']}: reading page {n}/{pdf.page_count}")
                        try:
                            src = read_page(pdf, i, use_ocr=use_ocr)
                            (d / "pages").mkdir(exist_ok=True)
                            (d / "pages" / f"{n}.png").write_bytes(src.image_png)
                            raw = reader.read(src.image_png, src.text_layer or src.ocr_text or "", context, n)
                            page, warns = normalize_page(raw)
                            cached = {"page": page, "warnings": warns, "width_pt": src.width_pt, "height_pt": src.height_pt,
                                      "has_text_layer": src.has_text_layer, "ocr_engine": src.ocr_engine,
                                      "ocr_numbers": count_question_numbers(src.ocr_text or src.text_layer or ""), "reader": reader.name, "read_at": now()}
                            _write_json(cache, cached)
                            state["pages"][str(n)] = {"status": "done", "error": None}
                        except (ReaderError, RuntimeError, OSError, ValueError) as e:
                            state["pages"][str(n)] = {"status": "failed", "error": str(e)[:500]}
                            cached = None
                            progress(f"{doc['filename']}: page {n} failed: {e}")
                        self.save_state(doc_id, state)
                    if cached is not None:
                        readings.append(PageReading(n, cached["page"], cached["width_pt"], cached["height_pt"]))
                        ocr_numbers[n] = cached.get("ocr_numbers", [])
                        context = _context_after(readings)
            return self._build(doc_id, state, readings, ocr_numbers, progress)
        except Exception as e:  # noqa: BLE001 - any crash must leave the document in "failed" with the reason, never "processing"
            state = self.state(doc_id)
            state["document"]["status"] = "failed"
            state["document"]["error"] = f"{type(e).__name__}: {e}"[:500]
            state["last_traceback"] = traceback.format_exc()[-4000:]
            self.save_state(doc_id, state)
            raise

    def _build(self, doc_id: str, state: dict[str, Any], readings: list[PageReading], ocr_numbers: dict[int, list[int]],
               progress: Callable[[str], None]) -> dict[str, Any]:
        d = self.doc_dir(doc_id)
        doc = state["document"]
        result = assemble(readings, doc_id, doc["filename"])
        assets = []
        for spec in result["assets"]:
            png, w, h = crop_png(d / "source.pdf", spec["source_page"], tuple(spec["bbox"]))
            out = d / spec["path"]
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(png)
            assets.append({**spec, "width": w, "height": h, "sha256": ids.sha256_bytes(png)})
        extras = {}
        for ex in result["exams"]:
            extras[ex["id"]] = {
                "visible_numbers": ex.pop("_visible_numbers"),
                "warnings": ex.pop("_warnings"),
                "ocr_numbers": sorted({n for p in ex["source_pages"] for n in ocr_numbers.get(p, [])}),
            }
            # Local OCR numbering is only evidence when it looks like a question list (not dates, marks or code).
            if not _plausible_numbers(extras[ex["id"]]["ocr_numbers"]):
                extras[ex["id"]]["ocr_numbers"] = []
        failed_pages = sorted(int(n) for n, p in state["pages"].items() if p["status"] == "failed")
        doc["status"] = "failed" if not result["exams"] or len(failed_pages) == doc["page_count"] else "needs_review"
        if doc["status"] == "failed":
            doc["error"] = "no questions could be extracted" if not failed_pages else f"all {len(failed_pages)} pages failed"
        bundle = make_bundle([doc], result["exams"], result["questions"], assets)
        _write_json(d / "extraction.json", bundle)
        _write_json(d / "extras.json", extras)
        self.save_state(doc_id, state)
        report = self.refresh_report(doc_id, skipped_pages=result["skipped_pages"], assembly_warnings=result["warnings"])
        progress(f"{doc['filename']}: {report['questions_extracted']} questions in {len(result['exams'])} paper(s); "
                 f"{report['questions_needing_review']} need review; {len(failed_pages)} failed page(s)")
        return state

    def refresh_report(self, doc_id: str, skipped_pages: list | None = None, assembly_warnings: list | None = None) -> dict[str, Any]:
        d = self.doc_dir(doc_id)
        state = self.state(doc_id)
        bundle = self.bundle(doc_id) or make_bundle([state["document"]], [], [], [])
        bundle["documents"] = [state["document"]]
        old = self.report(doc_id) or {}
        issues = check_bundle(bundle, assets_dir=d, extras=self.extras(doc_id), known_fingerprints=self.published_fingerprints(exclude=doc_id))
        failed_pages = sorted(int(n) for n, p in state["pages"].items() if p["status"] == "failed")
        for n in failed_pages:
            # The paper the page falls in: the last paper starting before it (a page that failed may hold its questions).
            before = [e for e in bundle["exams"] if e["source_pages"] and e["source_pages"][0] < n]
            owner = max(before, key=lambda e: e["source_pages"][0])["id"] if before else None
            issues.append({"level": "error", "code": "page_failed", "message": f"page {n} could not be read: {state['pages'][str(n)]['error']}. Retry the document.",
                           "exam_id": owner, "question_id": None})
        page_warnings = []
        for n in range(1, state["document"]["page_count"] + 1):
            c = _read_json(d / "pages" / f"{n}.json")
            if c:
                page_warnings += [f"page {n}: {w}" for w in c["warnings"]]
        needing = [q["id"] for q in bundle["questions"] if q["review_status"] == "needs_review" and (q["review_flags"] or any(i["question_id"] == q["id"] for i in issues))]
        report = {
            "document_id": doc_id,
            "filename": state["document"]["filename"],
            "status": state["document"]["status"],
            "attempts": state["attempts"],
            "reader": state.get("reader"),
            "generated_at": now(),
            "pages_total": state["document"]["page_count"],
            "pages_processed": sum(1 for p in state["pages"].values() if p["status"] == "done"),
            "failed_pages": failed_pages,
            "skipped_pages": skipped_pages if skipped_pages is not None else old.get("skipped_pages", []),
            "papers": [{"exam_id": e["id"], "subject": e["subject"], "year": e["exam_year"], "specialty": e["specialty"], "pages": e["source_pages"],
                        "questions": e["question_count"], "review_status": e["review_status"],
                        "errors": len(blocking(issues, e["id"])) } for e in bundle["exams"]],
            "questions_extracted": len(bundle["questions"]),
            "subquestions_extracted": sum(sum(1 for _ in walk(q)) - 1 for q in bundle["questions"]),
            "questions_needing_review": len(needing),
            "questions_needing_review_ids": needing,
            "warnings": (assembly_warnings if assembly_warnings is not None else old.get("warnings", [])) + page_warnings,
            "issues": issues,
        }
        _write_json(d / "report.json", report)
        return report

    def published_fingerprints(self, exclude: str | None = None) -> dict[str, str]:
        """Fingerprints of approved papers in other documents of this workspace (to warn about the same paper twice)."""
        out: dict[str, str] = {}
        for s in self.documents():
            if s["document"]["id"] == exclude:
                continue
            b = self.bundle(s["document"]["id"])
            for e in (b or {}).get("exams", []):
                if e["review_status"] == "verified":
                    out.setdefault(e["fingerprint"], e["id"])
        return out

    # ------------------------------------------------------------------ review

    def _log_edit(self, doc_id: str, entry: dict[str, Any]) -> None:
        with open(self.doc_dir(doc_id) / "edits.jsonl", "a", encoding="utf-8") as f:
            f.write(json.dumps({"at": now(), **entry}, ensure_ascii=False) + "\n")

    def _save_bundle(self, doc_id: str, bundle: dict[str, Any]) -> None:
        errs = schema_errors(bundle)
        if errs:
            raise ValueError("that change does not match the schema: " + "; ".join(errs[:5]))
        _write_json(self.doc_dir(doc_id) / "extraction.json", bundle)

    def update_question(self, doc_id: str, question: dict[str, Any], reviewer: str) -> dict[str, Any]:
        """Replaces one question (with its parts) after a reviewer's correction. The id, exam and position cannot change."""
        bundle = self.bundle(doc_id)
        idx = next((i for i, q in enumerate(bundle["questions"]) if q["id"] == question.get("id")), None)
        if idx is None:
            raise KeyError(f"unknown question {question.get('id')}")
        old = bundle["questions"][idx]
        for locked in ("id", "exam_id", "position", "source_filename"):
            if question.get(locked) != old[locked]:
                raise ValueError(f"{locked} cannot be changed")
        for node in walk(question):
            node["formulas"] = formulas_in(node.get("text", ""), *(o.get("text", "") for o in node.get("options", [])))
        question["review_status"] = "needs_review" if question.get("review_status") != "rejected" else "rejected"
        bundle["questions"][idx] = question
        self._save_bundle(doc_id, bundle)
        self._log_edit(doc_id, {"by": reviewer, "action": "edit_question", "id": question["id"], "before": old, "after": question})
        self.refresh_report(doc_id)
        return question

    def update_exam(self, doc_id: str, exam_id: str, changes: dict[str, Any], reviewer: str) -> dict[str, Any]:
        editable = {"authority", "exam_title", "exam_year", "exam_session", "specialty", "specialty_codes", "subject", "subject_code", "paper_number",
                    "paper_type", "duration", "duration_minutes", "total_marks", "credit", "language", "general_instructions", "sections", "review_notes"}
        bad = set(changes) - editable
        if bad:
            raise ValueError(f"these fields cannot be edited: {', '.join(sorted(bad))}")
        bundle = self.bundle(doc_id)
        ex = next((e for e in bundle["exams"] if e["id"] == exam_id), None)
        if ex is None:
            raise KeyError(f"unknown paper {exam_id}")
        before = {k: ex.get(k) for k in changes}
        ex.update(changes)
        first = [q["text"] for q in bundle["questions"] if q["exam_id"] == exam_id][:2]
        ex["fingerprint"] = ids.fingerprint(ex["exam_year"], ex["subject"], ex["specialty"], ex["paper_number"], first)
        self._save_bundle(doc_id, bundle)
        self._log_edit(doc_id, {"by": reviewer, "action": "edit_exam", "id": exam_id, "before": before, "after": changes})
        self.refresh_report(doc_id)
        return ex

    def set_exam_status(self, doc_id: str, exam_id: str, status: str, reviewer: str, note: str | None = None, override: bool = False) -> dict[str, Any]:
        """Approve ("verified") or reject a paper. Approval is refused while QA errors remain, unless overridden with a note."""
        if status not in ("verified", "rejected", "needs_review"):
            raise ValueError("status must be verified, rejected or needs_review")
        report = self.refresh_report(doc_id)
        errors = blocking(report["issues"], exam_id)
        if status == "verified" and errors and not (override and note):
            raise ValueError(f"{len(errors)} error(s) must be fixed first (or approve with an override note): " + "; ".join(e["message"] for e in errors[:5]))
        bundle = self.bundle(doc_id)
        ex = next((e for e in bundle["exams"] if e["id"] == exam_id), None)
        if ex is None:
            raise KeyError(f"unknown paper {exam_id}")
        ex["review_status"] = status
        ex["review_notes"] = note or ex.get("review_notes")
        ex["approved_by"] = reviewer if status == "verified" else None
        ex["approved_at"] = now() if status == "verified" else None
        for q in bundle["questions"]:
            if q["exam_id"] == exam_id:
                q["review_status"] = status
        self._save_bundle(doc_id, bundle)
        self._log_edit(doc_id, {"by": reviewer, "action": f"set_{status}", "id": exam_id, "note": note, "override": bool(errors and override)})
        state = self.state(doc_id)
        statuses = {e["review_status"] for e in bundle["exams"]}
        state["document"]["status"] = "verified" if statuses <= {"verified", "rejected"} and "verified" in statuses else "needs_review"
        self.save_state(doc_id, state)
        self.refresh_report(doc_id)
        return ex

    def approved_bundle(self, doc_ids: list[str] | None = None) -> dict[str, Any]:
        """All verified papers (with their questions and assets) across the workspace, as one bundle for export or publishing."""
        docs, exams, questions, assets = [], [], [], []
        for s in self.documents():
            did = s["document"]["id"]
            if doc_ids and did not in doc_ids:
                continue
            b = self.bundle(did)
            if not b:
                continue
            ok = {e["id"] for e in b["exams"] if e["review_status"] == "verified"}
            if not ok:
                continue
            docs.append(s["document"])
            exams += [e for e in b["exams"] if e["id"] in ok]
            questions += [q for q in b["questions"] if q["exam_id"] in ok]
            assets += [a for a in b["assets"] if a["exam_id"] in ok]
        return make_bundle(docs, exams, questions, assets)


def make_bundle(documents: list, exams: list, questions: list, assets: list, synthetic: bool = False) -> dict[str, Any]:
    return {"schema": "boshplus.hnd-bank", "schema_version": ids.SCHEMA_VERSION, "generated_at": now(), "synthetic": synthetic,
            "documents": documents, "exams": exams, "questions": questions, "assets": assets}


def flat_records(bundle: dict[str, Any]) -> list[dict[str, Any]]:
    """One self-contained record per question, with the paper's metadata copied in (for spreadsheets and other tools)."""
    exams = {e["id"]: e for e in bundle["exams"]}
    out = []
    for q in bundle["questions"]:
        e = exams[q["exam_id"]]
        sec = next((s for s in e["sections"] if s["id"] == q["section_id"]), None)
        out.append({
            "id": q["id"], "exam_id": e["id"], "exam_year": e["exam_year"], "exam_session": e["exam_session"], "qualification": "HND",
            "specialty": e["specialty"], "specialty_codes": e["specialty_codes"], "subject": e["subject"], "subject_code": e["subject_code"],
            "paper_number": e["paper_number"], "paper_type": e["paper_type"], "duration": e["duration"],
            "section": sec["label"] if sec else None, "question_number": q["question_number"], "question_text": q["text"],
            "subquestions": q["subquestions"], "marks": q["marks"], "question_type": q["question_type"], "options": q["options"],
            "diagrams": q["diagrams"], "tables": q["tables"], "formulas": q["formulas"], "source_filename": q["source_filename"],
            "source_page": q["source_page"], "extraction_confidence": q["extraction_confidence"], "review_status": q["review_status"],
        })
    return out


def _plausible_numbers(nums: list[int]) -> bool:
    return bool(nums) and nums[0] in (1, 2) and len(nums) >= 2 and max(nums) <= 120


def _context_after(readings: list[PageReading]) -> str:
    """What the reader needs to know about the pages before the next one: the paper, the section, the last open item."""
    header = None
    section = None
    last = None
    for r in reversed(readings):
        p = r.page
        if last is None and p["items"]:
            last = p["items"][-1]
        if section is None and p["items"]:
            section = next((it["section"] for it in reversed(p["items"]) if it["section"]), None)
        if p["header"]:
            header = p["header"]
            break
    parts = []
    if header:
        parts.append(f"current paper: {header.get('subject') or '?'} ({header.get('specialty') or '?'}, {header.get('year') or '?'})")
    if section:
        parts.append(f"current section: {section}")
    if last:
        tail = last["text"][-240:].replace("\n", " ")
        parts.append(f"last item on the previous page: path {json.dumps(last['path'])}, label {last['label']!r}, ends with: {tail!r}")
        if last["options"]:
            parts.append(f"it had options {', '.join(o['label'] for o in last['options'])}")
    return "; ".join(parts)
