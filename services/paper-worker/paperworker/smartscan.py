"""SmartScan, step 1 and the job: read a past paper page by page, then find its questions (structure.py) and save them.

A page is read the cheapest reliable way:
  * digital page (real text): PyMuPDF's own text, with each line's position. No OCR, no cost.
  * scanned page: rendered at 200-300 dpi, turned upright when it is sideways or upside down (Tesseract's orientation
    check), straightened and evened out (enhance.py, the same cleaning the enhanced PDFs use), then Tesseract OCR with each
    word's confidence. Only when Tesseract is unsure of the page (mean confidence under SMARTSCAN_VISION_BELOW, 60) and an
    AI key is set, the page image is transcribed by the AI instead, and marked as such (never above 75% confidence).
Figures and tables are found on the page (images and vector drawings on digital pages; large regions of ink that are not
words on scans), cropped from the page exactly as printed, and uploaded next to a small picture of the whole page (for the
admin's side-by-side check). The original PDF is never changed.

Each page is reported as soon as it is read, so a failure costs one page, not the paper. A page that fails for a reason
worth retrying (network, a crash in Tesseract) is tried again later on its own.
"""

from __future__ import annotations

import hashlib
import socket
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np
import pymupdf

from .classify import classify
from .enhance import enhance_scan
from .ocr import LANGS, available_languages
from .structure import PageText, StructureError, Structurer, build_prompt, check
from .supa import Supabase, SupabaseError

Put = Callable[[str, bytes, str], None]

VISION_BELOW = 60.0
PAGE_IMAGE_WIDTH = 1100
FIGURE_DPI = 170


class PageError(Exception):
    def __init__(self, message: str, retryable: bool):
        super().__init__(message)
        self.retryable = retryable


@dataclass
class Settings:
    """From the environment: SMARTSCAN_OCR (auto | tesseract | vision), SMARTSCAN_VISION_BELOW (60)."""

    ocr: str = "auto"
    vision_below: float = VISION_BELOW

    @classmethod
    def from_env(cls, env: dict[str, str]) -> "Settings":
        mode = (env.get("SMARTSCAN_OCR") or "auto").strip().lower()
        try:
            below = float(env.get("SMARTSCAN_VISION_BELOW") or VISION_BELOW)
        except ValueError:
            below = VISION_BELOW
        return cls(mode if mode in ("auto", "tesseract", "vision") else "auto", max(0.0, min(below, 100.0)))


# ------------------------------------------------------------------------------------------------ figures


def _merge(rects: list[list[float]], gap: float = 0.01) -> list[list[float]]:
    """Joins boxes that touch or overlap (with a small gap), until none do."""
    boxes = [list(r) for r in rects]
    merged = True
    while merged:
        merged = False
        out: list[list[float]] = []
        for b in boxes:
            for o in out:
                if b[0] <= o[2] + gap and o[0] <= b[2] + gap and b[1] <= o[3] + gap and o[1] <= b[3] + gap:
                    o[:] = [min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3])]
                    merged = True
                    break
            else:
                out.append(b)
        boxes = out
    return boxes


def _is_figure(b: list[float]) -> bool:
    w, h = b[2] - b[0], b[3] - b[1]
    return w * h >= 0.012 and w >= 0.06 and h >= 0.03 and w * h <= 0.9


def digital_figures(page: pymupdf.Page) -> list[tuple[list[float], str]]:
    """Pictures and vector drawings on a digital page, as boxes 0..1, with 'table' when the box is full of text lines."""
    W, H = page.rect.width or 1, page.rect.height or 1
    raw: list[list[float]] = []
    for info in page.get_image_info():
        r = pymupdf.Rect(info["bbox"]) & page.rect
        if not r.is_empty:
            raw.append([r.x0 / W, r.y0 / H, r.x1 / W, r.y1 / H])
    clusters = page.cluster_drawings() if hasattr(page, "cluster_drawings") else [d["rect"] for d in page.get_drawings()]
    for r in clusters:
        r = pymupdf.Rect(r) & page.rect
        if not r.is_empty:
            raw.append([r.x0 / W, r.y0 / H, r.x1 / W, r.y1 / H])
    boxes = [b for b in _merge(raw) if _is_figure(b)]
    lines = [ln["bbox"] for blk in page.get_text("dict")["blocks"] if blk.get("type") == 0 for ln in blk["lines"]]
    out = []
    for b in boxes:
        inside = sum(1 for l in lines if l[0] / W >= b[0] - 0.005 and l[2] / W <= b[2] + 0.005 and l[1] / H >= b[1] - 0.005 and l[3] / H <= b[3] + 0.005)
        out.append((b, "table" if inside >= 6 else "figure"))
    return out


