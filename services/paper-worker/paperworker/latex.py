"""LaTeX reconstruction: a typeset copy of a paper from a STRUCTURED, VERIFIED source, never from guesses.

When it is used: only when someone has checked the structured copy (questions, numbers, marks, formulas) line by line
against the original (`verifiedLineByLine: true`). OCR or AI reading alone is never enough, and the worker uses the
enhanced original in every other case. Compiling is not proof either: the typeset copy is checked again below.

Input (the HND bank's shape, services/hnd-bank): {"verifiedLineByLine", "exam": {authority, subject, exam_year,
exam_session, paper_number, duration, total_marks, general_instructions, sections}, "questions": [{label, text,
marks_text, options: [{label, text}], subquestions: [...same...], section_id}]}. Text may contain $...$ mathematics, which
is kept as LaTeX; everything else is escaped so the paper's words come out exactly as written.

Everything is kept for later: the .tex source, the faded logo, the compile log, and a report (see `reconstruct`).
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
from string import Template

import pymupdf

from . import brand

LATEX_DIR = Path(__file__).resolve().parent.parent / "latex"
TEMPLATES = {"GCE_OL": "gce_ol.tex", "GCE_AL": "gce_al.tex", "HND": "hnd.tex", "BTS": "bts.tex"}
SPECIAL = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#", "_": r"\_", "{": r"\{", "}": r"\}",
           "~": r"\textasciitilde{}", "^": r"\textasciicircum{}"}


class NotReconstructable(Exception):
    """This paper must not be typeset (no verified source, or the result could not be checked)."""


def escape(text: str) -> str:
    """Plain text for LaTeX, keeping $...$ mathematics as written."""
    out = []
    for i, part in enumerate(re.split(r"(?<!\\)(\$[^$]+\$)", text or "")):
        if i % 2 == 1:
            out.append(part)
        else:
            out.append("".join(SPECIAL.get(c, c) for c in part).replace("\n", r"\\ "))
    return "".join(out)


def _part(p: dict, depth: int) -> str:
    lines = []
    cmd = "question" if depth == 0 else "subpart"
    lines.append(f"\\{cmd}{{{escape(p.get('label') or '')}}}{{{escape(p.get('marks_text') or (str(p['marks']) + ' marks' if p.get('marks') is not None else ''))}}}{{{escape(p.get('text') or '')}}}")
    for o in p.get("options") or []:
        lines.append(f"\\option{{{escape(o.get('label') or '')}}}{{{escape(o.get('text') or '')}}}")
    for sp in p.get("subquestions") or []:
        lines.append(_part(sp, depth + 1))
    return "\n".join(lines)


def build_tex(paper: dict, level: str, watermark_file: str) -> str:
    exam = paper["exam"]
    sections = {s.get("id"): s for s in exam.get("sections") or []}
    body, current = [], object()
    for q in paper["questions"]:
        sid = q.get("section_id")
        if sid != current and sid in sections:
            s = sections[sid]
            body.append(f"\\examsection{{{escape((s.get('label') or '') + (': ' + s['title'] if s.get('title') else ''))}}}{{{escape(str(s['marks']) + ' marks' if s.get('marks') else '')}}}")
            current = sid
        body.append(_part(q, 0))
    instructions = exam.get("general_instructions") or []
    inst = ("\\begin{instructions}\n" + "\n".join(f"\\item {escape(t)}" for t in instructions) + "\n\\end{instructions}") if instructions else ""
    when = " ".join(str(x) for x in (exam.get("exam_session") or exam.get("exam_year") or "",) if x)
    tpl = Template((LATEX_DIR / "templates" / TEMPLATES[level]).read_text())
    return tpl.substitute(
        watermark=watermark_file, authority=escape(exam.get("authority") or ""), subject=escape(exam.get("subject") or ""),
        when=escape(when), paper_id=escape(f"Paper {exam['paper_number']}" if exam.get("paper_number") else ""),
        duration=escape(exam.get("duration") or ""), total_marks=escape(str(exam["total_marks"]) if exam.get("total_marks") else ""),
        instructions=inst, body="\n".join(body),
        source_note=escape("Typeset by BoshPlus from the original examination paper, which remains the authoritative version. "
                           "BoshPlus does not claim authorship of the paper."),
    )


def _plain(text: str) -> list[str]:
    text = re.sub(r"\$[^$]+\$", " ", text or "")
    return re.findall(r"[A-Za-zÀ-ÿ0-9]+", text.lower())


def reconstruct(paper: dict, level: str, workdir: Path) -> dict:
    """Typesets a verified paper. Returns {"pdf": bytes, "tex": path, "log": path, "report": {...}}; raises
    NotReconstructable when it must not be used."""
    if not paper.get("verifiedLineByLine"):
        raise NotReconstructable("the structured copy was not verified line by line against the original")
    if level not in TEMPLATES:
        raise NotReconstructable(f"no template for {level}")
    if not shutil.which("xelatex"):
        raise NotReconstructable("XeLaTeX is not installed")
    workdir.mkdir(parents=True, exist_ok=True)
    mark = workdir / "boshplus-watermark.png"
    mark.write_bytes(brand.watermark_png(pymupdf.Rect(0, 0, 400, 400), dpi=150))
    tex = workdir / "paper.tex"
    tex.write_text(build_tex(paper, level, mark.name))
    env_texinputs = f"{LATEX_DIR}//:"
    log = ""
    for _ in range(2):  # twice, so "Page X of Y" knows Y
        run = subprocess.run(["xelatex", "-interaction=nonstopmode", "-halt-on-error", tex.name], cwd=workdir, capture_output=True,
                             text=True, timeout=180, env={**__import__("os").environ, "TEXINPUTS": env_texinputs})
        log = run.stdout[-20000:]
        if run.returncode != 0:
            (workdir / "compile.log").write_text(log)
            raise NotReconstructable(f"LaTeX did not compile (see {workdir / 'compile.log'})")
    (workdir / "compile.log").write_text(log)
    pdf = (workdir / "paper.pdf").read_bytes()

    # Check the typeset copy against the verified source: every word and number of every question must be in it.
    doc = pymupdf.open(stream=pdf, filetype="pdf")
    got = set(_plain(" ".join(p.get_text() for p in doc)))
    problems = []
    for i, p in enumerate(doc):
        t = p.get_text()
        if brand.FOOTER_TEXT not in t or f"Page {i + 1} of {doc.page_count}" not in t:
            problems.append(f"page {i + 1}: footer missing or numbered wrongly")
    def walk(q):
        yield q.get("text") or ""
        for o in q.get("options") or []:
            yield o.get("text") or ""
        for s in q.get("subquestions") or []:
            yield from walk(s)
    for q in paper["questions"]:
        words = [w for t in walk(q) for w in _plain(t)]
        missing = [w for w in words if w not in got]
        if missing:
            problems.append(f"question {q.get('label')}: {len(missing)} word(s) missing, e.g. {missing[:3]}")
        nums_src = re.findall(r"\d+(?:[.,]\d+)?", " ".join(walk(q)))
        if any(n not in " ".join(p.get_text() for p in doc) for n in nums_src):
            problems.append(f"question {q.get('label')}: a number is missing")
    report = {"pages": doc.page_count, "problems": problems, "sourceSha256": hashlib.sha256(json.dumps(paper, sort_keys=True).encode()).hexdigest()}
    (workdir / "report.json").write_text(json.dumps(report, indent=2))
    if problems:
        raise NotReconstructable("; ".join(problems[:3]))
    return {"pdf": pdf, "tex": tex, "log": workdir / "compile.log", "report": report}
