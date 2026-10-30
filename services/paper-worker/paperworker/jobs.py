"""Works through the processing queue (supabase/migrations/0015) a batch at a time.

For each job: download the ORIGINAL from the private bucket, check it is the file the job was made for (sha256), make
and validate the enhanced PDF, upload it under `enhanced/` (never over an original), then report. Only a `completed`
result for the paper's current file switches students to the enhanced copy; `needs_review` and errors leave the original.
Several workers can run at once: each job is leased to one of them. A crashed worker's jobs return to the queue when
its lease runs out. Reports and previews are kept in the work folder.
"""

from __future__ import annotations

import json
import re
import socket
import time
import traceback
import unicodedata
from dataclasses import dataclass
from pathlib import Path

from .build import PIPELINE_VERSION, DamagedPdf, process_pdf
from .preview import contact_sheet
from .supa import Supabase, SupabaseError

LEVEL_DIR = {"GCE_OL": ("GCE_Ordinary_Level", "GCE_OL"), "GCE_AL": ("GCE_Advanced_Level", "GCE_AL"), "HND": ("HND", "HND"), "BTS": ("BTS", "BTS")}
KIND_SUFFIX = {"question_paper": "", "marking_scheme": "Marking_Guide", "examiner_report": "Examiner_Report", "specimen": "Specimen"}


def _ascii(text: str) -> str:
    t = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9]+", "_", t).strip("_")[:60] or "Unknown"


def output_path(paper: dict, version: int = PIPELINE_VERSION, n: int = 1) -> str:
    """enhanced/v1/HND/Information_Systems/2025/HND_Information_Systems_2025_BoshPlus.pdf, from the paper's real metadata.
    Missing values are left out, never made up. `n` > 1 adds a number when another paper already has that name."""
    folder, prefix = LEVEL_DIR.get(paper.get("academicPath"), ("Other", "Paper"))
    subject = _ascii(paper.get("subject") or "")
    year = str(paper["year"]) if paper.get("year") else "Undated"
    parts = [prefix, subject, year if paper.get("year") else None,
             f"P{_ascii(paper['paperNumber'])}" if paper.get("paperNumber") else None,
             KIND_SUFFIX.get(paper.get("kind") or "", "") or None,
             "FR" if paper.get("language") == "fr" else ("EN_FR" if paper.get("language") == "bilingual" else None),
             str(n) if n > 1 else None, "BoshPlus"]
    name = "_".join(p for p in parts if p)
    return f"enhanced/v{version}/{folder}/{subject}/{year}/{name}.pdf"


@dataclass
class Outcome:
    paper: str
    status: str  # completed | needs_review | failed | retry
    detail: str = ""


def process_job(db: Supabase, item: dict, worker: str, workdir: Path, ocr: bool = True, time_limit: float = 900.0) -> Outcome:
    job, paper = item["job"], item["paper"]
    pid = paper["id"]
    reports = workdir / "reports"
    reports.mkdir(parents=True, exist_ok=True)
    try:
        data = db.download(paper["storagePath"])
        import hashlib

        if hashlib.sha256(data).hexdigest() != job["sourceSha256"]:
            db.rpc("paper_job_fail", {"p_job": job["id"], "p_worker": worker, "p_error": "the file in storage is not the one this job was made for", "p_retryable": False})
            return Outcome(pid, "failed", "source changed")
        result = process_pdf(data, paper, ocr=ocr, time_limit=time_limit)
        (reports / f"{pid}.json").write_text(json.dumps({"paper": paper, "job": job, "status": result.status, "report": result.report}, indent=2, default=str))
        try:
            contact_sheet(data, result.pdf, reports / f"{pid}.png")
        except Exception:
            pass  # a preview is a help for people, not a condition
        payload = {"status": result.status, "classification": result.classification, "ocrStatus": result.ocr_status,
                   "latexStatus": result.latex_status, "report": result.report}
        if result.status == "completed":
            n = 1
            path = output_path(paper, job["pipelineVersion"])
            while not db.rpc("paper_output_path_free", {"p_path": path, "p_paper": pid}):
                n += 1
                path = output_path(paper, job["pipelineVersion"], n)
            db.upload(path, result.pdf)
            payload["output"] = {"path": path, "sha256": result.sha256, "md5": result.md5, "bytes": len(result.pdf), "pages": len(result.report["pages"])}
        done = db.rpc("paper_job_complete", {"p_job": job["id"], "p_worker": worker, "p_result": payload})
        old = (done or {}).get("replacedPath")
        if old and old.startswith("enhanced/"):
            try:
                db.remove(old)  # the previous enhanced copy (never an original)
            except SupabaseError:
                pass
        if result.status == "completed" and not (done or {}).get("applied"):
            return Outcome(pid, "completed", "made, but the paper changed meanwhile: not applied")
        return Outcome(pid, result.status, "; ".join(result.problems[:3]))
    except DamagedPdf as exc:
        _fail(db, job, worker, f"damaged: {exc}", False)
        return Outcome(pid, "failed", str(exc))
    except SupabaseError as exc:
        state = _fail(db, job, worker, str(exc), exc.retryable)
        return Outcome(pid, "retry" if state == "pending" else "failed", str(exc))
    except TimeoutError as exc:
        state = _fail(db, job, worker, str(exc), True)
        return Outcome(pid, "retry" if state == "pending" else "failed", str(exc))
    except Exception as exc:  # an unexpected bug: keep going with the other papers, keep the trace for the owner
        detail = f"{type(exc).__name__}: {exc}\n{traceback.format_exc()[-1500:]}"
        state = _fail(db, job, worker, detail, True)
        return Outcome(pid, "retry" if state == "pending" else "failed", f"{type(exc).__name__}: {exc}")


def _fail(db: Supabase, job: dict, worker: str, error: str, retryable: bool) -> str | None:
    try:
        return db.rpc("paper_job_fail", {"p_job": job["id"], "p_worker": worker, "p_error": error[:2000], "p_retryable": retryable})
    except SupabaseError:
        return None  # the lease will run out and the job returns to the queue


def run(db: Supabase, workdir: Path, batch: int = 3, max_jobs: int | None = None, ocr: bool = True, lease: int = 1200,
        worker: str | None = None, log=print) -> list[Outcome]:
    """Claims and processes jobs until the queue has nothing ready (or `max_jobs` are done)."""
    worker = worker or f"{socket.gethostname()}-{int(time.time())}"
    outcomes: list[Outcome] = []
    while max_jobs is None or len(outcomes) < max_jobs:
        want = batch if max_jobs is None else min(batch, max_jobs - len(outcomes))
        items = db.rpc("paper_job_claim", {"p_worker": worker, "p_limit": want, "p_lease_seconds": lease}) or []
        if not items:
            break
        for item in items:
            t = time.monotonic()
            o = process_job(db, item, worker, workdir, ocr=ocr, time_limit=lease * 0.75)
            outcomes.append(o)
            log(f"[{len(outcomes)}] {o.paper}: {o.status}{' - ' + o.detail if o.detail else ''} ({time.monotonic() - t:.0f} s)")
    return outcomes
