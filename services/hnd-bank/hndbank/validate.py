"""Quality checks on extracted papers, and the JSON Schema validator.

Every issue has a level: "error" blocks approval until fixed (or explicitly overridden by the reviewer), "warning" is
shown to the reviewer. Repeated questions across years are NEVER removed: identical papers only produce a warning.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterator

import jsonschema

from .assemble import LOW_CONFIDENCE

SCHEMA_PATH = Path(__file__).parent / "schema" / "hnd-bank.v1.schema.json"
ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii", "xiii", "xiv", "xv"]


@lru_cache(maxsize=1)
def schema() -> dict[str, Any]:
    return json.loads(SCHEMA_PATH.read_text())


def schema_errors(bundle: Any) -> list[str]:
    """JSON Schema errors as readable strings (empty when valid)."""
    validator = jsonschema.Draft202012Validator(schema(), format_checker=jsonschema.FormatChecker())
    out = []
    for e in sorted(validator.iter_errors(bundle), key=lambda e: list(e.absolute_path)):
        where = "/".join(str(p) for p in e.absolute_path) or "(root)"
        out.append(f"{where}: {e.message[:300]}")
    return out


def load_bundle(path: str | Path) -> dict[str, Any]:
    """Reads a bundle file; raises ValueError with a clear message for invalid JSON or schema errors."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ValueError(f"{path}: invalid JSON ({e.msg}, line {e.lineno} column {e.colno})") from e
    errs = schema_errors(data)
    if errs:
        raise ValueError(f"{path}: does not match the hnd-bank schema:\n  " + "\n  ".join(errs[:20]))
    return data


def issue(level: str, code: str, message: str, exam_id: str | None = None, question_id: str | None = None) -> dict[str, Any]:
    return {"level": level, "code": code, "message": message, "exam_id": exam_id, "question_id": question_id}


def walk(q: dict[str, Any]) -> Iterator[dict[str, Any]]:
    yield q
    for sq in q.get("subquestions", []):
        yield from walk(sq)


def _seq_kind(labels: list[str]) -> str | None:
    lows = [l.lower() for l in labels]
    if all(re.fullmatch(r"\d+", l) for l in lows):
        return "number"
    if all(l in ROMAN for l in lows) and (lows[0] == "i"):
        return "roman"
    if all(re.fullmatch(r"[a-z]", l) for l in lows):
        return "letter"
    return None


def _expected(kind: str, n: int, start: str) -> list[str]:
    if kind == "number":
        s = int(start)
        return [str(s + k) for k in range(n)]
    if kind == "roman":
        return ROMAN[:n]
    base = ord(start.lower())
    return [chr(base + k) for k in range(n)]


def numbering_issues(labels: list[str], where: str, exam_id: str, qid: str | None) -> list[dict[str, Any]]:
    clean = [re.sub(r"[^A-Za-z0-9]", "", l) for l in labels]
    if len(clean) < 2 or not all(clean):
        return []
    kind = _seq_kind(clean)
    if not kind:
        return []
    exp = _expected(kind, len(clean), clean[0] if kind != "roman" else "i")
    if [c.lower() for c in clean] != exp:
        return [issue("warning", "numbering_gap", f"{where}: numbering {', '.join(clean)} is not a clean sequence (expected {', '.join(exp)}). Check for a missed or misread question.", exam_id, qid)]
    return []


