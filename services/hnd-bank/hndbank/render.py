"""Student PDFs, made with a fixed ReportLab template from approved records only. No AI touches the wording here.

Three kinds:
    original     one paper rebuilt in its order with its instructions, sections, marks and figures. It is a faithful
                 re-typesetting of the scanned original, not a facsimile, and the PDF says so.
    compilation  questions from several papers grouped by source paper, each paper named. Labelled as a revision
                 compilation, never as an official paper.
    selection    the chosen questions in the chosen order, each with its source. Also never labelled official.

Maths (LaTeX in $...$ / $$...$$) is typeset with ziamath (pure Python, STIX fonts) and placed as high-resolution images;
if an expression cannot be typeset its LaTeX source is printed instead, so nothing is lost.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import tempfile
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

import pymupdf
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import CondPageBreak, Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .store import Bank

RENDER_VERSION = "1"
KINDS = ("original", "compilation", "selection")
MAX_QUESTIONS = 100
ID_RE = re.compile(r"^[a-z0-9][a-z0-9_.-]{2,159}$")
FONT_DIR = Path(__file__).parent / "fonts"
MATH_RE = re.compile(r"\$\$(.+?)\$\$|\$(.+?)\$", re.S)


class RenderError(Exception):
    """A request that cannot be served. `status` is the HTTP status to answer with; the message is safe to show."""

    def __init__(self, code: str, message: str, status: int = 400, details: Any = None):
        super().__init__(message)
        self.code, self.status, self.details = code, status, details


@dataclass
class RenderRequest:
    kind: str
    exam_id: str | None = None
    question_ids: list[str] = field(default_factory=list)
    title: str | None = None

    @classmethod
    def from_json(cls, data: Any) -> "RenderRequest":
        if not isinstance(data, dict):
            raise RenderError("bad_request", "The request must be a JSON object.")
        kind = data.get("kind")
        if kind not in KINDS:
            raise RenderError("bad_request", f"kind must be one of: {', '.join(KINDS)}.")
        title = data.get("title")
        if title is not None:
            if not isinstance(title, str):
                raise RenderError("bad_request", "title must be text.")
            title = "".join(ch for ch in unicodedata.normalize("NFC", title) if unicodedata.category(ch)[0] != "C").strip()[:80] or None
        if kind == "original":
            exam_id = data.get("examId", data.get("exam_id"))
            if not isinstance(exam_id, str) or not ID_RE.match(exam_id):
                raise RenderError("bad_request", "An original paper needs a valid examId.")
            if data.get("questionIds") or data.get("question_ids"):
                raise RenderError("bad_request", "An original paper is always the whole paper; use 'selection' to choose questions.")
            return cls(kind, exam_id=exam_id, title=None)
        qids = data.get("questionIds", data.get("question_ids"))
        if not isinstance(qids, list) or not qids:
            raise RenderError("bad_request", "Choose at least one question.")
        if len(qids) > MAX_QUESTIONS:
            raise RenderError("bad_request", f"At most {MAX_QUESTIONS} questions per PDF.")
        if not all(isinstance(q, str) and ID_RE.match(q) for q in qids):
            raise RenderError("bad_request", "Some question ids are not valid.")
        if len(set(qids)) != len(qids):
            raise RenderError("bad_request", "The same question was chosen twice.")
        return cls(kind, question_ids=list(qids), title=title)

    def to_json(self) -> dict[str, Any]:
        return {"kind": self.kind, "examId": self.exam_id, "questionIds": self.question_ids, "title": self.title}


# ------------------------------------------------------------------------------------------------ fonts and styles

_fonts_ready = False


def _register_fonts() -> None:
    global _fonts_ready
    if _fonts_ready:
        return
    pdfmetrics.registerFont(TTFont("Serif", str(FONT_DIR / "DejaVuSerif.ttf")))
    pdfmetrics.registerFont(TTFont("Serif-Bold", str(FONT_DIR / "DejaVuSerif-Bold.ttf")))
    pdfmetrics.registerFont(TTFont("Serif-Italic", str(FONT_DIR / "DejaVuSerif-Italic.ttf")))
    pdfmetrics.registerFont(TTFont("Serif-BoldItalic", str(FONT_DIR / "DejaVuSerif-BoldItalic.ttf")))
    pdfmetrics.registerFont(TTFont("Mono", str(FONT_DIR / "DejaVuSansMono.ttf")))
    pdfmetrics.registerFontFamily("Serif", normal="Serif", bold="Serif-Bold", italic="Serif-Italic", boldItalic="Serif-BoldItalic")
    _fonts_ready = True


BODY = 10.5
INK = colors.HexColor("#111111")
GREY = colors.HexColor("#555555")


def _styles() -> dict[str, ParagraphStyle]:
    # autoLeading="max": a line holding a tall formula (fraction, matrix, cases) grows to fit it instead of overlapping.
    base = ParagraphStyle("body", fontName="Serif", fontSize=BODY, leading=BODY * 1.45, textColor=INK, autoLeading="max")
    return {
        "body": base,
        "small": ParagraphStyle("small", parent=base, fontSize=8.5, leading=11, textColor=GREY),
        "center": ParagraphStyle("center", parent=base, alignment=TA_CENTER),
        "authority": ParagraphStyle("authority", parent=base, fontSize=9, leading=12, alignment=TA_CENTER, textColor=GREY),
        "title": ParagraphStyle("title", parent=base, fontName="Serif-Bold", fontSize=14, leading=19, alignment=TA_CENTER, spaceAfter=4),
        "subtitle": ParagraphStyle("subtitle", parent=base, fontSize=11, leading=15, alignment=TA_CENTER),
        "banner": ParagraphStyle("banner", parent=base, fontName="Serif-Bold", fontSize=9.5, leading=13, alignment=TA_CENTER,
                                 textColor=colors.HexColor("#8a1c1c")),
        "h2": ParagraphStyle("h2", parent=base, fontName="Serif-Bold", fontSize=11.5, leading=16, spaceBefore=10, spaceAfter=3),
        "source": ParagraphStyle("source", parent=base, fontName="Serif-Italic", fontSize=8.5, leading=11, textColor=GREY, spaceAfter=2),
        "marks": ParagraphStyle("marks", parent=base, fontName="Serif-Bold", fontSize=9, leading=12, alignment=TA_RIGHT),
        "cell": ParagraphStyle("cell", parent=base, fontSize=9, leading=12),
        "caption": ParagraphStyle("caption", parent=base, fontName="Serif-Italic", fontSize=8.5, leading=11, alignment=TA_CENTER, textColor=GREY),
    }


# ------------------------------------------------------------------------------------------------ maths


class MathCache:
    """LaTeX -> PNG files (300 dpi) with their size in points and depth below the baseline."""

    def __init__(self, folder: Path):
        self.folder = folder
        self.done: dict[str, tuple[str, float, float, float] | None] = {}
        self.failures: list[str] = []

    def image(self, latex: str, size: float) -> tuple[str, float, float, float] | None:
        key = hashlib.sha1(f"{size}|{latex}".encode()).hexdigest()[:16]
        if key in self.done:
            return self.done[key]
        try:
            import ziamath as zm

            zm.config.svg2 = False  # plain paths: renders correctly in MuPDF
            svg = zm.Latex(_tidy_latex(latex), size=size).svg()
            m = re.search(r'viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"', svg)
            _, y, w, h = map(float, m.groups())
            with pymupdf.open(stream=svg.encode(), filetype="svg") as doc:
                pix = doc[0].get_pixmap(dpi=300, alpha=False)
                path = self.folder / f"m{key}.png"
                pix.save(path)
            depth = max(0.0, h + y)  # viewBox y is the negative height above the baseline
            self.done[key] = (str(path), w, h, depth)
        except Exception:  # noqa: BLE001 - any typesetting failure falls back to printing the LaTeX source
            self.failures.append(latex)
            self.done[key] = None
        return self.done[key]


def _tidy_latex(s: str) -> str:
    # Spacing and text commands ziamath does not know, mapped to ones it does (same meaning).
    return (s.replace("\\dfrac", "\\frac").replace("\\tfrac", "\\frac").replace("\\displaystyle", "")
             .replace("\\colon", ":").replace("\\le ", "\\leq ").replace("\\ge ", "\\geq "))


# ------------------------------------------------------------------------------------------------ rendering


class _NumberedCanvas(rl_canvas.Canvas):
    """Adds "Page x of y" and the footer text once the total page count is known."""

    footer_left = ""
    footer_note = ""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved: list[dict] = []

    def showPage(self):
        self._saved.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._saved)
        for state in self._saved:
            self.__dict__.update(state)
            self.setFont("Serif", 8)
            self.setFillColor(GREY)
            self.drawString(2 * cm, 1.2 * cm, self.footer_left)
            self.drawRightString(A4[0] - 2 * cm, 1.2 * cm, f"Page {self._pageNumber} of {total}")
            if self.footer_note:
                self.drawCentredString(A4[0] / 2, 0.75 * cm, self.footer_note)
            super().showPage()
        super().save()


class Renderer:
    def __init__(self, bank: Bank, workdir: Path):
        _register_fonts()
        self.bank = bank
        self.s = _styles()
        self.math = MathCache(workdir)
        self.workdir = workdir
        self.warnings: list[str] = []
        self._ascent = 0.0
        self.frame_width = A4[0] - 4 * cm

    # ---- text with maths

    def _inline(self, text: str, size: float = BODY) -> str:
        """Paragraph markup for text with $inline$ maths; $$display$$ is split out by `blocks` first.
        Sets self._ascent to the tallest formula's height above the baseline (blocks() makes room for it)."""
        self._ascent = 0.0
        out = []
        pos = 0
        for m in re.finditer(r"\$(.+?)\$", text, re.S):
            out.append(_esc_text(text[pos:m.start()]))
            img = self.math.image(m.group(1), size)
            if img:
                path, w, h, depth = img
                out.append(f'<img src="{path}" width="{w:.2f}" height="{h:.2f}" valign="{-depth:.2f}"/>')
                self._ascent = max(self._ascent, h - depth)
            else:
                self.warnings.append(f"could not typeset: {m.group(1)[:60]}")
                out.append(f'<font name="Mono" size="{size - 1}">{escape(m.group(0))}</font>')
            pos = m.end()
        out.append(_esc_text(text[pos:]))
        return "".join(out)

    def blocks(self, text: str, style: ParagraphStyle, prefix: str = "") -> list:
        """Flowables for a text: paragraphs with inline maths, and centred display maths."""
        flow: list = []
        parts = re.split(r"\$\$(.+?)\$\$", text or "", flags=re.S)
        first = True
        for i, part in enumerate(parts):
            if i % 2 == 1:
                img = self.math.image(part, style.fontSize + 1)
                if img:
                    path, w, h, _ = img
                    scale = min(1.0, (self.frame_width - style.leftIndent - 10) / w)
                    im = Image(path, width=w * scale, height=h * scale)
                    im.hAlign = "CENTER"
                    flow += [Spacer(1, 3), im, Spacer(1, 3)]
                else:
                    self.warnings.append(f"could not typeset: {part[:60]}")
                    flow.append(Paragraph(f'<font name="Mono">{escape("$$" + part + "$$")}</font>', style))
                continue
            chunk = part.strip("\n")
            if not chunk and not (first and prefix):
                continue
            markup = (prefix if first else "") + self._inline(chunk, style.fontSize)
            if self._ascent > style.fontSize * 1.1:
                # A tall formula (cases, matrix, fraction) reaches above its line: keep it off the text above.
                flow.append(Spacer(1, self._ascent - style.fontSize * 0.8))
            flow.append(Paragraph(markup, style))
            first = False
        if first and prefix:
            flow.append(Paragraph(prefix, style))
        return flow

    # ---- one question (recursive)

    def question(self, node: dict[str, Any], depth: int, label: str, assets: dict[str, dict[str, Any]], source_note: str | None = None) -> list:
        indent = 16 * depth
        style = ParagraphStyle(f"q{depth}", parent=self.s["body"], leftIndent=indent + 22, firstLineIndent=-22, spaceBefore=4 if depth else 8)
        label_markup = f"<b>{escape(label)}</b>&nbsp;&nbsp;" if label else ""
        text_flow = self.blocks(node.get("text", ""), style, prefix=label_markup)
        marks = _marks_label(node)
        flow: list = []
        if source_note:
            flow.append(Paragraph(escape(source_note), ParagraphStyle("src", parent=self.s["source"], leftIndent=indent)))
        if marks and text_flow:
            # Marks sit on the right of the question's first block, as on the original papers.
            row = Table([[text_flow[0], Paragraph(escape(marks), self.s["marks"])]], colWidths=[self.frame_width - 100, 100])
            row.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                                     ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
            flow.append(row)
            flow += text_flow[1:]
        else:
            flow += text_flow
        opt_style = ParagraphStyle(f"o{depth}", parent=self.s["body"], leftIndent=indent + 44, firstLineIndent=-20, spaceBefore=1)
        for o in node.get("options", []):
            lab = f"{o['label']}." if o.get("label") and not o["label"].endswith((".", ")")) else (o.get("label") or "•")
            flow += self.blocks(o.get("text", ""), opt_style, prefix=f"{escape(lab)}&nbsp;&nbsp;")
        for t in node.get("tables", []):
            flow += self.table(t, indent + 22)
        for d in node.get("diagrams", []):
            flow += self.figure(d, assets, indent + 22)
        for sq in node.get("subquestions", []):
            flow += self.question(sq, depth + 1, sq.get("label") or "", assets)
        return flow

    def table(self, t: dict[str, Any], indent: float) -> list:
        rows = t.get("rows") or []
        if not rows:
            return []
        ncol = max(len(r) for r in rows)
        hdr = int(t.get("header_rows", 1) or 0)
        data = [[Paragraph(self._inline(c, 9), self.s["cell"]) for c in r + [""] * (ncol - len(r))] for r in rows]
        width = self.frame_width - indent
        tbl = Table(data, colWidths=[width / ncol] * ncol, hAlign="LEFT", repeatRows=hdr)
        style = [("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#444444")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                 ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4)]
        if hdr:
            style.append(("BACKGROUND", (0, 0), (-1, hdr - 1), colors.HexColor("#eeeeee")))
        tbl.setStyle(TableStyle(style))
        out: list = [Spacer(1, 4)]
        if t.get("caption"):
            out.append(Paragraph(self._inline(t["caption"], 8.5), ParagraphStyle("tc", parent=self.s["caption"], leftIndent=indent)))
        wrapper = Table([[tbl]], colWidths=[width], hAlign="RIGHT")
        wrapper.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
        return out + [wrapper, Spacer(1, 4)]

    def figure(self, ref: dict[str, Any], assets: dict[str, dict[str, Any]], indent: float) -> list:
        asset = assets.get(ref["asset_id"])
        data = self.bank.asset_bytes(asset["path"]) if asset else None
        if not data:
            self.warnings.append(f"figure {ref['asset_id']} is missing")
            note = f"[Figure not available here: see the original paper, page {ref.get('source_page')}.]"
            return [Paragraph(escape(note), ParagraphStyle("fm", parent=self.s["caption"], leftIndent=indent))]
        path = self.workdir / f"{ref['asset_id']}.png"
        path.write_bytes(data)
        w, h = asset["width"], asset["height"]
        max_w, max_h = self.frame_width - indent, 10 * cm
        # Crops are 220 dpi; show them at their printed size where they fit.
        scale = min(72 / 220, max_w / w, max_h / h)
        im = Image(str(path), width=w * scale, height=h * scale)
        im.hAlign = "CENTER"
        out = [Spacer(1, 4), im]
        if ref.get("caption"):
            out.append(Paragraph(self._inline(ref["caption"], 8.5), self.s["caption"]))
        return out + [Spacer(1, 4)]

    # ---- headers

    def exam_header(self, exam: dict[str, Any]) -> list:
        s = self.s
        flow: list = []
        if exam.get("authority"):
            flow.append(Paragraph(escape(exam["authority"]), s["authority"]))
            flow.append(Spacer(1, 4))
        title = exam.get("exam_title") or "Higher National Diploma (HND) Examination"
        year = " ".join(str(x) for x in (exam.get("exam_session"), exam.get("exam_year")) if x)
        if year and str(exam.get("exam_year")) not in title:
            title = f"{title} — {year}"
        flow.append(Paragraph(escape(title), s["title"]))
        info = []
        for label, value in (("Specialty/option", exam.get("specialty")), ("Paper", _join(exam.get("subject"), exam.get("subject_code"))),
                             ("Paper number", exam.get("paper_number")), ("Duration", exam.get("duration")), ("Credit", exam.get("credit")),
                             ("Total marks", _num(exam.get("total_marks")))):
            if value:
                info.append([Paragraph(f"<b>{escape(label)}:</b>", s["body"]), Paragraph(escape(str(value)), s["body"])])
        if info:
            t = Table(info, colWidths=[4.2 * cm, self.frame_width - 4.2 * cm], hAlign="LEFT")
            t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                                   ("TOPPADDING", (0, 0), (-1, -1), 1)]))
            flow += [Spacer(1, 6), t]
        if exam.get("general_instructions"):
            flow += [Spacer(1, 6), Paragraph("<b>GENERAL INSTRUCTIONS</b>", s["body"])]
            for ins in exam["general_instructions"]:
                flow += self.blocks(ins, ParagraphStyle("ins", parent=s["body"], leftIndent=14, bulletIndent=2), prefix="•&nbsp;")
        return flow

    def section_heading(self, sec: dict[str, Any]) -> list:
        head = sec["label"].rstrip(":")
        if sec.get("title"):
            head += f": {sec['title']}"
        if sec.get("marks") is not None:
            head += f" ({_num(sec['marks'])} marks)"
        flow: list = [CondPageBreak(4 * cm), Paragraph(escape(head), self.s["h2"])]
        for ins in sec.get("instructions", []):
            flow += self.blocks(ins, ParagraphStyle("si", parent=self.s["body"], fontName="Serif-Italic"))
        return flow


