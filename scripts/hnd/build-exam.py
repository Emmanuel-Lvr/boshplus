"""Builds src/academic/syllabus/hnd-exam.json: how each HND paper is set (code, duration, credits, sections and their
marks, objectives), from the "HND paper content, new setting" documents of the National Committee for the Organization of
National Exams (CNOEC, Ministry of Higher Education, January 2023; Nursing: 2020).

    services/hnd-bank/.venv/bin/python scripts/hnd/build-exam.py "<folder with the *_CONTENT*.pdf files>"

The copies we have were passed around by a third-party study site, whose banner (name, email, phone numbers) is on every
page: it is removed here, and the text is used only as reference for the tutor and the question writer, never shown as is.
Each document is split into papers at its "PAPER:" headings; documents that cover two options (Computer Science and
Networks + Database Management) are split by their "OPTION:" headings. See docs/academic-context.md.
"""

import difflib
import hashlib
import json
import re
import sys
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "src/academic/syllabus/hnd-exam.json"

# File-name prefix -> official specialty id (src/academic/syllabus/specialties.json).
BY_FILE = {
    "ACC": "hnd-accountancy",
    "ASM": "hnd-assistant-manager",
    "B&F": "hnd-banking-and-finance",
    "BST": "hnd-building-science-and-technology",
    "CGWD": "hnd-computer-maintenance-computer-graphic-and-web-design",
    "CSN": "hnd-computer-engineering-computer-science-and-networks",
    "DIDACTICS": "hnd-didactics-curriculum-developpement-and-teaching",
    "EDM": "hnd-e-commerce-and-digital-marketing",
    "EPS": "hnd-electrical-power-system",
    "HRM": "hnd-human-ressource-management",
    "LTM": "hnd-logistics-and-transport-management",
    "MEM": "hnd-mechanical-manufacturing",
    "MTS": "hnd-marketing-trade-sale",
    "NURSING": "hnd-nursing",
    "NWS": "hnd-network-and-security",
    "PM": "hnd-project-management",
    "RCE": "hnd-roads-and-civil-engineering",
    "SWE": "hnd-computer-engineering-software-engineering",
}
# An "OPTION:" heading inside a document that belongs to another specialty than the file's.
BY_OPTION = {"DATABASE MANAGEMENT": "hnd-computer-engineering-database-management"}

# The study site's banner, the cover page and page numbers.
NOISE = re.compile(
    r"^(CMR HND PLATFORM|LEARN TODAY, LEAD TOMORROW|HND E-LEARNING PLATFORM|.*cameroonhnd.*|[\d\s|]{7,}|\d{1,3}|"
    r"COMMISSION NATIONALE.*|NATIONAL COMMITTEE FOR THE ORGANI[SZ]ATION.*|NATIONAUX ET CONCOURS|AND COMPETITIVE ENTRANCE.*|"
    r"VOLUME \d.*|.*R[ÉE]PUBLIQUE DU CAMEROUN|REPUBLIC OF CAMEROON|Paix\s*[–-]\s*Travail\s*-\s*Patrie|Peace\s*-\s*Work\s*-\s*Fatherland|"
    r"-+|MINIST[ÈE]RE DE L.ENSEIGNEMENT SUP[ÉE]RIEUR|MINISTRY OF HIGHER EDUCATION|HND PAPER CONTENT)$",
    re.I,
)
HEADER = re.compile(r"^(FIELD|SPECIALI?TY|OPTION)\s*:", re.I)
PAPER = re.compile(r"^PAPER\s*:\s*(.+)$", re.I)
CODE = re.compile(r"^CODE\s*:\s*(.+)$", re.I)
OPTION = re.compile(r"^OPTION\s*:\s*(.+)$", re.I)

# Each paper's text is capped, so a whole programme stays a reasonable size for an AI prompt.
MAX_PAPER = 2400


def lines_of(pdf: Path) -> list[str]:
    text = "\n".join(page.get_text() for page in pymupdf.open(pdf))
    out = []
    for raw in text.splitlines():
        line = raw.strip()
        if line and not NOISE.match(line):
            out.append(line)
    return out


