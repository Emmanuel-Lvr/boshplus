"""BoshPlus branding on a page: the official logo as a faint diagonal watermark, and the footer.

The logo is `assets/boshplus-logo.png`, a byte-for-byte copy of the official mark (website/public/logo.png; a test keeps
them identical). It is BoshPlus platform branding only: it does not claim BoshPlus wrote the paper.

Layout: every output page keeps the source page's size. The source content is drawn, scaled a few percent, in the area
above a footer band, so nothing on the original page (its own footer, page numbers, edge content) is ever covered or
cropped by the BoshPlus footer.
"""

from __future__ import annotations

import io
from functools import lru_cache
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image

LOGO = Path(__file__).resolve().parent.parent / "assets" / "boshplus-logo.png"

FOOTER_TEXT = "BoshPlus | Smart Exam Preparation"
FOOTER_BAND = 22.0  # points kept free at the bottom of every page for the footer
FOOTER_SIZE = 7.5
FOOTER_COLOR = (0.38, 0.38, 0.42)
FOOTER_LINE = (0.82, 0.82, 0.86)

WATERMARK_OPACITY = 0.10
WATERMARK_ANGLE = 40.0  # degrees, counter-clockwise
WATERMARK_SCALE = 0.62  # logo width as a share of the page's shorter side


@lru_cache(maxsize=1)
def logo() -> Image.Image:
    """The official logo, RGBA, unaltered."""
    if not LOGO.is_file():
        raise FileNotFoundError(f"The official BoshPlus logo is missing: {LOGO}")
    return Image.open(LOGO).convert("RGBA")


def content_rect(page_rect: pymupdf.Rect, inner: pymupdf.Rect | None = None) -> pymupdf.Rect:
    """Where the source page goes on an output page of the same size: the area above the footer band, keeping the
    source's proportions, centred. `inner` is the source page's own size (defaults to the output size)."""
    w, h = page_rect.width, page_rect.height
    sw, sh = (inner.width, inner.height) if inner is not None else (w, h)
    scale = min(w / sw, (h - FOOTER_BAND) / sh)
    cw, ch = sw * scale, sh * scale
    x0 = (w - cw) / 2
    return pymupdf.Rect(x0, 0, x0 + cw, ch)


def watermark_layer(width_px: int, height_px: int, opacity: float = WATERMARK_OPACITY) -> Image.Image:
    """A page-sized RGBA layer: the logo, rotated, centred, at `opacity`. Its proportions are never changed."""
    mark = logo()
    target_w = int(min(width_px, height_px) * WATERMARK_SCALE)
    scale = target_w / mark.width
    mark = mark.resize((max(1, round(mark.width * scale)), max(1, round(mark.height * scale))), Image.LANCZOS)
    mark = mark.rotate(WATERMARK_ANGLE, resample=Image.BICUBIC, expand=True)
    alpha = np.asarray(mark.getchannel("A"), dtype=np.float32) * opacity
    mark.putalpha(Image.fromarray(alpha.clip(0, 255).astype(np.uint8)))
    layer = Image.new("RGBA", (width_px, height_px), (255, 255, 255, 0))
    layer.alpha_composite(mark, ((width_px - mark.width) // 2, (height_px - mark.height) // 2))
    return layer


def blend_watermark(rgb: np.ndarray, opacity: float = WATERMARK_OPACITY) -> np.ndarray:
    """Puts the watermark INTO a scanned page image as a multiply blend, which is how ink behaves on paper: white paper
    takes the faint logo colour, dark print stays exactly as dark. So the mark sits 'behind' the text on a scan."""
    h, w = rgb.shape[:2]
    layer = np.asarray(watermark_layer(w, h, opacity), dtype=np.float32) / 255.0
    a = layer[..., 3:4]
    tint = 1.0 - a * (1.0 - layer[..., :3])
    return (rgb.astype(np.float32) * tint).round().clip(0, 255).astype(np.uint8)


def watermark_png(page_rect: pymupdf.Rect, dpi: int = 110) -> bytes:
    """The watermark as a transparent PNG for a whole page, to place UNDER a digital page's content."""
    w = max(1, round(page_rect.width / 72 * dpi))
    h = max(1, round(page_rect.height / 72 * dpi))
    buf = io.BytesIO()
    watermark_layer(w, h).save(buf, "PNG", optimize=True)
    return buf.getvalue()


def add_footer(page: pymupdf.Page, number: int, total: int) -> None:
    """The BoshPlus footer in the band below the content: brand on the left, "Page X of Y" on the right."""
    r = page.rect
    margin = 28.0 if r.width >= 400 else 14.0
    top = r.height - FOOTER_BAND
    page.draw_line((margin, top + 4), (r.width - margin, top + 4), color=FOOTER_LINE, width=0.5)
    baseline = r.height - 8.0
    page.insert_text((margin, baseline), FOOTER_TEXT, fontsize=FOOTER_SIZE, fontname="helv", color=FOOTER_COLOR)
    right = f"Page {number} of {total}"
    width = pymupdf.get_text_length(right, fontname="helv", fontsize=FOOTER_SIZE)
    page.insert_text((r.width - margin - width, baseline), right, fontsize=FOOTER_SIZE, fontname="helv", color=FOOTER_COLOR)