def _esc_text(t: str) -> str:
    """Escapes text for a Paragraph, keeping line breaks and leading spaces (code and lists)."""
    lines = escape(t).split("\n")
    out = []
    for line in lines:
        stripped = line.lstrip(" ")
        out.append("&nbsp;" * (len(line) - len(stripped)) + stripped)
    return "<br/>".join(out)


def _join(*parts) -> str | None:
    vals = [str(p) for p in parts if p]
    if len(vals) == 2:
        return f"{vals[0]} ({vals[1]})"
    return vals[0] if vals else None


def _num(v) -> str | None:
    if v is None:
        return None
    return f"{float(v):g}"


def _marks_label(node: dict[str, Any]) -> str | None:
    if node.get("marks_text"):
        return node["marks_text"] if node["marks_text"].startswith("(") else f"({node['marks_text']})"
    if node.get("marks") is not None:
        m = _num(node["marks"])
        return f"({m} mark{'s' if m != '1' else ''})"
    return None


def _source_line(exam: dict[str, Any], q: dict[str, Any]) -> str:
    sec = next((s for s in exam.get("sections", []) if s["id"] == q.get("section_id")), None)
    bits = [f"HND {exam.get('exam_year') or 'year unknown'}", exam.get("subject") or "paper", ]
    if exam.get("paper_number"):
        bits.append(f"Paper {exam['paper_number']}")
    if exam.get("specialty"):
        bits.append(exam["specialty"] if len(exam["specialty"]) < 60 else exam["specialty"][:57] + "…")
    where = f"Question {q.get('question_number')}" + (f", {sec['label'].rstrip(':')}" if sec else "")
    return "Source: " + " · ".join(str(b) for b in bits) + f" · {where}"


