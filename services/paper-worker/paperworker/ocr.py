"""Searchable text for scanned pages, with Tesseract, when it is installed.

The OCR text is put on the page as an INVISIBLE layer exactly over the words of the scan: the student sees the scan, and
search and copy find the words. Nothing on the visible page comes from OCR, so a misread word can never change the paper.
Each word's confidence is kept; a page with many unsure words is reported (the visible page is still the original scan).
"""

from __future__ import annotations

import shutil
from dataclasses import dataclass, field

import numpy as np

LANGS = {"en": "eng", "fr": "fra", "bilingual": "eng+fra"}
LOW_CONFIDENCE = 60


@dataclass
class Word:
    text: str
    left: int
    top: int
    width: int
    height: int
    conf: float


@dataclass
class OcrResult:
    status: str  # "done" | "low_confidence" | "unavailable" | "failed"
    language: str = ""
    words: list[Word] = field(default_factory=list)
    mean_conf: float | None = None
    low_share: float | None = None
    error: str | None = None


def available_languages() -> set[str]:
    if not shutil.which("tesseract"):
        return set()
    try:
        import pytesseract

        return set(pytesseract.get_languages(config=""))
    except Exception:
        return set()


def run_ocr(gray: np.ndarray, language: str) -> OcrResult:
    """OCR one page image. `language` is the paper's (en, fr, bilingual)."""
    have = available_languages()
    if not have:
        return OcrResult("unavailable", error="Tesseract is not installed")
    wanted = [code for code in LANGS.get(language, "eng").split("+") if code in have] or (["eng"] if "eng" in have else [])
    if not wanted:
        return OcrResult("unavailable", error="no Tesseract language data for this paper")
    lang = "+".join(wanted)
    try:
        import pytesseract

        data = pytesseract.image_to_data(gray, lang=lang, config="--psm 3", output_type=pytesseract.Output.DICT, timeout=120)
    except Exception as exc:  # a crash or timeout in Tesseract must not lose the page: the scan is still used
        return OcrResult("failed", language=lang, error=str(exc)[:300])
    words = []
    for i, text in enumerate(data["text"]):
        t = (text or "").strip()
        conf = float(data["conf"][i])
        if t and conf >= 0:
            words.append(Word(t, data["left"][i], data["top"][i], data["width"][i], data["height"][i], conf))
    if not words:
        return OcrResult("done", language=lang, words=[], mean_conf=None, low_share=None)
    confs = np.array([w.conf for w in words])
    mean = round(float(confs.mean()), 1)
    low = round(float((confs < LOW_CONFIDENCE).mean()), 3)
    status = "low_confidence" if mean < 70 or low > 0.2 else "done"
    return OcrResult(status, language=lang, words=words, mean_conf=mean, low_share=low)