# Study-site banners and page footers that share a line with real text (a second site's banner is in the Nursing copy).
INLINE_NOISE = re.compile(
    r"THE PENTESTERS SOLUTION PROVIDERS|No1 CMR HND Platform|CMR HND PLATFORM|LEARN TODAY, LEAD TOMORROW|HND E-LEARNING PLATFORM|"
    r"Info@:?|\S+@\S+|(?:https?://)?www\.\S+|Tel\s*:\s*[\d |/]+|\b\d{9}\b|\bPage \d+ of \d+\b",
    re.I,
)


def compact(lines: list[str]) -> str:
    """One paragraph per paper: table cells and wrapped lines joined with spaces, banners and page footers removed."""
    return re.sub(r"\s+", " ", INLINE_NOISE.sub(" ", " ".join(lines))).strip()


def papers_of(pdf: Path, default_id: str) -> dict[str, list[dict]]:
    lines = lines_of(pdf)
    starts = [i for i, line in enumerate(lines) if PAPER.match(line)]
    # Where each option begins: a paper belongs to the last OPTION heading above its own PAPER line.
    options = [(i, BY_OPTION.get(m.group(1).strip().upper(), default_id)) for i, line in enumerate(lines) if (m := OPTION.match(line))]
    found: dict[str, list[dict]] = {}
    for n, at in enumerate(starts):
        option_id = next((sid for i, sid in reversed(options) if i < at), default_id)
        # The paper's own FIELD / SPECIALITY / OPTION lines sit just above its PAPER line.
        start = at
        while start > 0 and at - start < 6 and HEADER.match(lines[start - 1]):
            start -= 1
        end = starts[n + 1] if n + 1 < len(starts) else len(lines)
        while end > at + 1 and HEADER.match(lines[end - 1]):
            end -= 1
        block = lines[start:end]
        title = PAPER.match(lines[at]).group(1).strip()
        code = next((CODE.match(line).group(1).strip() for line in block if CODE.match(line)), None)
        text = compact([line for line in block if not HEADER.match(line)])
        paper = {"title": title.title() if title.isupper() else title, "code": code, "text": text}
        papers = found.setdefault(option_id, [])
        # Some documents repeat a paper's heading on every page of its table: join those pieces back into one paper.
        if papers and same_title(papers[-1]["title"], paper["title"]):
            papers[-1]["text"] += " " + re.sub(r"^PAPER\s*:\s*[^:]*?(?= [A-Z]+\s*:|$)", "", text).strip()
            papers[-1]["code"] = papers[-1]["code"] or code
        else:
            papers.append(paper)
    for papers in found.values():
        for paper in papers:
            paper["text"] = paper["text"][:MAX_PAPER]
    return found


def same_title(a: str, b: str) -> bool:
    """The same paper's heading, allowing for a typo ("Transort")."""
    norm = lambda s: re.sub(r"[^a-z]", "", s.lower())
    return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio() >= 0.85


def main() -> None:
    folder = Path(sys.argv[1]).expanduser()
    out: dict[str, dict] = {}
    seen: set[str] = set()
    for pdf in sorted(folder.glob("*.pdf")):
        digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
        if digest in seen:
            continue  # the same document twice ("ACC… (1).pdf")
        seen.add(digest)
        prefix = pdf.name.split("_")[0].upper()
        specialty = BY_FILE.get(prefix)
        if not specialty:
            print(f"skipped (no specialty for {prefix!r}): {pdf.name}")
            continue
        year = 2020 if "2020" in pdf.name else 2023
        for sid, papers in papers_of(pdf, specialty).items():
            entry = out.setdefault(sid, {"source": f"CNOEC HND paper content, new setting ({year})", "papers": []})
            entry["papers"].extend(papers)
    OUT.write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for sid, entry in sorted(out.items()):
        print(f"{sid}: {len(entry['papers'])} papers, {sum(len(p['text']) for p in entry['papers'])} chars")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
