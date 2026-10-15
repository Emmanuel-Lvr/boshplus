"""Stable identifiers.

Every id is derived from the source file's bytes and the printed numbering, never from a counter or the clock, so
processing the same PDF again (a retry, a re-run after a prompt fix) produces the same ids and an upsert replaces the
earlier records instead of adding duplicates.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata
from pathlib import Path

SCHEMA_VERSION = "1.0.0"


def sha256_file(path: str | Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def slug(text: str | None, limit: int = 40) -> str:
    """Lower-case ascii, words joined by '-'. Empty input gives 'na'."""
    if not text:
        return "na"
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    return (s[:limit].rstrip("-")) or "na"


def label_slug(label: str) -> str:
    """A printed label ("5)", "(b)", "ii.", "A") as an id piece: "5", "b", "ii", "a"."""
    base, _, dup = label.partition("~")  # "5~2": the second item printed with number 5 (kept and flagged by assemble)
    # Separators inside a label are kept as "-" so "2.1" and "21" stay different ids.
    s = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-") or "x"
    return f"{s}-dup{re.sub(r'[^0-9]', '', dup) or '2'}" if dup else s


def document_id(file_sha256: str) -> str:
    return f"doc_{file_sha256[:16]}"


def exam_id(doc_id: str, index: int, year: int | None, subject: str | None) -> str:
    """`index` is the paper's 1-based order inside its PDF (a PDF can hold many papers)."""
    return f"hnd_{year or 'na'}_{slug(subject, 32)}_{doc_id[4:12]}_{index:02d}"


def question_id(exam: str, path: list[str], section: str | None = None) -> str:
    """Id of a question (path of one label) or a subquestion (longer path), e.g. <exam>__q5.b.ii.
    `section` is given only when the paper restarts its numbering in each section: <exam>__sectionb_q1.a"""
    return f"{exam}__" + (f"{slug(section, 20)}_" if section else "") + "q" + ".".join(label_slug(p) for p in path)


def section_id(exam: str, label: str) -> str:
    return f"{exam}__s{slug(label, 20)}"


def table_id(owner: str, index: int) -> str:
    return f"{owner}__t{index}"


def asset_id(exam: str, page: int, bbox: tuple[float, float, float, float]) -> str:
    key = f"{exam}|{page}|" + ",".join(f"{v:.0f}" for v in bbox)
    return f"{exam}__a{hashlib.sha1(key.encode()).hexdigest()[:10]}"


def normalize_subject(subject: str | None) -> str:
    return slug(subject, 80)


def fingerprint(year: int | None, subject: str | None, specialty: str | None, paper_number: str | None, first_texts: list[str]) -> str:
    """Same paper scanned into two different PDFs gives the same fingerprint (used to warn the reviewer; nothing is deleted)."""
    words = " ".join(first_texts)
    words = re.sub(r"[^a-z0-9]+", " ", words.lower()).split()[:12]
    key = "|".join([str(year), normalize_subject(subject), slug(specialty, 60), str(paper_number or ""), " ".join(words)])
    return hashlib.sha1(key.encode()).hexdigest()[:20]
