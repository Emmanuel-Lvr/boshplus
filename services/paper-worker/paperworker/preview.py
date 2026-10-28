"""A contact sheet for people to look at: source and output side by side for the first, middle and last pages."""

from __future__ import annotations

from pathlib import Path

import pymupdf
from PIL import Image, ImageDraw


def _render(doc: pymupdf.Document, n: int, width: int) -> Image.Image:
    page = doc[n]
    zoom = width / page.rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def contact_sheet(source: bytes, output: bytes, path: Path, width: int = 420) -> Path:
    src = pymupdf.open(stream=source, filetype="pdf")
    out = pymupdf.open(stream=output, filetype="pdf")
    pages = sorted({0, src.page_count // 2, src.page_count - 1})
    rows = []
    for n in pages:
        a, b = _render(src, n, width), _render(out, min(n, out.page_count - 1), width)
        h = max(a.height, b.height)
        row = Image.new("RGB", (width * 2 + 30, h + 24), "white")
        row.paste(a, (10, 22))
        row.paste(b, (width + 20, 22))
        d = ImageDraw.Draw(row)
        d.text((10, 4), f"Source, page {n + 1}", fill=(90, 90, 90))
        d.text((width + 20, 4), f"BoshPlus copy, page {n + 1}", fill=(90, 90, 90))
        rows.append(row)
    sheet = Image.new("RGB", (rows[0].width, sum(r.height for r in rows)), "white")
    y = 0
    for r in rows:
        sheet.paste(r, (0, y))
        y += r.height
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path, optimize=True)
    return path
