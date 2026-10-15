"""Reading a source PDF: page count, the text layer when there is one, page images, and optional local OCR.

Text first: a born-digital PDF has a text layer, and that text is passed to the reader model alongside the page image so
wording is copied rather than re-read. A scan has no usable text layer, so the page image is the source of truth; local
OCR (Tesseract, when installed) adds a second, independent reading that QA uses to cross-check question counts.
"""

from __future__ import annotations

import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

import pymupdf

# Below this many characters a page's text layer is treated as missing (scanners often add a stray "CamScanner" line).
MIN_TEXT_CHARS = 80


@dataclass
class PageSource:
    number: int  # 1-based
    width_pt: float
    height_pt: float
    text_layer: str
    has_text_layer: bool
    image_png: bytes  # rendered page, used by the reader model and for the review screen
    image_dpi: int
    ocr_text: str | None = None
    ocr_engine: str | None = None


def page_count(pdf_path: str | Path) -> int:
    with pymupdf.open(pdf_path) as doc:
        return doc.page_count


def _clean_text(text: str) -> str:
    text = text.replace(" ", " ")
    text = re.sub(r"[ \t]+\n", "\n", text)
    return text.strip()


def tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def ocr_png(png: bytes, languages: str = "eng+fra") -> str | None:
    """Local OCR with the Tesseract command line, if installed. Returns None when it is not available or fails."""
    exe = shutil.which("tesseract")
    if not exe:
        return None
    try:
        out = subprocess.run([exe, "stdin", "stdout", "-l", languages, "--psm", "4"], input=png, capture_output=True, timeout=120)
        if out.returncode != 0:
            # The French data may not be installed: retry with English only.
            out = subprocess.run([exe, "stdin", "stdout", "--psm", "4"], input=png, capture_output=True, timeout=120)
        return out.stdout.decode("utf-8", "replace").strip() if out.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired):
        return None


def read_page(doc: pymupdf.Document, index: int, dpi: int = 170, use_ocr: bool = True) -> PageSource:
    page = doc[index]
    text = _clean_text(page.get_text("text"))
    has_text = len(re.sub(r"\s+", "", text)) >= MIN_TEXT_CHARS
    png = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY).tobytes("png")
    src = PageSource(
        number=index + 1,
        width_pt=page.rect.width,
        height_pt=page.rect.height,
        text_layer=text if has_text else "",
        has_text_layer=has_text,
        image_png=png,
        image_dpi=dpi,
    )
    if not has_text and use_ocr:
        src.ocr_text = ocr_png(png)
        src.ocr_engine = "tesseract" if src.ocr_text is not None else None
    return src


def crop_png(pdf_path: str | Path, page_number: int, bbox_pt: tuple[float, float, float, float], dpi: int = 220) -> tuple[bytes, int, int]:
    """Cuts a region (PDF points) out of a page as a PNG: used for diagrams, charts and tables kept as images."""
    with pymupdf.open(pdf_path) as doc:
        page = doc[page_number - 1]
        clip = pymupdf.Rect(*bbox_pt) & page.rect
        pix = page.get_pixmap(dpi=dpi, clip=clip)
        return pix.tobytes("png"), pix.width, pix.height


def count_question_numbers(text: str) -> list[int]:
    """Numbers that start a line like "12." or "12)" in OCR text: an independent hint of how many questions a page has."""
    found = []
    for m in re.finditer(r"(?m)^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.)]\s+\S", text):
        found.append(int(m.group(1)))
    return found
