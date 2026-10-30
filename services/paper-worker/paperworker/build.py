"""One past paper in, one clearer, branded PDF out (or a clear reason why not).

  * Digital pages are kept as they are: vectors and selectable text untouched, drawn above the watermark.
  * Scanned pages are rendered at their own resolution (150 to 300 dpi), made clearer (enhance.py), the watermark is
    blended into the paper, and Tesseract's words (when installed) go on as an invisible, searchable layer.
  * Every page gets the BoshPlus footer with "Page X of Y" in its own band, so nothing on the original is covered.
  * A file already made by this worker is refused, so a paper is never watermarked twice.
The output is then validated (validate.py). Only an output with no problems is `completed`; anything doubtful is
`needs_review` and the original keeps being served.
"""

from __future__ import annotations

import hashlib
import io
import time
from dataclasses import dataclass, field

import numpy as np
import pymupdf
from PIL import Image

from . import brand
from .classify import classify
from .enhance import enhance_scan, ink_agreement, rotate
from .ocr import run_ocr
from .validate import validate_output

PIPELINE_VERSION = 1
MARKER = "boshplus-enhanced"
MAX_PAGES = 300
JPEG_QUALITY = 72
# Print the enhancement may not lose, or invent, on a scanned page (share of the source's print kept / of the output's
# print that was in the source). Below these the page is reported and the paper waits for review.
MIN_INK_RECALL = 0.97
MIN_INK_PRECISION = 0.85


class DamagedPdf(Exception):
    """The source cannot be processed safely (not a PDF, encrypted, empty, too large). Not worth retrying."""


@dataclass
class Result:
    status: str  # "completed" | "needs_review"
    pdf: bytes
    classification: str
    ocr_status: str
    latex_status: str
    report: dict = field(default_factory=dict)
    problems: list[str] = field(default_factory=list)

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.pdf).hexdigest()

    @property
    def md5(self) -> str:
        return hashlib.md5(self.pdf).hexdigest()


def open_source(data: bytes) -> pymupdf.Document:
    if not data[:5] == b"%PDF-":
        raise DamagedPdf("not a PDF file")
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise DamagedPdf(f"the PDF cannot be opened: {exc}") from exc
    if doc.needs_pass and not doc.authenticate(""):
        raise DamagedPdf("the PDF is password-protected")
    if doc.page_count == 0:
        raise DamagedPdf("the PDF has no pages")
    if doc.page_count > MAX_PAGES:
        raise DamagedPdf(f"the PDF has {doc.page_count} pages (more than {MAX_PAGES}); split it first")
    if MARKER in (doc.metadata or {}).get("keywords", ""):
        raise DamagedPdf("this file was already made by the BoshPlus paper worker; process the original instead")
    return doc


def _jpeg(rgb: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, "JPEG", quality=JPEG_QUALITY, optimize=True, subsampling=2)
    return buf.getvalue()


def _invisible_words(page: pymupdf.Page, rect: pymupdf.Rect, words, img_w: int, img_h: int) -> int:
    """Puts OCR words on the page as invisible text over where they are in the scan. Returns how many."""
    sx, sy = rect.width / img_w, rect.height / img_h
    placed = 0
    for w in words:
        box = pymupdf.Rect(rect.x0 + w.left * sx, rect.y0 + w.top * sy, rect.x0 + (w.left + w.width) * sx, rect.y0 + (w.top + w.height) * sy)
        if box.is_empty or box.height < 2:
            continue
        size = max(3.0, box.height * 0.92)
        natural = pymupdf.get_text_length(w.text, fontname="helv", fontsize=size) or 1.0
        origin = pymupdf.Point(box.x0, box.y1 - box.height * 0.18)
        try:
            page.insert_text(origin, w.text, fontsize=size, fontname="helv", render_mode=3,
                             morph=(origin, pymupdf.Matrix(box.width / natural, 1)))
            placed += 1
        except Exception:
            continue  # a character the base font cannot write: that word is just not searchable
    return placed


