"""Cuts each APPROVED HND bank paper out of its original scan, as its own PDF, for the past-paper library.

    services/hnd-bank/.venv/bin/python -I scripts/papers/export-hnd-scans.py <out folder>
    node scripts/papers/import.mjs --manifest <out folder>/manifest.csv --dir <out folder> --dry-run

The HND bank (services/hnd-bank) already knows, for every paper an admin approved, which pages of which scanned
compilation it is on. This copies exactly those pages (the scan itself: nothing is re-typeset) and writes a manifest row
per paper. Papers still waiting for review in the bank are left out. Like every import, the papers then wait for the
owner's review in the library, rights included.
"""

import csv
import json
import sys
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "services" / "hnd-bank" / "work" / "documents"

# The bank's programme codes that clearly name one official HND specialty (src/academic/syllabus/specialties.json;
# the codes appear in the CNOEC paper-content documents, src/academic/syllabus/hnd-exam.json). Other codes are left out.
SPECIALTY = {
    "SWE": "hnd-computer-engineering-software-engineering",
    "CSN": "hnd-computer-engineering-computer-science-and-networks",
    "DBM": "hnd-computer-engineering-database-management",
    "NWS": "hnd-network-and-security",
    "EDM": "hnd-e-commerce-and-digital-marketing",
    "CWD": "hnd-computer-maintenance-computer-graphic-and-web-design",
    "ACC": "hnd-accountancy",
    "ASM": "hnd-assistant-manager",
    "DCT": "hnd-didactics-curriculum-developpement-and-teaching",
    "HUR": "hnd-human-ressource-management",
    "MTS": "hnd-marketing-trade-sale",
}
# Every scan in the bank is a Software Engineering compilation, so a paper printed without codes is an SWE paper.
DEFAULT = ["hnd-computer-engineering-software-engineering"]


def specialties(codes):
    ids = []
    for code in codes:
        for part in str(code).replace("-", " ").split():
            sid = SPECIALTY.get(part.strip().upper())
            if sid and sid not in ids:
                ids.append(sid)
    return ids or DEFAULT


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for doc in sorted(d for d in WORK.iterdir() if (d / "extraction.json").is_file()):
        extraction = json.loads((doc / "extraction.json").read_text())
        source = doc / "source.pdf"
        for exam in extraction["exams"]:
            if exam["review_status"] != "verified":
                continue
            pages = [int(p) for p in exam["source_pages"]]
            name = f"{exam['id']}.pdf"
            with pymupdf.open(source) as src, pymupdf.open() as dst:
                for p in pages:  # 1-based in the bank
                    dst.insert_pdf(src, from_page=p - 1, to_page=p - 1)
                dst.save(out / name, garbage=3, deflate=True)
            language = {"fr": "fr"}.get(exam.get("language") or "", "en")
            rows.append({
                "file": name,
                "path": "HND",
                "subject_name": exam["subject"],
                "subject_code": "",
                "specialty_ids": ";".join(specialties(exam.get("specialty_codes") or [])),
                "year": exam["exam_year"],
                "session": exam.get("exam_session") or "",
                "paper_number": "",
                "kind": "question_paper",
                "language": language,
                "title": f"HND {exam['subject']} {exam['exam_year']}",
                "description": f"Scan of the original paper ({len(pages)} page{'s' if len(pages) != 1 else ''}).",
                "access": "premium",
                "source": "hnd_bank",
                "source_ref": exam["id"],
            })
    with open(out / "manifest.csv", "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"{len(rows)} approved papers written to {out}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]).resolve())
