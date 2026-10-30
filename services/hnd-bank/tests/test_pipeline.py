"""End to end on a SYNTHETIC PDF with a fake page reader: split into papers, join across pages, QA, retry, review."""

import json

import pytest

from hndbank.validate import schema_errors, walk

from conftest import SYNTH_PAGES, FakeReader


def ingest(workspace, pdf, reader):
    doc = workspace.register(pdf)["document"]
    workspace.process(doc["id"], reader)
    return doc["id"]


def test_extracts_two_papers_with_structure(workspace, synthetic_pdf):
    doc_id = ingest(workspace, synthetic_pdf, FakeReader())
    b = workspace.bundle(doc_id)
    assert schema_errors(b) == []
    assert [e["subject"] for e in b["exams"]] == ["Synthetic Algorithms", "Synthetic Networks"]
    e1, e2 = b["exams"]
    assert e1["source_pages"] == [1, 2] and e2["source_pages"] == [3]
    assert e1["duration_minutes"] == 180 and e2["duration_minutes"] == 150
    assert e2["language"] == "fr"
    q = [x for x in b["questions"] if x["exam_id"] == e1["id"]]
    assert [x["question_number"] for x in q] == ["1", "2", "3"]
    # options stay on their question, in order
    assert [o["text"] for o in q[0]["options"]] == ["3", "4"]
    # maths kept as LaTeX and listed
    assert q[1]["formulas"] == ["\\int_0^1 x\\,dx"]
    # the part split by the page break is joined, keeps both pages, and the next part is in order
    q3 = q[2]
    assert [s["label"] for s in q3["subquestions"]] == ["a)", "b)"]
    a = q3["subquestions"][0]
    assert a["text"] == "Describe the\nalgorithm in your own words."
    assert a["source_pages"] == [1, 2]
    assert a["id"].endswith("__q3.a")
    # table and figure kept; the figure is cropped to a real file
    assert q3["tables"][0]["rows"] == [["n", "time"], ["1", "2"]]
    asset = b["assets"][0]
    assert q3["diagrams"][0]["asset_id"] == asset["id"]
    assert (workspace.doc_dir(doc_id) / asset["path"]).stat().st_size > 100
    # sections: SECTION B was never printed as a heading item, but questions named it, so it exists
    assert [s["label"] for s in e1["sections"]] == ["SECTION A", "SECTION B"]
    assert q3["section_id"] == e1["sections"][1]["id"]
    # the unreadable part is flagged for review, with its page
    assert "unreadable" in q3["review_flags"] and "low_confidence" in q3["review_flags"]
    assert q3["subquestions"][1]["unreadable"] == [{"description": "one word smudged", "source_page": 2}]


def test_report_counts(workspace, synthetic_pdf):
    doc_id = ingest(workspace, synthetic_pdf, FakeReader())
    r = workspace.report(doc_id)
    assert r["status"] == "needs_review"
    assert r["pages_total"] == 3 and r["pages_processed"] == 3 and r["failed_pages"] == []
    assert r["questions_extracted"] == 5 and r["subquestions_extracted"] == 2
    assert workspace.bundle(doc_id)["exams"][0]["id"] + "__q3" in r["questions_needing_review_ids"]


def test_context_is_passed_to_the_next_page(workspace, synthetic_pdf):
    reader = FakeReader()
    ingest(workspace, synthetic_pdf, reader)
    assert "Synthetic Algorithms" in reader.contexts[1]
    assert '["3", "a"]' in reader.contexts[1]


def test_same_file_twice_is_one_document_and_same_ids(workspace, synthetic_pdf, tmp_path):
    doc_id = ingest(workspace, synthetic_pdf, FakeReader())
    before = workspace.bundle(doc_id)
    copy_path = tmp_path / "renamed copy.pdf"
    copy_path.write_bytes(synthetic_pdf.read_bytes())
    assert workspace.register(copy_path)["document"]["id"] == doc_id
    workspace.process(doc_id, FakeReader(), force=True)
    after = workspace.bundle(doc_id)
    assert [q["id"] for q in after["questions"]] == [q["id"] for q in before["questions"]]
    assert len(workspace.documents()) == 1


def test_failed_page_then_retry_without_duplicates(workspace, synthetic_pdf):
    reader = FakeReader(fail_pages={2})
    doc_id = ingest(workspace, synthetic_pdf, reader)
    r = workspace.report(doc_id)
    assert r["failed_pages"] == [2]
    assert any(i["code"] == "page_failed" for i in r["issues"])
    retry = FakeReader()
    workspace.process(doc_id, retry)
    assert retry.calls == [2], "only the failed page is read again"
    b = workspace.bundle(doc_id)
    ids = [n["id"] for q in b["questions"] for n in walk(q)]
    assert len(ids) == len(set(ids)) == 7
    assert workspace.report(doc_id)["failed_pages"] == []


def test_all_pages_failing_marks_the_document_failed(workspace, synthetic_pdf):
    doc_id = ingest(workspace, synthetic_pdf, FakeReader(fail_pages={1, 2, 3}))
    s = workspace.state(doc_id)["document"]
    assert s["status"] == "failed" and "3 pages failed" in s["error"]