def check_bundle(bundle: dict[str, Any], assets_dir: str | Path | None = None, known_fingerprints: dict[str, str] | None = None,
                 extras: dict[str, dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """`extras[exam_id]` carries reader-side evidence kept out of the bundle: visible_numbers, ocr_numbers."""
    extras = extras or {}
    issues: list[dict[str, Any]] = []
    for e in schema_errors(bundle):
        issues.append(issue("error", "schema", e))

    # ---- ids are unique everywhere (questions, subquestions, sections, tables, assets, exams)
    seen: dict[str, str] = {}

    def claim(i: str, what: str) -> None:
        if i in seen:
            issues.append(issue("error", "duplicate_id", f"id {i} is used by both a {seen[i]} and a {what}"))
        else:
            seen[i] = what

    for ex in bundle["exams"]:
        claim(ex["id"], "exam")
        for s in ex["sections"]:
            claim(s["id"], "section")
    for q in bundle["questions"]:
        for node in walk(q):
            claim(node["id"], "question")
            for t in node.get("tables", []):
                claim(t["id"], "table")
    asset_ids = set()
    for a in bundle["assets"]:
        claim(a["id"], "asset")
        asset_ids.add(a["id"])
        if assets_dir is not None and not (Path(assets_dir) / a["path"]).is_file():
            issues.append(issue("error", "asset_file_missing", f"asset {a['id']} has no file at {a['path']}", a["exam_id"]))

    exams = {e["id"]: e for e in bundle["exams"]}
    by_exam: dict[str, list[dict[str, Any]]] = {}
    for q in bundle["questions"]:
        if q["exam_id"] not in exams:
            issues.append(issue("error", "orphan_question", f"question {q['id']} points to unknown exam {q['exam_id']}", None, q["id"]))
            continue
        by_exam.setdefault(q["exam_id"], []).append(q)

    fingerprints: dict[str, str] = dict(known_fingerprints or {})
    for eid, ex in exams.items():
        qs = sorted(by_exam.get(eid, []), key=lambda q: q["position"])
        # ---- metadata
        for field, label in (("exam_year", "year"), ("subject", "subject/paper name"), ("specialty", "specialty")):
            if ex.get(field) in (None, ""):
                issues.append(issue("warning" if field == "specialty" and ex.get("specialty_codes") else "error", "metadata_missing", f"the paper's {label} is unknown", eid))
        m = re.search(r"(20\d\d|19\d\d)", ex["source_filename"])
        if m and ex.get("exam_year") and int(m.group(1)) != ex["exam_year"]:
            issues.append(issue("warning", "metadata_year_mismatch", f"file name says {m.group(1)} but the paper header says {ex['exam_year']}", eid))
        if not qs:
            issues.append(issue("error", "no_questions", "no questions were extracted for this paper", eid))
            continue
        if ex["question_count"] != len(qs):
            issues.append(issue("error", "question_count_field", f"question_count says {ex['question_count']} but {len(qs)} questions are present", eid))
        if [q["position"] for q in qs] != list(range(1, len(qs) + 1)):
            issues.append(issue("error", "position_order", "question positions are not 1..N in order", eid))

        # ---- numbering: per section if numbering restarts in a section, else across the paper
        groups: dict[str | None, list[dict[str, Any]]] = {}
        for q in qs:
            groups.setdefault(q["section_id"], []).append(q)
        restart = len(groups) > 1 and all(re.sub(r"\D", "", g[0]["question_number"]) == "1" for g in groups.values())
        if restart:
            for sid, g in groups.items():
                issues += numbering_issues([q["question_number"] for q in g], f"section {sid or '(none)'}", eid, None)
        else:
            issues += numbering_issues([q["question_number"] for q in qs], "paper", eid, None)

        # ---- count cross-check: numbers the reader saw printed vs questions extracted
        visible = {re.sub(r"\D", "", n) for n in extras.get(eid, {}).get("visible_numbers", []) if re.sub(r"\D", "", n)}
        extracted = {re.sub(r"\D", "", q["question_number"]) for q in qs if re.sub(r"\D", "", q["question_number"])}
        if visible and visible != extracted:
            missing = sorted(visible - extracted, key=int)
            extra = sorted(extracted - visible, key=int)
            if missing:
                issues.append(issue("error", "question_count_mismatch", f"question number(s) {', '.join(missing)} are printed on the pages but were not extracted", eid))
            if extra:
                issues.append(issue("warning", "question_count_mismatch", f"question number(s) {', '.join(extra)} were extracted but not counted on the pages", eid))
        ocr_seen = set(str(n) for n in extras.get(eid, {}).get("ocr_numbers", []))
        if ocr_seen and not ocr_seen <= extracted | visible:
            issues.append(issue("warning", "ocr_count_mismatch", f"local OCR also saw question number(s) {', '.join(sorted(ocr_seen - extracted - visible, key=int))}", eid))
        if ex.get("printed_page_count") and ex["printed_page_count"] != len(ex["source_pages"]):
            issues.append(issue("warning", "page_count_mismatch", f"the paper says it has {ex['printed_page_count']} pages but {len(ex['source_pages'])} were found in the PDF", eid))

        # ---- marks
        tops = [q["marks"] for q in qs]
        if ex.get("total_marks") is not None and tops and all(t is not None for t in tops):
            if abs(sum(tops) - ex["total_marks"]) > 0.01:
                issues.append(issue("warning", "marks_total", f"questions add up to {sum(tops):g} marks but the paper says {ex['total_marks']:g}", eid))
        for s in ex["sections"]:
            sq = [q["marks"] for q in qs if q["section_id"] == s["id"]]
            if s["marks"] is not None and sq and all(m is not None for m in sq) and abs(sum(sq) - s["marks"]) > 0.01:
                issues.append(issue("warning", "marks_section", f"{s['label']}: questions add up to {sum(sq):g} marks but the heading says {s['marks']:g}", eid))
        if ex.get("total_marks") is not None and ex["sections"] and all(s["marks"] is not None for s in ex["sections"]):
            st = sum(s["marks"] for s in ex["sections"])
            if abs(st - ex["total_marks"]) > 0.01:
                issues.append(issue("warning", "marks_total", f"sections add up to {st:g} marks but the paper says {ex['total_marks']:g}", eid))

        # ---- each question and part
        for q in qs:
            if not q["source_filename"] or q["source_page"] not in ex["source_pages"]:
                issues.append(issue("error", "source_reference", f"question {q['question_number']} has no valid source page", eid, q["id"]))
            for node in walk(q):
                where = f"question {q['question_number']}" + (f" part {'.'.join(node['path'][1:])}" if node is not q else "")
                if not node["text"].strip() and not node["subquestions"] and not node["options"] and not node["diagrams"] and not node["tables"]:
                    issues.append(issue("error", "missing_text", f"{where} has no text", eid, q["id"]))
                if node["question_type"] == "mcq" and len(node["options"]) < 2:
                    issues.append(issue("warning", "mcq_options", f"{where} is multiple choice but has {len(node['options'])} option(s)", eid, q["id"]))
                if node["options"]:
                    issues += numbering_issues([o["label"] for o in node["options"]], f"{where} options", eid, q["id"])
                if node["subquestions"]:
                    issues += numbering_issues([s["label"] for s in node["subquestions"]], f"{where} parts", eid, q["id"])
                    sub = [s["marks"] for s in node["subquestions"]]
                    if node["marks"] is not None and all(m is not None for m in sub) and abs(sum(sub) - node["marks"]) > 0.01:
                        issues.append(issue("warning", "marks_parts", f"{where}: parts add up to {sum(sub):g} marks but it says {node['marks']:g}", eid, q["id"]))
                c = node["extraction_confidence"]
                if c is not None and c < LOW_CONFIDENCE:
                    issues.append(issue("warning", "low_confidence", f"{where}: reader confidence {c:.2f}", eid, q["id"]))
                for u in node["unreadable"]:
                    issues.append(issue("warning", "unreadable", f"{where} (page {u['source_page']}): {u['description']}", eid, q["id"]))
                for d in node["diagrams"]:
                    if d["asset_id"] not in asset_ids:
                        issues.append(issue("error", "asset_missing", f"{where} refers to figure {d['asset_id']} which is not in the bundle", eid, q["id"]))
                if node["text"].count("$") % 2:
                    issues.append(issue("warning", "math_delimiters", f"{where}: unbalanced $ in the maths", eid, q["id"]))
            for flag in q["review_flags"]:
                if flag in ("duplicate_numbering", "missing_numbering", "continuation_path_mismatch", "parent_inferred", "order_uncertain", "figure_missing_box"):
                    issues.append(issue("warning", flag, f"question {q['question_number']}: {flag.replace('_', ' ')}", eid, q["id"]))

        # ---- same paper twice (overlapping compilations): warn, never delete
        other = fingerprints.get(ex["fingerprint"])
        if other and other != eid:
            issues.append(issue("warning", "possible_duplicate_paper", f"looks like the same paper as {other} (same year, subject and opening text). Approve only one of them.", eid))
        fingerprints.setdefault(ex["fingerprint"], eid)
    return issues


def blocking(issues: list[dict[str, Any]], exam_id: str) -> list[dict[str, Any]]:
    return [i for i in issues if i["level"] == "error" and (i["exam_id"] == exam_id or i["exam_id"] is None)]