def cache_key(req: RenderRequest, exams: list[dict[str, Any]]) -> str:
    """Same request on the same published version of the papers = same file (so it is made once)."""
    versions = sorted(f"{e['id']}@{e.get('approved_at') or ''}@{e.get('published_at') or ''}" for e in exams)
    blob = json.dumps({"r": req.to_json(), "v": versions, "render": RENDER_VERSION}, sort_keys=True)
    return hashlib.sha256(blob.encode()).hexdigest()


def load(req: RenderRequest, bank: Bank) -> dict[str, Any]:
    """Fetches and checks everything the request needs. Raises RenderError (404) naming anything that is missing."""
    if req.kind == "original":
        paper = bank.get_exam(req.exam_id)
        if not paper or not paper["questions"]:
            raise RenderError("not_found", "That paper is not in the bank (or not approved yet).", 404)
        return {"exams": [paper["exam"]], "paper": paper}
    rows = bank.get_questions(req.question_ids)
    found = {r["question"]["id"] for r in rows}
    missing = [q for q in req.question_ids if q not in found]
    if missing:
        raise RenderError("not_found", f"{len(missing)} of the chosen questions are not available any more.", 404, {"missing": missing})
    exams = {r["exam"]["id"]: r["exam"] for r in rows}
    return {"exams": list(exams.values()), "rows": rows}


