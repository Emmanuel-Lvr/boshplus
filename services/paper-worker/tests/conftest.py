"""Synthetic test documents (nothing here is a real examination paper)."""

from __future__ import annotations

import io
import sys
from pathlib import Path

import numpy as np
import pymupdf
import pytest
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

LINES = [
    "SYNTHETIC EXAMINATION PAPER 2099",
    "Section A: Multiple choice (40 marks)",
    "1) Which of the following is a prime number?",
    "   a) 21   b) 23   c) 27   d) 33",
    "2) Solve 2x + 3 = 11 and give x.",
    "3) A car travels 120 km in 2 hours. Find its speed.",
    "4) Define the term operating system.",
    "5) State two features of a database.",
]


def digital_pdf(lines=LINES, pages=1, landscape=False, extra=None) -> bytes:
    doc = pymupdf.open()
    for n in range(pages):
        w, h = (842, 595) if landscape else (595, 842)
        page = doc.new_page(width=w, height=h)
        y = 70
        for line in lines:
            page.insert_text((60, y), line, fontsize=12, fontname="helv")
            y += 22
        page.insert_text((w - 120, h - 30), f"Page {n + 1} of {pages}", fontsize=9)
        if extra:
            extra(page)
    return doc.tobytes()


def _font(size):
    for f in ("/System/Library/Fonts/Supplemental/Times New Roman.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"):
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def scan_image(lines=LINES, faded=False, skew=0.0, shade=True, size=(1240, 1754)) -> Image.Image:
    """A page photographed by a phone: grey paper, uneven light, optionally faded print and a crooked angle."""
    img = Image.new("L", size, 255)
    d = ImageDraw.Draw(img)
    ink = 150 if faded else 20
    y = 140
    for line in lines * 3:
        d.text((110, y), line, fill=ink, font=_font(30))
        y += 52
    arr = np.asarray(img, dtype=np.float32)
    if shade:
        gx = np.linspace(0.78, 0.95, size[0])[None, :]
        gy = np.linspace(0.92, 0.80, size[1])[:, None]
        arr = arr * gx * gy
    img = Image.fromarray(arr.clip(0, 255).astype(np.uint8)).convert("RGB")
    if skew:
        img = img.rotate(skew, resample=Image.BICUBIC, fillcolor=(200, 200, 200))
    return img


def scanned_pdf(pages=1, text_layer=False, **kw) -> bytes:
    doc = pymupdf.open()
    for _ in range(pages):
        page = doc.new_page(width=595, height=842)
        buf = io.BytesIO()
        scan_image(**kw).save(buf, "JPEG", quality=85)
        page.insert_image(page.rect, stream=buf.getvalue())
        if text_layer:  # an OCR layer like CamScanner's: invisible words
            y = 70
            for line in LINES:
                page.insert_text((55, y), line, fontsize=11, render_mode=3)
                y += 25
    return doc.tobytes()


@pytest.fixture
def meta():
    return {"title": "SYNTHETIC paper", "language": "en", "academicPath": "HND", "subject": "Synthetic Studies", "year": 2099}