def scan_figures(gray: np.ndarray, word_boxes: list[tuple[int, int, int, int]]) -> list[list[float]]:
    """Large regions of ink on a scan that are not words: diagrams, graphs, drawn tables. Boxes 0..1."""
    import cv2

    h, w = gray.shape
    ink = (gray < 150).astype(np.uint8)
    for x, y, bw, bh in word_boxes:
        ink[max(0, y - 3): y + bh + 3, max(0, x - 3): x + bw + 3] = 0
    k = max(9, w // 90)
    closed = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, np.ones((k, k), np.uint8))
    count, _, stats, _ = cv2.connectedComponentsWithStats(closed, connectivity=8)
    boxes = []
    for i in range(1, count):
        x, y, bw, bh, area = stats[i]
        b = [x / w, y / h, (x + bw) / w, (y + bh) / h]
        # Real drawings have some ink in them; a smudge or the page's shadow fills its box or has almost nothing in it.
        if _is_figure(b) and 0.01 < area / (bw * bh) < 0.6:
            boxes.append(b)
    return [b for b in _merge(boxes) if _is_figure(b)][:12]


def _png(rgb: np.ndarray) -> bytes:
    import cv2

    ok, buf = cv2.imencode(".png", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    if not ok:
        raise PageError("could not encode a figure", retryable=False)
    return buf.tobytes()


def _jpeg(rgb: np.ndarray, width: int = PAGE_IMAGE_WIDTH) -> bytes:
    import cv2

    h, w = rgb.shape[:2]
    if w > width:
        rgb = cv2.resize(rgb, (width, round(h * width / w)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 72])
    if not ok:
        raise PageError("could not encode the page image", retryable=False)
    return buf.tobytes()


def _pixmap_rgb(pix: pymupdf.Pixmap) -> np.ndarray:
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    return a[..., :3].copy()


# ------------------------------------------------------------------------------------------------ reading a page


def read_digital(page: pymupdf.Page, doc_id: int, put: Put) -> dict:
    """A digital page: its own text, line by line with positions. Superscripts get a ^ so x2 reads as x^2."""
    W, H = page.rect.width or 1, page.rect.height or 1
    lines = []
    for blk in page.get_text("dict", sort=True)["blocks"]:
        if blk.get("type") != 0:
            continue
        for ln in blk["lines"]:
            text = "".join(("^" + s["text"] if s.get("flags", 0) & 1 and s["text"].strip() else s["text"]) for s in ln["spans"]).strip()
            if text:
                x0, y0, x1, y1 = ln["bbox"]
                lines.append({"t": text[:1000], "b": [round(max(0, x0 / W), 4), round(max(0, y0 / H), 4), round(min(1, x1 / W), 4), round(min(1, y1 / H), 4)]})
    n = page.number + 1
    figures = []
    for k, (b, kind) in enumerate(digital_figures(page), 1):
        clip = pymupdf.Rect(b[0] * W, b[1] * H, b[2] * W, b[3] * H) + (-6, -6, 6, 6)
        path = f"smartscan/{doc_id}/fig-{n}-{k}.png"
        put(path, page.get_pixmap(clip=clip & page.rect, dpi=FIGURE_DPI).tobytes("png"), "image/png")
        figures.append({"id": f"p{n}-{k}", "b": [round(v, 4) for v in b], "path": path, "kind": kind})
    image_path = f"smartscan/{doc_id}/page-{n}.jpg"
    put(image_path, _jpeg(_pixmap_rgb(page.get_pixmap(dpi=110, colorspace=pymupdf.csRGB, alpha=False))), "image/jpeg")
    return {"kind": "digital", "source": "text", "confidence": 100, "rotation": page.rotation, "text": "\n".join(l["t"] for l in lines),
            "lines": lines, "figures": figures, "imagePath": image_path}


def _upright(rgb: np.ndarray) -> tuple[np.ndarray, int]:
    """Turns a sideways or upside-down scan upright with Tesseract's orientation check. (0 when unsure.)"""
    try:
        import pytesseract

        osd = pytesseract.image_to_osd(rgb, config="--psm 0", output_type=pytesseract.Output.DICT, timeout=60)
        turn = int(osd.get("rotate", 0)) % 360
        if turn and float(osd.get("orientation_conf", 0)) >= 2.0:
            return np.ascontiguousarray(np.rot90(rgb, k=-(turn // 90))), turn
    except Exception:  # too little text to tell, or Tesseract without OSD data: keep the page as it is
        pass
    return rgb, 0


def _tesseract_lines(gray: np.ndarray, language: str) -> tuple[list[dict], float | None, list[tuple[int, int, int, int]]]:
    """Tesseract's words grouped into lines with positions (0..1), the mean word confidence, and the word boxes."""
    import pytesseract

    have = available_languages()
    wanted = [c for c in LANGS.get(language, "eng").split("+") if c in have] or (["eng"] if "eng" in have else [])
    if not wanted:
        raise PageError("no Tesseract language data on the worker for this paper", retryable=False)
    try:
        data = pytesseract.image_to_data(gray, lang="+".join(wanted), config="--psm 3", output_type=pytesseract.Output.DICT, timeout=180)
    except Exception as exc:
        raise PageError(f"Tesseract failed: {str(exc)[:200]}", retryable=True) from None
    h, w = gray.shape
    groups: dict[tuple[int, int, int], list[int]] = {}
    for i, t in enumerate(data["text"]):
        if (t or "").strip() and float(data["conf"][i]) >= 0:
            groups.setdefault((data["block_num"][i], data["par_num"][i], data["line_num"][i]), []).append(i)
    lines, confs, boxes = [], [], []
    for idx in groups.values():
        x0 = min(data["left"][i] for i in idx)
        y0 = min(data["top"][i] for i in idx)
        x1 = max(data["left"][i] + data["width"][i] for i in idx)
        y1 = max(data["top"][i] + data["height"][i] for i in idx)
        lines.append({"t": " ".join(data["text"][i].strip() for i in idx)[:1000], "b": [round(x0 / w, 4), round(y0 / h, 4), round(x1 / w, 4), round(y1 / h, 4)]})
        for i in idx:
            confs.append((float(data["conf"][i]), len(data["text"][i].strip())))
            boxes.append((data["left"][i], data["top"][i], data["width"][i], data["height"][i]))
    lines.sort(key=lambda l: (round(l["b"][1], 2), l["b"][0]))
    mean = round(sum(c * n for c, n in confs) / max(1, sum(n for _, n in confs)), 1) if confs else None
    return lines, mean, boxes


def read_scanned(page: pymupdf.Page, doc_id: int, language: str, put: Put, settings: Settings, structurer: Structurer | None, native_dpi: float | None = None) -> dict:
    """A scanned page: upright, straightened, evened out, then OCR (or the AI for a page Tesseract cannot read)."""
    import cv2

    dpi = int(min(300, max(200, native_dpi or 200)))
    rgb = _pixmap_rgb(page.get_pixmap(dpi=dpi, colorspace=pymupdf.csRGB, alpha=False))
    tesseract = bool(available_languages()) and settings.ocr != "vision"
    turned = 0
    if tesseract:
        rgb, turned = _upright(rgb)
    clean, info = enhance_scan(rgb)
    gray = cv2.cvtColor(clean, cv2.COLOR_RGB2GRAY)
    lines: list[dict] = []
    conf: float | None = None
    boxes: list[tuple[int, int, int, int]] = []
    source = "tesseract"
    if tesseract:
        lines, conf, boxes = _tesseract_lines(gray, language)
    use_vision = structurer is not None and settings.ocr != "tesseract" and (not tesseract or conf is None or conf < settings.vision_below)
    if use_vision:
        try:
            text = structurer.read_image(_png(clean), language)
        except StructureError as exc:
            if not lines:
                raise PageError(f"the page could not be read: {exc}", retryable=exc.retryable) from None
        else:
            rows = [r.strip() for r in text.splitlines() if r.strip()]
            # The AI gives no positions: lines are spread down the page, so the admin's highlight is approximate.
            lines = [{"t": r[:1000], "b": [0.05, round(0.04 + 0.92 * i / max(1, len(rows)), 4), 0.95, round(0.04 + 0.92 * (i + 1) / max(1, len(rows)), 4)]} for i, r in enumerate(rows)]
            source, conf = "vision", 70.0
    if not tesseract and not use_vision:
        raise PageError("this page is a scan and the worker has neither Tesseract nor an AI key to read it", retryable=False)
    if not lines:
        raise PageError("no text could be read on this page", retryable=False)
    n = page.number + 1
    figures = []
    h, w = gray.shape
    for k, b in enumerate(scan_figures(gray, boxes) if source == "tesseract" else [], 1):
        x0, y0 = max(0, int(b[0] * w) - 8), max(0, int(b[1] * h) - 8)
        x1, y1 = min(w, int(b[2] * w) + 8), min(h, int(b[3] * h) + 8)
        path = f"smartscan/{doc_id}/fig-{n}-{k}.png"
        put(path, _png(clean[y0:y1, x0:x1]), "image/png")
        figures.append({"id": f"p{n}-{k}", "b": [round(v, 4) for v in b], "path": path, "kind": "figure"})
    image_path = f"smartscan/{doc_id}/page-{n}.jpg"
    put(image_path, _jpeg(clean), "image/jpeg")
    return {"kind": "scanned", "source": source, "confidence": conf if conf is not None else 0, "rotation": round(turned + (info.skew if info.straightened else 0.0), 2),
            "text": "\n".join(l["t"] for l in lines), "lines": lines, "figures": figures, "imagePath": image_path}


# ------------------------------------------------------------------------------------------------ the job


def _page_text(page: int, r: dict) -> PageText:
    return PageText(page, r.get("source") or "text", float(r.get("confidence") or 0), r.get("lines") or [], r.get("figures") or [])


def process(db: Supabase, item: dict, worker: str, structurer: Structurer | None, settings: Settings, lease: int = 1800) -> str:
    """Works on one claimed document. Returns what became of it: ready | partial | empty | failed | waiting | retry."""
    doc, paper = item["doc"], item["paper"]
    did = doc["id"]
    base = {"p_doc": did, "p_worker": worker}
    put: Put = lambda path, data, ctype: db.upload(path, data, ctype)  # noqa: E731

    def fail(message: str, retryable: bool) -> str:
        return db.rpc("ss_doc_fail", {**base, "p_error": message[:2000], "p_retryable": retryable})

    if not paper.get("current", True):
        return fail("the paper's file changed since this scan was asked for; the new file gets its own scan", False)
    try:
        data = db.download(paper["storagePath"])
    except SupabaseError as exc:
        return fail(f"could not download the paper: {exc}", exc.retryable)
    if hashlib.sha256(data).hexdigest() != doc["sourceSha256"]:
        return fail("the file in storage is not the one this scan is for", False)
    try:
        pdf = pymupdf.open(stream=data, filetype="pdf")
        if pdf.needs_pass or pdf.page_count == 0 or pdf.page_count > 300:
            raise ValueError("password-protected, empty or over 300 pages")
    except Exception as exc:
        return fail(f"the PDF cannot be read: {exc}", False)

    pages = item.get("pages") or []
    kinds = {k.number: k for k in classify(pdf)[1]}
    if not pages or len(pages) != pdf.page_count:
        db.rpc("ss_doc_pages", {**base, "p_pages": [{"page": k, "kind": kinds[k].kind} for k in sorted(kinds)]})
        known = {p["page"]: p for p in pages}
        pages = [known.get(k) or {"page": k, "kind": kinds[k].kind, "status": "pending", "due": True} for k in sorted(kinds)]
    db.rpc("ss_doc_step", {**base, "p_step": "analysing", "p_lease_seconds": lease})

    read: dict[int, PageText] = {p["page"]: _page_text(p["page"], p) for p in pages if p.get("status") == "done"}
    waiting = False
    started = time.monotonic()
    for i, p in enumerate(pages):
        if p.get("status") != "pending":
            continue
        if not p.get("due", True):
            waiting = True
            continue
        n = p["page"]
        try:
            if kinds[n].kind == "scanned":
                result = read_scanned(pdf[n - 1], did, paper.get("language") or "en", put, settings, structurer, kinds[n].native_dpi)
            else:
                result = read_digital(pdf[n - 1], did, put)
        except PageError as exc:
            if db.rpc("ss_page_put", {**base, "p_page": n, "p_result": {"error": str(exc), "retryable": exc.retryable}}) == "pending":
                waiting = True
            continue
        except (SupabaseError, socket.timeout, OSError) as exc:  # an upload that did not go through: this page again later
            if db.rpc("ss_page_put", {**base, "p_page": n, "p_result": {"error": f"upload failed: {str(exc)[:200]}", "retryable": True}}) == "pending":
                waiting = True
            continue
        db.rpc("ss_page_put", {**base, "p_page": n, "p_result": result})
        read[n] = _page_text(n, result)
        if i % 10 == 9 or time.monotonic() - started > lease / 3:  # keep the lease while a long paper is read
            db.rpc("ss_doc_step", {**base, "p_step": "ocr" if kinds[n].kind == "scanned" else "text", "p_lease_seconds": lease})
            started = time.monotonic()
    if waiting:
        db.rpc("ss_doc_release", base)
        return "waiting"

    if not read:
        return db.rpc("ss_doc_put", {**base, "p_result": {"questions": []}})["status"]
    if structurer is None:
        return fail("no AI key on the worker (GEMINI_API_KEY): pages are read, questions cannot be found yet", True)
    db.rpc("ss_doc_step", {**base, "p_step": "questions", "p_lease_seconds": lease})
    try:
        system, user = build_prompt(paper, [read[k] for k in sorted(read)])
        raw = structurer.structure(system, user)
    except StructureError as exc:
        return fail(f"finding the questions failed: {exc}", exc.retryable)
    db.rpc("ss_doc_step", {**base, "p_step": "diagrams", "p_lease_seconds": lease})
    meta, questions = check(raw, [read[k] for k in sorted(read)])
    db.rpc("ss_doc_step", {**base, "p_step": "saving", "p_lease_seconds": lease})
    state = db.rpc("ss_doc_put", {**base, "p_result": {"meta": meta, "model": {"name": getattr(structurer, "name", "unknown")}, "questions": questions}})
    return state["status"] if isinstance(state, dict) else "ready"


def run(db: Supabase, structurer: Structurer | None, settings: Settings, worker: str | None = None, max_docs: int | None = None, lease: int = 1800,
        log: Callable[[str], None] = print) -> list[str]:
    """Works through every document waiting for SmartScan, then stops."""
    worker = worker or f"smartscan-{socket.gethostname()}"
    outcomes: list[str] = []
    while max_docs is None or len(outcomes) < max_docs:
        item = db.rpc("ss_doc_claim", {"p_worker": worker, "p_lease_seconds": lease})
        if not item:
            break
        title = item["paper"].get("title", item["paper"].get("id"))
        try:
            outcome = process(db, item, worker, structurer, settings, lease)
        except SupabaseError as exc:  # the database went away mid-way: the lease runs out and the document is picked up again
            outcome = "retry"
            log(f"  {title}: interrupted ({exc})")
        log(f"{title}: {outcome}")
        outcomes.append(outcome)
    return outcomes


# ------------------------------------------------------------------------------------------------ one local file


class LocalPut:
    """Saves crops and page images in a folder instead of the bucket (for `smartscan file`)."""

    def __init__(self, folder: Path):
        self.folder = folder
        folder.mkdir(parents=True, exist_ok=True)

    def __call__(self, path: str, data: bytes, content_type: str) -> None:
        (self.folder / path.rsplit("/", 1)[-1]).write_bytes(data)


def read_file(data: bytes, language: str, folder: Path, structurer: Structurer | None, settings: Settings, meta: dict | None = None) -> dict:
    """Reads one local PDF (nothing sent anywhere except to the AI, when a key is set) and returns what SmartScan found."""
    pdf = pymupdf.open(stream=data, filetype="pdf")
    put = LocalPut(folder)
    kinds = {k.number: k for k in classify(pdf)[1]}
    pages, problems = [], []
    for n in sorted(kinds):
        try:
            r = read_scanned(pdf[n - 1], 0, language, put, settings, structurer, kinds[n].native_dpi) if kinds[n].kind == "scanned" else read_digital(pdf[n - 1], 0, put)
            pages.append(_page_text(n, r))
        except PageError as exc:
            problems.append(f"page {n}: {exc}")
    out: dict = {"pages": [{"page": p.page, "source": p.source, "confidence": p.confidence, "lines": len(p.lines), "figures": [f["id"] for f in p.figures]} for p in pages], "problems": problems}
    if structurer and pages:
        system, user = build_prompt({"language": language, **(meta or {})}, pages)
        out["meta"], out["questions"] = check(structurer.structure(system, user), pages)
    return out

