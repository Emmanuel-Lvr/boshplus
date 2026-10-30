"""What kind of PDF a paper is, page by page: digital (real text and vectors), scanned (a picture of a page), or mixed.

A page counts as scanned when one or more images cover most of it and it has little or no text; as digital when it has
text and images cover less than half of it. Anything else is treated as digital, so real text and vectors are kept.
"""

from __future__ import annotations

from dataclasses import dataclass

import pymupdf

SCAN_COVER = 0.85
TEXT_CHARS = 40


@dataclass
class PageKind:
    number: int
    kind: str  # "scanned" | "digital"
    text_chars: int
    image_cover: float
    has_text_layer: bool
    native_dpi: float | None


def image_cover(page: pymupdf.Page) -> tuple[float, float | None]:
    """Share of the page covered by images (0..1), and the resolution of the largest one in dots per inch."""
    area = page.rect.width * page.rect.height or 1.0
    covered = 0.0
    best: tuple[float, float | None] = (0.0, None)
    for info in page.get_image_info():
        box = pymupdf.Rect(info["bbox"]) & page.rect
        if box.is_empty:
            continue
        covered += box.width * box.height
        if box.width * box.height > best[0] and box.width > 0:
            best = (box.width * box.height, info["width"] / (box.width / 72))
    return min(1.0, covered / area), best[1]


def classify_page(page: pymupdf.Page) -> PageKind:
    chars = len(page.get_text("text").strip())
    cover, dpi = image_cover(page)
    kind = "scanned" if cover >= SCAN_COVER and chars < TEXT_CHARS else "digital"
    # A picture of a page with margins around it, and no text: still a scan.
    if cover >= 0.5 and chars == 0:
        kind = "scanned"
    # A scan that already carries an OCR text layer is still a picture of a page.
    if cover >= SCAN_COVER and chars >= TEXT_CHARS and not page.get_drawings():
        kind = "scanned"
    return PageKind(page.number + 1, kind, chars, round(cover, 3), chars > 0, round(dpi, 1) if dpi else None)


def classify(doc: pymupdf.Document) -> tuple[str, list[PageKind]]:
    pages = [classify_page(p) for p in doc]
    kinds = {p.kind for p in pages}
    overall = kinds.pop() if len(kinds) == 1 else "mixed"
    return overall, pages
