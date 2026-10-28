"""The full inventory of the past-paper collection: every paper record (paged until the end), every file in the bucket
(every folder, every page of results), and any local folders given. Each source is downloaded and inspected unless
`deep` is off. Missing metadata is reported as missing, never filled in.
"""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import pymupdf

from .classify import classify
from .supa import Supabase

FIELDS = ["sourceId", "originalPath", "originalFilename", "level", "subject", "year", "paperType", "language", "pages", "bytes",
          "sha256", "pdfType", "hasText", "needsOcr", "readabilityIssues", "duplicateOf", "recordStatus", "processingStatus",
          "enhancedPath", "validation", "error", "missingMetadata"]


def inspect(data: bytes) -> dict:
    """PDF type, text, and readability notes for one file."""
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        return {"pdfType": "damaged", "error": f"does not open: {exc}"}
    if doc.needs_pass:
        return {"pdfType": "damaged", "error": "password-protected"}
    if doc.page_count == 0:
        return {"pdfType": "damaged", "error": "no pages"}
    overall, pages = classify(doc)
    issues = []
    low = [p.number for p in pages if p.kind == "scanned" and p.native_dpi and p.native_dpi < 150]
    if low:
        issues.append(f"low resolution scan on page(s) {', '.join(map(str, low[:10]))}")
    if any(p.kind == "scanned" for p in pages):
        issues.append("scanned pages (no reliable text layer)" if not any(p.has_text_layer for p in pages if p.kind == "scanned") else "scanned pages")
    return {"pdfType": overall, "pages": doc.page_count, "hasText": any(p.has_text_layer for p in pages),
            "needsOcr": any(p.kind == "scanned" and not p.has_text_layer for p in pages), "readabilityIssues": "; ".join(issues)}


def build(db: Supabase, local_dirs: list[Path] | None = None, deep: bool = True, log=print) -> list[dict]:
    rows: list[dict] = []
    after = None
    while True:  # every record, a page at a time, until there is no next page
        page = db.rpc("paper_inventory", {"p_after": after, "p_limit": 200})
        for p in page["items"]:
            job = p.get("job") or {}
            missing = [k for k in ("subject", "year", "academicPath") if not p.get(k)]
            rows.append({"sourceId": p["id"], "originalPath": p["storagePath"], "originalFilename": p["storagePath"].rsplit("/", 1)[-1],
                         "level": p.get("academicPath"), "subject": p.get("subject"), "year": p.get("year"), "paperType": p.get("kind"),
                         "language": p.get("language"), "pages": p.get("pages"), "bytes": p.get("bytes"), "sha256": p.get("sha256"),
                         "recordStatus": p.get("status"), "processingStatus": job.get("status") or "not queued",
                         "enhancedPath": p.get("enhancedPath") or "", "validation": job.get("status") if job else "",
                         "error": job.get("error") or "", "missingMetadata": ", ".join(missing)})
        after = page.get("next")
        if not after:
            break
    log(f"{len(rows)} paper records")

    files = db.list("")
    known = {r["originalPath"] for r in rows} | {r["enhancedPath"] for r in rows if r["enhancedPath"]}
    for f in files:
        if f["path"] not in known and f["path"].startswith("papers/"):
            rows.append({"sourceId": "", "originalPath": f["path"], "originalFilename": f["path"].rsplit("/", 1)[-1], "bytes": f.get("bytes"),
                         "recordStatus": "no record", "processingStatus": "not queued", "missingMetadata": "everything (file without a record)"})
    log(f"{len(files)} files in the bucket ({sum(1 for f in files if f['path'].startswith('enhanced/'))} enhanced copies)")

    for d in local_dirs or []:
        for path in sorted(d.rglob("*.pdf")):
            rows.append({"sourceId": "", "originalPath": str(path), "originalFilename": path.name, "bytes": path.stat().st_size,
                         "recordStatus": "local file", "processingStatus": "not in the library", "missingMetadata": "not imported"})

    if deep:
        for i, r in enumerate(rows):
            try:
                data = Path(r["originalPath"]).read_bytes() if r["recordStatus"] == "local file" else db.download(r["originalPath"])
            except Exception as exc:
                r["error"] = f"could not read: {exc}"
                continue
            r["sha256"] = hashlib.sha256(data).hexdigest()
            r["bytes"] = len(data)
            r.update({k: v for k, v in inspect(data).items() if k != "pages" or not r.get("pages")})
            if (i + 1) % 20 == 0:
                log(f"inspected {i + 1} of {len(rows)}")

    first: dict[str, str] = {}
    for r in rows:  # identical files only (same checksum); same subject or year is never a duplicate
        sha = r.get("sha256")
        if sha:
            if sha in first:
                r["duplicateOf"] = first[sha]
            else:
                first[sha] = r["sourceId"] or r["originalPath"]
    return rows


def write(rows: list[dict], folder: Path) -> tuple[Path, Path]:
    folder.mkdir(parents=True, exist_ok=True)
    csv_path, json_path = folder / "inventory.csv", folder / "inventory.json"
    with open(csv_path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in FIELDS})
    json_path.write_text(json.dumps(rows, indent=2, default=str))
    return csv_path, json_path