def test_approval_blocked_by_errors_and_then_allowed(workspace, synthetic_pdf):
    pages = json.loads(json.dumps(SYNTH_PAGES))
    pages[2]["items"][1]["text"] = ""  # paper 2, question 2 lost its text
    doc_id = ingest(workspace, synthetic_pdf, FakeReader(pages))
    b = workspace.bundle(doc_id)
    e2 = b["exams"][1]
    with pytest.raises(ValueError, match="must be fixed first"):
        workspace.set_exam_status(doc_id, e2["id"], "verified", "admin")
    q = next(q for q in b["questions"] if q["exam_id"] == e2["id"] and q["question_number"] == "2")
    q["text"] = "Citer deux topologies."
    workspace.update_question(doc_id, q, "admin")
    workspace.set_exam_status(doc_id, e2["id"], "verified", "admin")
    assert workspace.state(doc_id)["document"]["status"] == "needs_review", "paper 1 is still waiting"
    workspace.set_exam_status(doc_id, b["exams"][0]["id"], "rejected", "admin", note="test")
    assert workspace.state(doc_id)["document"]["status"] == "verified"
    approved = workspace.approved_bundle()
    assert [e["id"] for e in approved["exams"]] == [e2["id"]]
    assert all(q["review_status"] == "verified" for q in approved["questions"])
    assert schema_errors(approved) == []
    # edits are audited
    log = (workspace.doc_dir(doc_id) / "edits.jsonl").read_text().splitlines()
    assert [json.loads(l)["action"] for l in log] == ["edit_question", "set_verified", "set_rejected"]


def test_reprocessing_after_edits_needs_force(workspace, synthetic_pdf):
    doc_id = ingest(workspace, synthetic_pdf, FakeReader())
    workspace.update_exam(doc_id, workspace.bundle(doc_id)["exams"][0]["id"], {"exam_session": "May"}, "admin")
    with pytest.raises(RuntimeError, match="reviewer edits"):
        workspace.process(doc_id, FakeReader())


def test_locked_fields_cannot_be_edited(workspace, synthetic_pdf):
    doc_id = ingest(workspace, synthetic_pdf, FakeReader())
    q = workspace.bundle(doc_id)["questions"][0]
    q["exam_id"] = "hnd_other"
    with pytest.raises(ValueError, match="exam_id cannot be changed"):
        workspace.update_question(doc_id, q, "admin")
    with pytest.raises(ValueError, match="cannot be edited"):
        workspace.update_exam(doc_id, workspace.bundle(doc_id)["exams"][0]["id"], {"id": "x"}, "admin")


def test_overlapping_pdfs_warn_about_the_same_paper(workspace, synthetic_pdf, tmp_path):
    doc1 = ingest(workspace, synthetic_pdf, FakeReader())
    b1 = workspace.bundle(doc1)
    workspace.set_exam_status(doc1, b1["exams"][1]["id"], "verified", "admin")
    other = tmp_path / "another scan.pdf"
    from conftest import make_synthetic_pdf

    make_synthetic_pdf(other, pages=4)  # different bytes, so a different document; same paper on page 3
    blank = {"page_kind": "blank", "header": None, "general_instructions": [], "sections": [], "items": [], "visible_question_numbers": []}
    doc2 = ingest(workspace, other, FakeReader(json.loads(json.dumps(SYNTH_PAGES)) + [blank]))
    issues = workspace.report(doc2)["issues"]
    dup = [i for i in issues if i["code"] == "possible_duplicate_paper"]
    assert len(dup) == 1 and dup[0]["level"] == "warning" and b1["exams"][1]["id"] in dup[0]["message"]
    # nothing was removed: both copies keep all their questions
    assert len(workspace.bundle(doc2)["questions"]) == len(b1["questions"])
    assert workspace.report(doc2)["skipped_pages"] == [{"page": 4, "reason": "blank", "notes": None}]


def _item(path, text, section=None, label=None):
    return {"path": path, "label": label or f"{path[-1]})", "section": section, "continues_previous_page": False, "text": text, "marks": None,
            "marks_text": None, "question_type": "short_answer", "options": [], "tables": [], "figures": [], "unreadable": [], "confidence": 0.95}


def test_real_world_numbering_quirks(workspace, tmp_path):
    """Seen in the 2025 SWE compilation: section names inside the path, "2.1" next to "21", and the same section
    heading printed with a hyphen on one page and a dash on the next."""
    from conftest import make_synthetic_pdf

    head = SYNTH_PAGES[0]["header"]
    p1 = {"page_kind": "paper_start", "header": head, "general_instructions": [], "sections": [{"label": "SECTION - A", "title": None, "instructions": [], "marks": None}],
          "items": [_item(["SECTION A", "1"], "First."), _item(["SECTION A", "2"], "Second."), _item(["21"], "Twenty-one.", "SECTION - A")],
          "visible_question_numbers": ["1", "2", "21"]}
    p2 = {"page_kind": "continuation", "header": None, "general_instructions": [], "sections": [{"label": "SECTION – A", "title": None, "instructions": [], "marks": None}],
          "items": [_item(["2.1"], "Two point one.", "SECTION – A", "2.1")], "visible_question_numbers": []}
    pdf = make_synthetic_pdf(tmp_path / "quirks.pdf", pages=2)
    doc = workspace.register(pdf)["document"]
    workspace.process(doc["id"], FakeReader([p1, p2]))
    b = workspace.bundle(doc["id"])
    assert [q["question_number"] for q in b["questions"]] == ["1", "2", "21", "2.1"], "section names are not questions"
    assert len(b["exams"][0]["sections"]) == 1, "hyphen and dash headings are one section"
    ids = [q["id"] for q in b["questions"]]
    assert len(set(ids)) == 4 and ids[3].endswith("__q2-1")
    assert not [i for i in workspace.report(doc["id"])["issues"] if i["code"] == "duplicate_id"]
