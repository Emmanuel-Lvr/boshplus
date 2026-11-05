"""SmartScan, step 2: from the text of every page to numbered questions, then checked against that text.

An AI model (Gemini by default) reads the pages, each line tagged with its page and line number, and returns the paper's
structure as JSON: sections, questions, parts (a), (b), marks, the lines each question starts and ends on, and the figures
it uses. It is told to copy the wording exactly and to flag what it is unsure of.

Then nothing it says is taken on trust (`check`): every question's words must be on the pages (otherwise `not_in_source`),
numbering gaps and missing marks are flagged, a question that mentions a figure but has none is flagged, and a confidence
is worked out from how well the page was read and how well the question matches it. The database holds back anything
under 70% or with a serious flag; an admin decides.

The model is reached with the standard library only (urllib); the key comes from GEMINI_API_KEY on the worker's machine.
"""

from __future__ import annotations

import json
import re
import ssl
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Protocol

import certifi

MAX_CHARS = 300_000
LEVELS = {"GCE_OL": "GCE Ordinary Level", "GCE_AL": "GCE Advanced Level", "HND": "HND", "BTS": "BTS"}


class StructureError(Exception):
    def __init__(self, message: str, retryable: bool = True):
        super().__init__(message)
        self.retryable = retryable


class Structurer(Protocol):
    """Anything that turns a prompt into the paper's structure (a dict). Gemini in production, a stand-in in tests."""

    name: str

    def structure(self, system: str, user: str) -> dict: ...

    def read_image(self, png: bytes, language: str) -> str: ...


@dataclass
class PageText:
    page: int
    source: str  # text | tesseract | vision
    confidence: float
    lines: list[dict]  # [{"t": str, "b": [x0, y0, x1, y1]}]
    figures: list[dict] = field(default_factory=list)  # [{"id", "b", "path", "kind"}]


# ------------------------------------------------------------------------------------------------ the prompt

SYSTEM = """You turn the text of an examination paper into structured JSON. The paper is Cameroonian ({level}); papers
can be in English or French. Every line of the paper is given as [p<page> L<line>] text. Figures and tables that were
found on the pages are listed as [fig <id>] with the page and nearby lines.

Rules, all of them strict:
1. Never invent questions, words, numbers or marks. Copy every question's wording EXACTLY as printed, including its
   instructions ("Answer ALL questions"), units and punctuation. Do not correct spelling or grammar.
2. Never leave out a question. Every numbered question in the text must appear once.
3. Keep the paper's own numbering ("1", "2", "3a", "IV") and its parts' labels ("a", "b", "i", "ii"). A part's text goes in
   "parts", not in the question's "text"; the stem before the first part goes in "text".
4. A question that runs over several pages is ONE question: give the page it starts and the page it ends on.
   Do not merge two different questions.
5. Marks: only when printed next to the question or part (e.g. "(4 marks)", "[10]"). Otherwise null.
6. Mathematics: write it in LaTeX between $...$ exactly as it reads (x^2 becomes $x^2$, a fraction $\\frac{{a}}{{b}}$),
   set "hasMath": true. Do not simplify or solve anything. If a symbol cannot be read, keep it as it appears and add the
   flag "unreadable_symbols".
7. Figures: list in "figures" the ids of the figures/tables a question uses (by its words, "Figure 2", "the table below",
   or by position). If a question mentions a figure that is not in the list, add the flag "missing_figure".
8. If you are not sure something is a question, or a question looks cut off, still include it and set "uncertain": true
   with a flag: "incomplete", "merged" (may be two questions), "missing_number" (no number printed).
9. Section headers ("SECTION A", "PART II") and their instructions go in meta.sections, not in questions.
10. A marking scheme, examiner's report or answer sheet has no questions to extract: return an empty "questions" list.

Return ONLY JSON of this shape:
{{"meta": {{"title": str|null, "subject": str|null, "year": int|null, "level": str|null, "board": str|null,
  "paperNumber": str|null, "instructions": str|null, "sections": [{{"name": "A", "instructions": str|null}}]}},
  "questions": [{{"number": str|null, "section": str|null, "text": str, "marks": int|null,
    "start": "p<page> L<line>", "end": "p<page> L<line>", "hasMath": bool,
    "parts": [{{"label": str, "text": str, "marks": int|null}}], "figures": [str], "uncertain": bool, "flags": [str]}}]}}"""