def process_pdf(data: bytes, meta: dict, *, ocr: bool = True, time_limit: float = 600.0) -> Result:
    """`meta` is the paper's record (title, language, academicPath, subject, year ...)."""
    started = time.monotonic()
    src = open_source(data)
    overall, kinds = classify(src)
    out = pymupdf.open()
    total = src.page_count
    pages_report = []
    problems: list[str] = []
    ocr_states: list[str] = []

    for i, src_page in enumerate(src):
        if time.monotonic() - started > time_limit:
            raise TimeoutError(f"processing took longer than {time_limit:.0f} s (stopped at page {i + 1} of {total})")
        kind = kinds[i]
        rect = src_page.rect
        page = out.new_page(width=rect.width, height=rect.height)
        crect = brand.content_rect(page.rect, rect)
        entry = {"page": i + 1, "kind": kind.kind, "size": [round(rect.width, 1), round(rect.height, 1)], "textChars": kind.text_chars}

        if kind.kind == "scanned":
            dpi = int(min(300, max(150, kind.native_dpi or 200)))
            pix = src_page.get_pixmap(dpi=dpi, colorspace=pymupdf.csRGB, alpha=False)
            rgb = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).copy()
            enhanced, info = enhance_scan(rgb)
            # Fidelity: the clearer page must keep the source's print (compared after the same straightening).
            src_gray = np.asarray(Image.fromarray(rotate(rgb, info.skew) if info.straightened else rgb).convert("L"))
            out_gray = np.asarray(Image.fromarray(enhanced).convert("L"))
            recall, precision = ink_agreement(src_gray, out_gray, info.skew if info.straightened else 0.0, info.mask)
            if recall < MIN_INK_RECALL:
                problems.append(f"page {i + 1}: {100 * (1 - recall):.1f}% of the print was weakened or lost")
            if precision < MIN_INK_PRECISION:
                problems.append(f"page {i + 1}: {100 * (1 - precision):.1f}% of the output's print is not in the source")
            words_placed = 0
            if ocr:
                res = run_ocr(out_gray, meta.get("language") or "en")
                ocr_states.append(res.status)
                entry["ocr"] = {"status": res.status, "language": res.language, "words": len(res.words), "meanConfidence": res.mean_conf, "lowConfidenceShare": res.low_share, "error": res.error}
            branded = brand.blend_watermark(enhanced)
            page.insert_image(crect, stream=_jpeg(branded))
            if ocr and entry["ocr"]["status"] in ("done", "low_confidence"):
                words_placed = _invisible_words(page, crect, res.words, enhanced.shape[1], enhanced.shape[0])
            entry.update({"dpi": dpi, "pixels": [int(pix.width), int(pix.height)], "skew": info.skew, "straightened": info.straightened,
                          "faint": info.faint, "specksRemoved": info.specks_removed, "paperShare": info.paper_share, "background": [info.background_before, info.background_after],
                          "contrast": [info.contrast_before, info.contrast_after], "inkRecall": recall, "inkPrecision": precision,
                          "searchableWords": words_placed, "notes": info.notes})
        else:
            # Digital: the page itself, untouched, above the watermark.
            page.insert_image(page.rect, stream=brand.watermark_png(page.rect), overlay=False)
            page.show_pdf_page(crect, src, i)
        brand.add_footer(page, i + 1, total)
        pages_report.append(entry)

    out.set_metadata({
        "title": meta.get("title") or "",
        "author": "Original examination paper (BoshPlus adds branding and clarity only)",
        "subject": " ".join(str(x) for x in (meta.get("academicPath"), meta.get("subject"), meta.get("year")) if x),
        "keywords": f"{MARKER} pipeline={PIPELINE_VERSION} source-sha256={hashlib.sha256(data).hexdigest()}",
        "creator": "BoshPlus paper worker",
        "producer": f"BoshPlus paper worker v{PIPELINE_VERSION} (PyMuPDF {pymupdf.VersionBind})",
    })
    pdf = out.tobytes(garbage=3, deflate=True, deflate_images=True)
    out.close()

    checks = validate_output(src, pdf, [k.kind for k in kinds], len(data), [p.get("skew", 0.0) if p.get("straightened") else 0.0 for p in pages_report])
    problems.extend(checks["problems"])
    src.close()

    if not ocr or not ocr_states:
        ocr_status = "skipped" if overall == "digital" or not ocr else "unavailable"
    elif "failed" in ocr_states:
        ocr_status = "failed"
    elif "unavailable" in ocr_states:
        ocr_status = "unavailable"
    elif "low_confidence" in ocr_states:
        ocr_status = "low_confidence"
    else:
        ocr_status = "done"

    report = {
        "pipelineVersion": PIPELINE_VERSION,
        "classification": overall,
        "sourceBytes": len(data),
        "outputBytes": len(pdf),
        "pages": pages_report,
        "checks": checks["results"],
        "problems": problems,
        "latex": "skipped: the original is used. LaTeX reconstruction runs only from a structured copy of the paper that "
                 "someone verified line by line against the original, and none is marked so.",
        "seconds": round(time.monotonic() - started, 1),
    }
    return Result("needs_review" if problems else "completed", pdf, overall, ocr_status, "skipped", report, problems)
