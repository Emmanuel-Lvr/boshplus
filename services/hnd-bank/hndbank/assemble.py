"""Stitching page readings into papers and question trees.

Deterministic: given the same page readings it produces the same exams, questions and ids. A compilation PDF holds
many papers; a new paper starts at a page with a paper header, or at a printed "Page 1 of N" without one (warned).
Questions that run over a page break are joined; a subquestion goes under its parent by its numbering path.
Nothing is dropped: an item that does not fit (no numbering, no parent, same number twice) is kept and flagged.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from statistics import mean
from typing import Any

from . import ids

LOW_CONFIDENCE = 0.8
SECTION_WORD = re.compile(r"^\s*(section|setion|sectiona|part|partie|sect)\b", re.I)
MATH_RE = re.compile(r"\$\$(.+?)\$\$|\$(.+?)\$", re.S)


@dataclass
class PageReading:
    number: int
    page: dict[str, Any]  # normalized (reader.normalize_page)
    width_pt: float
    height_pt: float


@dataclass
class _Exam:
    pages: list[int] = field(default_factory=list)
    header: dict[str, Any] | None = None
    instructions: list[str] = field(default_factory=list)
    sections: list[dict[str, Any]] = field(default_factory=list)
    items: list[tuple[int, dict[str, Any], PageReading]] = field(default_factory=list)
    printed_total: int | None = None
    languages: set[str] = field(default_factory=set)
    visible_numbers: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def parse_duration_minutes(text: str | None) -> int | None:
    if not text:
        return None
    t = text.lower().replace(",", ".")
    h = re.search(r"(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|heure|heures)\b", t) or re.search(r"(\d+(?:\.\d+)?)\s*(?:h|hours?|heures?)", t)
    m = re.search(r"(\d+)\s*(?:min|mins|minutes?|mn)\b", t)
    hm = re.search(r"(\d+)\s*h\s*(\d{2})\b", t)
    if hm:
        return int(hm.group(1)) * 60 + int(hm.group(2))
    total = 0.0
    if h:
        total += float(h.group(1)) * 60
    if m:
        total += int(m.group(1))
    return int(total) if total > 0 else None


def section_key(label: str | None) -> str | None:
    """"SECTIONA:", "Section A" and "SECTION A" are the same section."""
    if not label:
        return None
    return re.sub(r"[^a-z0-9]", "", label.lower()) or None


def formulas_in(*texts: str) -> list[str]:
    out = []
    for t in texts:
        for m in MATH_RE.finditer(t or ""):
            out.append((m.group(1) or m.group(2)).strip())
    return out


def _split_exams(readings: list[PageReading]) -> tuple[list[_Exam], list[dict[str, Any]]]:
    exams: list[_Exam] = []
    skipped: list[dict[str, Any]] = []
    cur: _Exam | None = None
    for r in readings:
        p = r.page
        starts = p["page_kind"] == "paper_start" or p["header"] is not None
        printed = p.get("printed_page") or {}
        if not starts and cur is not None and printed.get("current") == 1 and cur.items:
            starts = True
            cur.warnings.append(f"page {r.number}: printed 'Page 1' without a readable header, started a new paper")
        if p["page_kind"] in ("blank", "cover_or_other") and not p["items"] and not starts:
            skipped.append({"page": r.number, "reason": p["page_kind"], "notes": p.get("notes")})
            continue
        if starts or cur is None:
            cur = _Exam()
            exams.append(cur)
            if not starts:
                cur.warnings.append(f"page {r.number}: questions before any paper header; metadata unknown")
        cur.pages.append(r.number)
        if p["header"] and cur.header is None:
            cur.header = p["header"]
        elif p["header"] and cur.header:
            # A second header on the same paper's pages fills only what the first one missed.
            for k, v in p["header"].items():
                if cur.header.get(k) in (None, []) and v not in (None, []):
                    cur.header[k] = v
        for ins in p["general_instructions"]:
            if ins not in cur.instructions:
                cur.instructions.append(ins)
        for s in p["sections"]:
            if all(section_key(s["label"]) != section_key(x["label"]) for x in cur.sections):
                cur.sections.append(s)
        if printed.get("total"):
            cur.printed_total = cur.printed_total or printed["total"]
        if p.get("language"):
            cur.languages.add(p["language"])
        cur.visible_numbers.extend(p["visible_question_numbers"])
        for idx, it in enumerate(p["items"]):
            cur.items.append((idx, it, r))
    return exams, skipped


def _new_node(exam_id: str, path: list[str], it: dict[str, Any], r: PageReading) -> dict[str, Any]:
    return {
        "id": None,  # assigned once the whole paper is known (see assign_ids)
        "path": list(path),
        "label": it["label"] if it else path[-1],
        "text": it["text"] if it else "",
        "marks": it["marks"] if it else None,
        "marks_text": it["marks_text"] if it else None,
        "question_type": it["question_type"] if it else "other",
        "options": list(it["options"]) if it else [],
        "subquestions": [],
        "diagrams": [],
        "tables": [],
        "formulas": [],
        "source_page": r.number,
        "source_pages": [r.number],
        "extraction_confidence": it["confidence"] if it else None,
        "unreadable": [{"description": u, "source_page": r.number} for u in (it["unreadable"] if it else [])],
        "_flags": set(),
        "_section": it["section"] if it else None,
        "_figures": [(f, r) for f in (it["figures"] if it else [])],
        "_tables": list(it["tables"]) if it else [],
        "_confs": [it["confidence"]] if it and it["confidence"] is not None else [],
    }


def _merge_into(node: dict[str, Any], it: dict[str, Any], r: PageReading) -> None:
    if it["text"]:
        node["text"] = (node["text"] + "\n" + it["text"]).strip() if node["text"] else it["text"]
    node["options"].extend(it["options"])
    node["_tables"].extend(it["tables"])
    node["_figures"].extend((f, r) for f in it["figures"])
    node["unreadable"].extend({"description": u, "source_page": r.number} for u in it["unreadable"])
    if node["marks"] is None and it["marks"] is not None:
        node["marks"], node["marks_text"] = it["marks"], it["marks_text"]
    if it["confidence"] is not None:
        node["_confs"].append(it["confidence"])
    if r.number not in node["source_pages"]:
        node["source_pages"].append(r.number)
    if node["question_type"] == "other" and it["question_type"] != "other":
        node["question_type"] = it["question_type"]


def assemble(readings: list[PageReading], document_id: str, filename: str) -> dict[str, Any]:
    """Returns {"exams": [...], "questions": [...], "assets": [asset specs to crop], "skipped_pages": [...], "warnings": [...]}"""
    split, skipped = _split_exams(readings)
    exams_out: list[dict[str, Any]] = []
    questions_out: list[dict[str, Any]] = []
    assets_out: list[dict[str, Any]] = []
    warnings: list[str] = []

    for index, ex in enumerate(split, start=1):
        h = ex.header or {}
        eid = ids.exam_id(document_id, index, h.get("year"), h.get("subject") or h.get("specialty"))
        # Keyed by (section, path): many HND papers restart at question 1 in every section.
        nodes: dict[tuple[str | None, tuple[str, ...]], dict[str, Any]] = {}
        roots: list[dict[str, Any]] = []
        last: dict[str, Any] | None = None
        current_section: str | None = ex.sections[0]["label"] if ex.sections else None

        known_sections = {section_key(s["label"]) for s in ex.sections}
        for _, it, r in ex.items:
            path = tuple(it["path"])
            if len(path) > 1 and (SECTION_WORD.match(path[0]) or section_key(path[0]) in known_sections):
                # The reader put the section heading into the numbering ("SECTION A" > "1"): it is the section, not a question.
                it = {**it, "section": it["section"] or path[0]}
                path = path[1:]
            if it["section"]:
                current_section = it["section"]
            sk = section_key(current_section)
            node = nodes.get((sk, path))
            if node is not None and "parent_inferred" in node["_flags"] and not node["text"]:
                # The parent was inferred from its parts; its own stem turned up afterwards (layout read out of order).
                _merge_into(node, it, r)
                node["label"] = it["label"]
                node["_flags"].discard("parent_inferred")
                node["_flags"].add("order_uncertain")
                last = node
                continue
            if node is not None and (it["continues_previous_page"] or node is last):
                _merge_into(node, it, r)
                last = node
                continue
            if it["continues_previous_page"] and node is None:
                if last is not None and r.number != last["source_page"] and not it["path"][0] == "?":
                    # The model said "continues" but used a path we have not seen: attach to the last item instead.
                    _merge_into(last, it, r)
                    last["_flags"].add("continuation_path_mismatch")
                    continue
            if node is not None:
                # Same numbering again in the same section: keep both, flag it; never overwrite or drop.
                n = 2
                while (sk, tuple(list(path[:-1]) + [f"{path[-1]}~{n}"])) in nodes:
                    n += 1
                path = tuple(list(path[:-1]) + [f"{path[-1]}~{n}"])
            new = _new_node(eid, list(path), it, r)
            if node is not None:
                new["_flags"].add("duplicate_numbering")
            if path[0] == "?":
                new["_flags"].add("missing_numbering")
            new["_section"] = current_section
            nodes[(sk, path)] = new
            # Attach to the nearest existing ancestor; create placeholder parents that were never printed as items.
            parent: dict[str, Any] | None = None
            for depth in range(1, len(path)):
                anc = path[:depth]
                if (sk, anc) not in nodes:
                    ph = _new_node(eid, list(anc), {}, r)
                    ph["_flags"].add("parent_inferred")
                    ph["_section"] = current_section
                    nodes[(sk, anc)] = ph
                    (parent["subquestions"] if parent else roots).append(ph)
                parent = nodes[(sk, anc)]
            (parent["subquestions"] if parent else roots).append(new)
            last = new

        # Ids: the section goes into the id only when a question number is used in more than one section.
        sections_of: dict[str, set[str | None]] = {}
        for root in roots:
            sections_of.setdefault(root["path"][0], set()).add(section_key(root["_section"]))

        used: set[str] = set()

        def assign_ids(node: dict[str, Any], section: str | None) -> None:
            qid = ids.question_id(eid, node["path"], section)
            if qid in used:
                # Two printed labels that read the same once simplified: keep both, make the id unique, flag it.
                n = 2
                while f"{qid}-dup{n}" in used:
                    n += 1
                qid = f"{qid}-dup{n}"
                node["_flags"].add("duplicate_numbering")
            used.add(qid)
            node["id"] = qid
            for sq in node["subquestions"]:
                assign_ids(sq, section)

        for root in roots:
            restarted = len(sections_of[root["path"][0]]) > 1
            assign_ids(root, section_key(root["_section"]) if restarted else None)

        sections = []
        sec_ids: dict[str, str] = {}
        for pos, s in enumerate(ex.sections, start=1):
            sid = ids.section_id(eid, s["label"])
            sec_ids[section_key(s["label"])] = sid
            sections.append({"id": sid, "label": s["label"], "title": s["title"], "instructions": s["instructions"], "marks": s["marks"], "position": pos})

        exam_assets: list[dict[str, Any]] = []

        def finish(node: dict[str, Any], top: bool) -> None:
            for f, r in node.pop("_figures"):
                if f["box"] is None:
                    node["_flags"].add("figure_missing_box")
                    node["unreadable"].append({"description": "A figure is on this page but its position could not be read; crop it by hand.", "source_page": r.number})
                    continue
                x0, y0, x1, y1 = f["box"]
                pad = 6
                bbox = (max(0, x0 * r.width_pt / 1000 - pad), max(0, y0 * r.height_pt / 1000 - pad),
                        min(r.width_pt, x1 * r.width_pt / 1000 + pad), min(r.height_pt, y1 * r.height_pt / 1000 + pad))
                aid = ids.asset_id(eid, r.number, bbox)
                exam_assets.append({"id": aid, "exam_id": eid, "kind": f["kind"], "caption": f["caption"], "source_page": r.number,
                                    "bbox": [round(v, 1) for v in bbox], "path": f"assets/{eid}/{aid}.png"})
                node["diagrams"].append({"asset_id": aid, "kind": f["kind"], "caption": f["caption"], "source_page": r.number})
            node["tables"] = [{"id": ids.table_id(node["id"], i), "caption": t["caption"], "header_rows": 1, "rows": t["rows"]} for i, t in enumerate(node.pop("_tables"), start=1)]
            node["formulas"] = formulas_in(node["text"], *(o["text"] for o in node["options"]))
            confs = node.pop("_confs")
            node["extraction_confidence"] = round(min(confs), 3) if confs else None
            for sq in node["subquestions"]:
                finish(sq, False)
            if node["subquestions"] and node["question_type"] in ("other", "short_answer"):
                node["question_type"] = "structured"
            flags = node["_flags"]
            if node["extraction_confidence"] is not None and node["extraction_confidence"] < LOW_CONFIDENCE:
                flags.add("low_confidence")
            if node["extraction_confidence"] is None and not flags & {"parent_inferred"}:
                flags.add("confidence_unknown")
            if node["unreadable"]:
                flags.add("unreadable")
            if not node["text"].strip() and not node["subquestions"] and not node["options"] and not node["diagrams"] and not node["tables"]:
                flags.add("missing_text")
            node["_section"] = node.get("_section")
            if not top:
                node.pop("_section")

        def collect_flags(node: dict[str, Any]) -> set[str]:
            out = set(node.pop("_flags"))
            for sq in node["subquestions"]:
                out |= collect_flags(sq)
            return out

        for pos, root in enumerate(roots, start=1):
            finish(root, True)
            flags = collect_flags(root)
            sec_label = root.pop("_section")
            sid = sec_ids.get(section_key(sec_label)) if sec_label else None
            if sec_label and sid is None:
                # An item named a section the page reader did not list as a heading: add it so nothing is lost.
                sid = ids.section_id(eid, sec_label)
                sec_ids[section_key(sec_label)] = sid
                sections.append({"id": sid, "label": sec_label, "title": None, "instructions": [], "marks": None, "position": len(sections) + 1})
            root_path = root.pop("path")
            q = {
                "id": root["id"], "exam_id": eid, "position": pos, "section_id": sid, "question_number": root["label"] if root["label"] else "?",
                **{k: root[k] for k in ("label", "text", "marks", "marks_text", "question_type", "options", "subquestions", "diagrams", "tables",
                                       "formulas", "source_page", "source_pages", "extraction_confidence", "unreadable")},
                "path": root_path[:1],
                "source_filename": filename,
                "review_status": "needs_review",
                "review_flags": sorted(flags),
                "review_notes": None,
            }
            q["question_number"] = re.sub(r"[\s.)]+$", "", q["question_number"]).lstrip("(") or q["question_number"]
            questions_out.append(q)

        confs = [q["extraction_confidence"] for q in questions_out if q["exam_id"] == eid and q["extraction_confidence"] is not None]
        first_texts = [q["text"] for q in questions_out if q["exam_id"] == eid][:2]
        exam = {
            "id": eid,
            "document_id": document_id,
            "schema_version": ids.SCHEMA_VERSION,
            "authority": h.get("authority"),
            "qualification": "HND",
            "exam_title": h.get("exam_title"),
            "exam_year": h.get("year"),
            "exam_session": h.get("session"),
            "specialty": h.get("specialty"),
            "specialty_codes": h.get("specialty_codes") or [],
            "subject": h.get("subject"),
            "subject_code": h.get("subject_code"),
            "paper_number": h.get("paper_number"),
            "paper_type": h.get("paper_type"),
            "duration": h.get("duration"),
            "duration_minutes": parse_duration_minutes(h.get("duration")),
            "total_marks": h.get("total_marks"),
            "credit": h.get("credit"),
            "language": (next(iter(ex.languages)) if len(ex.languages) == 1 else ("mixed" if ex.languages else None)),
            "general_instructions": ex.instructions,
            "sections": sections,
            "source_filename": filename,
            "source_pages": ex.pages,
            "printed_page_count": ex.printed_total,
            "question_count": sum(1 for q in questions_out if q["exam_id"] == eid),
            "extraction_confidence": round(mean(confs), 3) if confs else None,
            "review_status": "needs_review",
            "review_notes": None,
            "fingerprint": ids.fingerprint(h.get("year"), h.get("subject"), h.get("specialty"), h.get("paper_number"), first_texts),
            "approved_by": None,
            "approved_at": None,
            "_visible_numbers": ex.visible_numbers,
            "_warnings": ex.warnings,
        }
        exams_out.append(exam)
        assets_out.extend(exam_assets)
        warnings.extend(f"{eid}: {w}" for w in ex.warnings)

    return {"exams": exams_out, "questions": questions_out, "assets": assets_out, "skipped_pages": skipped, "warnings": warnings}