def build_prompt(paper: dict, pages: list[PageText]) -> tuple[str, str]:
    level = LEVELS.get(paper.get("academicPath") or "", "an examination")
    known = ", ".join(f"{k}: {v}" for k, v in (("title", paper.get("title")), ("subject", paper.get("subject")), ("year", paper.get("year")),
                                                ("paper", paper.get("paperNumber")), ("kind", paper.get("kind"))) if v)
    out: list[str] = [f"What the library already knows about this file: {known}.", ""]
    for p in pages:
        for i, line in enumerate(p.lines, 1):
            out.append(f"[p{p.page} L{i}] {line['t']}")
        for f in p.figures:
            near = _near_lines(p, f["b"])
            out.append(f"[fig {f['id']}] {f.get('kind', 'figure')} on page {p.page}" + (f", near: {near}" if near else ""))
    text = "\n".join(out)
    if len(text) > MAX_CHARS:
        raise StructureError(f"the paper's text is too long to structure ({len(text)} characters)", retryable=False)
    return SYSTEM.format(level=level), text


def _near_lines(page: PageText, box: list[float]) -> str:
    """The lines just above a figure (its caption or the question that uses it), shortened."""
    above = [ln["t"] for ln in page.lines if ln["b"][3] <= box[1] + 0.01][-2:]
    below = [ln["t"] for ln in page.lines if ln["b"][1] >= box[3] - 0.01][:1]
    return " / ".join(t[:80] for t in above + below)


# ------------------------------------------------------------------------------------------------ Gemini