def render_pdf(req: RenderRequest, bank: Bank, loaded: dict[str, Any] | None = None) -> tuple[bytes, dict[str, Any]]:
    loaded = loaded or load(req, bank)
    with tempfile.TemporaryDirectory(prefix="hnd-render-") as tmp:
        r = Renderer(bank, Path(tmp))
        s = r.s
        story: list = []
        n_questions = 0
        if req.kind == "original":
            paper = loaded["paper"]
            exam = paper["exam"]
            assets = {a["id"]: a for a in paper["assets"]}
            story += r.exam_header(exam)
            pages = exam.get("source_pages") or []
            story.append(Spacer(1, 6))
            story.append(Paragraph(escape(
                f"Re-typeset by BoshPlus from the scanned original ({exam.get('source_filename')}, page{'s' if len(pages) > 1 else ''} "
                f"{_page_range(pages)}). Wording, numbering, marks and order follow the original; the layout is not a facsimile."), s["small"]))
            sections = {sec["id"]: sec for sec in exam.get("sections", [])}
            current = object()
            for q in paper["questions"]:
                if q.get("section_id") != current:
                    current = q.get("section_id")
                    if current in sections:
                        story += r.section_heading(sections[current])
                story.append(KeepTogether(r.question(q, 0, q.get("label") or q.get("question_number", ""), assets)))
                n_questions += 1
            title = f"HND {exam.get('exam_year') or ''} {exam.get('subject') or 'paper'}".strip()
            footer_left, footer_note = f"BoshPlus · {title}", ""
        else:
            rows = loaded["rows"]
            heading = "Revision compilation" if req.kind == "compilation" else "Selected HND past questions"
            story.append(Paragraph(escape(req.title or heading), s["title"]))
            if req.title:
                story.append(Paragraph(escape(heading), s["subtitle"]))
            story.append(Spacer(1, 4))
            story.append(Paragraph("NOT AN OFFICIAL EXAMINATION PAPER. Questions chosen from past HND papers for revision; each one shows the paper it comes from.", s["banner"]))
            story.append(Spacer(1, 8))
            if req.kind == "compilation":
                # Grouped by source paper (in the order the papers were first chosen), questions in their original order.
                order: list[str] = []
                for row in rows:
                    if row["exam"]["id"] not in order:
                        order.append(row["exam"]["id"])
                for eid in order:
                    group = sorted([row for row in rows if row["exam"]["id"] == eid], key=lambda row: row["question"]["position"])
                    exam = group[0]["exam"]
                    story += [CondPageBreak(4 * cm), Paragraph(escape(f"HND {exam.get('exam_year') or ''} — {exam.get('subject') or 'paper'}"
                                                                     + (f" (Paper {exam['paper_number']})" if exam.get("paper_number") else "")), s["h2"])]
                    if exam.get("specialty"):
                        story.append(Paragraph(escape(exam["specialty"]), s["source"]))
                    for row in group:
                        q = row["question"]
                        assets = {a["id"]: a for a in row["assets"]}
                        story.append(KeepTogether(r.question(q, 0, q.get("label") or q.get("question_number", ""), assets, source_note=_source_line(exam, q))))
                        n_questions += 1
            else:
                for i, row in enumerate(rows, start=1):
                    q, exam = row["question"], row["exam"]
                    assets = {a["id"]: a for a in row["assets"]}
                    story.append(KeepTogether(r.question(q, 0, f"{i}.", assets, source_note=_source_line(exam, q) + f" (printed as {q.get('label') or q.get('question_number')})")))
                    n_questions += 1
            footer_left = f"BoshPlus · {req.title or heading}"
            footer_note = "Not an official examination paper"

        buf = io.BytesIO()

        class Canvas(_NumberedCanvas):
            pass

        Canvas.footer_left = footer_left[:90]
        Canvas.footer_note = footer_note
        doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=1.8 * cm, bottomMargin=2 * cm,
                                title=footer_left.replace("BoshPlus · ", ""), author="BoshPlus", subject=f"HND past questions ({req.kind})",
                                creator=f"BoshPlus hnd-bank render v{RENDER_VERSION}")
        doc.build(story, canvasmaker=Canvas)
        pdf = buf.getvalue()
        with pymupdf.open(stream=pdf, filetype="pdf") as check:
            pages_out = check.page_count
        name = re.sub(r"[^A-Za-z0-9]+", "-", footer_left.replace("BoshPlus · ", "")).strip("-")[:60] or "hnd-questions"
        return pdf, {"pages": pages_out, "questions": n_questions, "warnings": r.warnings,
                     "filename": f"BoshPlus-{name}.pdf"}


def _page_range(pages: list[int]) -> str:
    if not pages:
        return "?"
    return str(pages[0]) if len(pages) == 1 else f"{pages[0]}–{pages[-1]}"
