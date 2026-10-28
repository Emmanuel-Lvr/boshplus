"""Checks an enhanced PDF against its source before it may be served. A file existing is not proof of anything.

Structural: it opens; same page count, same page sizes and order; it is not empty; text can be extracted; the footer
with the right "Page X of Y" and the watermark are on every page; the size is reasonable.
Content: digital pages keep every word of the source (the page itself is embedded, not retyped); scanned pages were
checked for lost or added print while being made (build.py), and here the rendered output page must match the source
page's layout (same print in the same places, at low resolution).
Similarity numbers flag problems; they are not proof of accuracy, which is why the thresholds are strict and anything
below them sends the paper to review instead of to students.
"""

from __future__ import annotations

import re

import cv2
import numpy as np
import pymupdf

from . import brand

MIN_LAYOUT_SIMILARITY = 0.80
MIN_WORDS_KEPT = 0.98
MIN_WATERMARK = 1.5


def _light(page: pymupdf.Page, clip: pymupdf.Rect | None = None, width: int = 500) -> np.ndarray:
    """The page as its brightest colour channel: print stays dark, while the faint coloured watermark almost vanishes."""
    r = clip or page.rect
    zoom = width / max(1.0, r.width)
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), clip=r, colorspace=pymupdf.csRGB, alpha=False)
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).max(axis=2)


def _blue(page: pymupdf.Page, clip: pymupdf.Rect) -> float:
    pix = page.get_pixmap(matrix=pymupdf.Matrix(0.8, 0.8), clip=clip, colorspace=pymupdf.csRGB, alpha=False)
    rgb = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).astype(np.int16)
    light = rgb.sum(axis=2) > 600  # paper, not print
    return float((rgb[..., 2] - rgb[..., 0])[light].mean()) if light.sum() >= 50 else 0.0


def watermark_signal(page: pymupdf.Page, content: pymupdf.Rect) -> float:
    """How much bluer the paper is where the (blue) logo sits than above and below it, on the same page. Comparing the
    page with itself makes the check independent of the scan's own colour cast."""
    c = content
    cx, cy = (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2
    half = min(c.width, c.height) * 0.12
    inside = _blue(page, pymupdf.Rect(cx - half, cy - half, cx + half, cy + half))
    top = _blue(page, pymupdf.Rect(c.x0, c.y0, c.x1, c.y0 + c.height * 0.12))
    bottom = _blue(page, pymupdf.Rect(c.x0, c.y1 - c.height * 0.12, c.x1, c.y1))
    return inside - (top + bottom) / 2


def _print_map(light: np.ndarray) -> np.ndarray:
    """Where the print is, judged against its surroundings (so faded print counts as print)."""
    return cv2.adaptiveThreshold(light, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 25, 20).astype(np.float32)


def layout_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Correlation of where the print is on two page images (resized to the same size, lightly blurred)."""
    h, w = a.shape
    b = cv2.resize(b, (w, h), interpolation=cv2.INTER_AREA)
    a = cv2.GaussianBlur(_print_map(a), (9, 9), 0)
    b = cv2.GaussianBlur(_print_map(b), (9, 9), 0)
    a -= a.mean()
    b -= b.mean()
    denom = float(np.sqrt((a * a).sum() * (b * b).sum()))
    return round(float((a * b).sum() / denom), 4) if denom else 1.0


def _words(text: str) -> list[str]:
    return re.findall(r"\w+", text.replace(brand.FOOTER_TEXT, " "))


def validate_output(src: pymupdf.Document, pdf: bytes, kinds: list[str], src_len: int, rotations: list[float] | None = None) -> dict:
    """`rotations`: the straightening applied to each page (degrees), so the source is compared turned the same way."""
    problems: list[str] = []
    results: dict = {"pages": []}
    try:
        out = pymupdf.open(stream=pdf, filetype="pdf")
    except Exception as exc:
        return {"problems": [f"the output does not open: {exc}"], "results": results}
    n = src.page_count
    if out.page_count != n:
        problems.append(f"the output has {out.page_count} pages, the source {n}")
    if len(pdf) < 1000:
        problems.append("the output is nearly empty")
    results["bytes"] = len(pdf)
    if len(pdf) > 100 * 1024 * 1024:
        problems.append("the output is larger than 100 MB")
    elif len(pdf) > max(4 * src_len, src_len + 15 * 1024 * 1024):
        problems.append(f"the output ({len(pdf) / 1e6:.1f} MB) is much larger than the source")

    for i in range(min(n, out.page_count)):
        sp, op = src[i], out[i]
        page = {"page": i + 1}
        if abs(sp.rect.width - op.rect.width) > 0.5 or abs(sp.rect.height - op.rect.height) > 0.5:
            problems.append(f"page {i + 1}: size changed from {sp.rect.width:.0f}x{sp.rect.height:.0f} to {op.rect.width:.0f}x{op.rect.height:.0f}")
        text = op.get_text("text")
        if brand.FOOTER_TEXT not in text or f"Page {i + 1} of {n}" not in text:
            problems.append(f"page {i + 1}: the footer is missing or numbered wrongly")
        crect = brand.content_rect(op.rect, sp.rect)
        mark = watermark_signal(op, crect)
        page["watermark"] = round(mark, 2)
        if mark < MIN_WATERMARK:
            problems.append(f"page {i + 1}: the watermark cannot be seen")
        reference = _light(sp)
        angle = (rotations or [0.0] * n)[i]
        if angle:
            h, w = reference.shape
            m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
            reference = cv2.warpAffine(reference, m, (w, h), flags=cv2.INTER_LINEAR, borderValue=255)
        sim = layout_similarity(reference, _light(op, crect))
        page["layoutSimilarity"] = sim
        if sim < MIN_LAYOUT_SIMILARITY:
            problems.append(f"page {i + 1}: the page does not look like the source (similarity {sim:.2f})")
        if kinds[i] == "digital":
            before = _words(sp.get_text("text"))
            after = set(_words(text))
            if before:
                kept = sum(1 for w in before if w in after) / len(before)
                page["wordsKept"] = round(kept, 4)
                if kept < MIN_WORDS_KEPT:
                    problems.append(f"page {i + 1}: {100 * (1 - kept):.1f}% of the words are missing from the output")
        results["pages"].append(page)
    out.close()
    return {"problems": problems, "results": results}