class GeminiStructurer:
    """Gemini's REST API (generateContent, JSON mode). Models are tried in order; overload and network errors try the next."""

    def __init__(self, key: str, models: list[str] | None = None, timeout: float = 180.0):
        if not key:
            raise ValueError("GEMINI_API_KEY is missing")
        self.key = key
        self.models = models or ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
        self.timeout = timeout
        self.name = self.models[0]
        self._ssl = ssl.create_default_context(cafile=certifi.where())

    @classmethod
    def from_env(cls, env: dict[str, str]) -> "GeminiStructurer":
        models = [m.strip() for m in (env.get("SMARTSCAN_MODEL") or "").split(",") if m.strip()]
        return cls(env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY", ""), models or None)

    def _call(self, model: str, body: dict) -> dict:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                     headers={"content-type": "application/json", "x-goog-api-key": self.key})
        with urllib.request.urlopen(req, timeout=self.timeout, context=self._ssl) as r:
            return json.loads(r.read())

    #: Waits before trying the same model again when it is overloaded (503) or rate-limited (429): spikes are usually short.
    BUSY_WAITS = (3.0, 8.0, 20.0)

    def _generate(self, body: dict) -> str:
        last: Exception | None = None
        for model in self.models:
            for wait in (*self.BUSY_WAITS, None):
                busy = False
                try:
                    data = self._call(model, body)
                    self.name = model
                    parts = ((data.get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
                    text = "".join(p.get("text", "") for p in parts).strip()
                    if text:
                        return text
                    last = StructureError(f"{model} returned nothing ({(data.get('candidates') or [{}])[0].get('finishReason')})")
                except urllib.error.HTTPError as e:
                    detail = e.read()[:200].decode("utf8", "replace")
                    if e.code in (400, 401, 403) and "API key" in detail:
                        raise StructureError("the Gemini key was rejected", retryable=False) from None
                    last = StructureError(f"{model}: {e.code} {detail}", retryable=e.code == 429 or e.code >= 500)
                    if not last.retryable:
                        raise last from None
                    busy = e.code in (429, 503)
                except (urllib.error.URLError, TimeoutError, OSError) as e:
                    last = StructureError(f"{model}: {e}")
                # The same model again only while it says it is busy; anything else moves on to the next model.
                if not busy or wait is None:
                    break
                self._sleep(wait)
            self._sleep(2)
        raise last or StructureError("no model answered")

    def _sleep(self, seconds: float) -> None:
        time.sleep(seconds)

    def structure(self, system: str, user: str) -> dict:
        text = self._generate({
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0, "maxOutputTokens": 65536},
        })
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            raise StructureError("the model's answer was not valid JSON") from None

    def read_image(self, png: bytes, language: str) -> str:
        """Transcribes a page image word for word (used only when Tesseract could not read it well)."""
        import base64

        return self._generate({
            "contents": [{"role": "user", "parts": [
                {"inline_data": {"mime_type": "image/png", "data": base64.b64encode(png).decode()}},
                {"text": "Transcribe this examination page EXACTLY, line by line, in reading order, in its own language "
                         f"({'French' if language == 'fr' else 'English'} expected). Write mathematics in LaTeX between $...$. "
                         "Do not add, correct, summarise or translate anything. Write [?] for anything you cannot read."}]}],
            "generationConfig": {"temperature": 0, "maxOutputTokens": 8192},
        })


# ------------------------------------------------------------------------------------------------ checking the answer

_LATEX_CMD = re.compile(r"\\[a-zA-Z]+")
_WORD = re.compile(r"[0-9a-zà-ÿ]+", re.IGNORECASE)
_REF = re.compile(r"\b(fig(ure)?\.?|diagram|table|graph|map|circuit|drawing|sch[ée]ma|tableau)\b", re.IGNORECASE)
_LINE_REF = re.compile(r"p(\d+)\s*L(\d+)")
SERIOUS = {"not_in_source", "merged", "incomplete", "missing_number", "unreadable_symbols", "missing_figure"}


def words(text: str) -> list[str]:
    """The words of a text for comparing with the page: LaTeX commands and symbols removed, lower case."""
    return [w.lower() for w in _WORD.findall(_LATEX_CMD.sub(" ", text.replace("$", " ")))]


def _number_value(n: str | None) -> int | None:
    m = re.match(r"^(\d+)", (n or "").strip())
    return int(m.group(1)) if m else None


def _line_ref(ref: object, pages: dict[int, PageText]) -> tuple[int, int] | None:
    """"p3 L12" -> (3, 11): the page and the 0-based index of the line, when that line exists."""
    m = _LINE_REF.search(str(ref or ""))
    if not m:
        return None
    page, line = int(m.group(1)), int(m.group(2))
    p = pages.get(page)
    if not p or not 1 <= line <= len(p.lines):
        return None
    return page, line - 1


def _int(v: object) -> int | None:
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v if 0 <= v <= 200 else None
    if isinstance(v, str) and v.strip().isdigit():
        n = int(v.strip())
        return n if n <= 200 else None
    return None


def _clip(v: object, n: int) -> str | None:
    return v.strip()[:n] if isinstance(v, str) and v.strip() else None


def check(raw: dict, pages: list[PageText]) -> tuple[dict, list[dict]]:
    """The model's answer made safe: shapes checked, figures resolved to crops, each question compared with the pages,
    flagged and given a confidence. Returns (meta, questions) ready for `ss_doc_put`."""
    by_page = {p.page: p for p in pages}
    figures = {f["id"]: (p.page, f) for p in pages for f in p.figures}
    source_words = {w for p in pages for ln in p.lines for w in words(ln["t"])}
    page_conf = {p.page: (p.confidence if p.source != "vision" else min(p.confidence, 75.0)) for p in pages}
    page_source = {p.page: p.source for p in pages}

    meta_in = raw.get("meta") if isinstance(raw.get("meta"), dict) else {}
    meta = {k: _clip(meta_in.get(k), 300) for k in ("title", "subject", "level", "board", "paperNumber", "instructions")}
    meta["year"] = meta_in.get("year") if isinstance(meta_in.get("year"), int) and 1980 <= meta_in["year"] <= 2100 else None
    meta["sections"] = [{"name": _clip(s.get("name"), 40), "instructions": _clip(s.get("instructions"), 600)}
                        for s in (meta_in.get("sections") or []) if isinstance(s, dict) and _clip(s.get("name"), 40)][:20]
    meta = {k: v for k, v in meta.items() if v not in (None, [])}

    out: list[dict] = []
    first_page = min(by_page) if by_page else 1
    for q in raw.get("questions") or []:
        if not isinstance(q, dict) or not _clip(q.get("text"), 8000) and not q.get("parts"):
            continue
        flags = {f for f in (q.get("flags") or []) if isinstance(f, str) and re.fullmatch(r"[a-z_]{3,40}", f)}
        parts = [{"label": _clip(p.get("label"), 12) or chr(97 + i), "text": _clip(p.get("text"), 4000), "marks": _int(p.get("marks"))}
                 for i, p in enumerate(q.get("parts") or []) if isinstance(p, dict) and _clip(p.get("text"), 4000)][:30]
        text = _clip(q.get("text"), 8000) or "(see the parts below)"
        start = _line_ref(q.get("start"), by_page)
        end = _line_ref(q.get("end"), by_page)
        page_start = start[0] if start else (_int(q.get("pageStart")) or first_page)
        page_end = max(page_start, end[0] if end else (_int(q.get("pageEnd")) or page_start))
        if page_start not in by_page:
            flags.add("incomplete")
            page_start = page_end = first_page
        # Where it is on its first page, from its first line to its last one there (for the admin's highlight).
        bbox = None
        if start:
            lines = by_page[page_start].lines
            last_line = end[1] if end and end[0] == page_start else len(lines) - 1
            box = [ln["b"] for ln in lines[start[1]: max(start[1], last_line) + 1]]
            bbox = {"page": page_start, "b": [round(min(b[0] for b in box), 4), round(min(b[1] for b in box), 4),
                                             round(max(b[2] for b in box), 4), round(max(b[3] for b in box), 4)]}

        # Every word must be on the pages. A few misses are allowed for OCR noise and LaTeX spelling.
        mine = [w for w in words(" ".join([text, *(p["text"] for p in parts)])) if len(w) >= 3 and not w.isdigit()]
        coverage = (sum(w in source_words for w in mine) / len(mine)) if mine else 1.0
        if coverage < 0.85:
            flags.add("not_in_source")
        assets = []
        for fid in q.get("figures") or []:
            hit = figures.get(fid) if isinstance(fid, str) else None
            if hit and hit[1].get("path"):
                assets.append({"kind": hit[1].get("kind", "figure"), "page": hit[0], "bbox": hit[1]["b"], "path": hit[1]["path"],
                               "caption": _caption(by_page[hit[0]], hit[1]["b"])})
        if not assets and _REF.search(" ".join([text, *(p["text"] for p in parts)])):
            flags.add("missing_figure")
        if _int(q.get("marks")) is None and not any(p["marks"] is not None for p in parts):
            flags.add("marks_missing")
        if not _clip(q.get("number"), 12):
            flags.add("missing_number")
        if any(page_source.get(p) == "vision" for p in range(page_start, page_end + 1)):
            flags.add("vision")
        if any(page_conf.get(p, 100) < 70 for p in range(page_start, page_end + 1)):
            flags.add("low_ocr")

        read = min(page_conf.get(p, 100.0) for p in range(page_start, page_end + 1))
        confidence = read * (0.5 + 0.5 * coverage)
        if q.get("uncertain") is True:
            confidence -= 15
        confidence -= 10 * len(flags & SERIOUS)
        out.append({
            "number": _clip(q.get("number"), 12), "section": _clip(q.get("section"), 40), "text": text, "marks": _int(q.get("marks")),
            "pageStart": page_start, "pageEnd": page_end, "bbox": bbox, "hasMath": q.get("hasMath") is True or "$" in text,
            "confidence": max(0, min(100, round(confidence))), "flags": sorted(flags), "parts": parts, "assets": assets,
        })

    # Numbering that jumps (3, 4, 6) within a section: the question after the gap is flagged.
    last: dict[str | None, int] = {}
    for q in out:
        n = _number_value(q["number"])
        if n is None:
            continue
        prev = last.get(q["section"])
        if prev is not None and n > prev + 1:
            q["flags"] = sorted({*q["flags"], "numbering_gap"})
        last[q["section"]] = n
    return meta, out[:400]


def _caption(page: PageText, box: list[float]) -> str | None:
    """A figure's own caption when one is printed right under or above it ("Figure 2", "Table 1: ...")."""
    for ln in page.lines:
        close = abs(ln["b"][1] - box[3]) < 0.04 or abs(ln["b"][3] - box[1]) < 0.04
        if close and re.match(r"^\s*(fig(ure)?\.?|table|tableau|diagram)\s*\d*", ln["t"], re.IGNORECASE):
            return ln["t"].strip()[:200]
    return None
