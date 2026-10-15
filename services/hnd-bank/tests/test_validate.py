"""QA checks: every class of problem the brief lists is detected. Bundles here are SYNTHETIC."""

import copy
import json

import pytest

from hndbank.validate import check_bundle, load_bundle, numbering_issues

from conftest import FakeReader


@pytest.fixture
def bundle(workspace, synthetic_pdf):
    doc = workspace.register(synthetic_pdf)["document"]
    workspace.process(doc["id"], FakeReader())
    return copy.deepcopy(workspace.bundle(doc["id"])), workspace.doc_dir(doc["id"])


def codes(issues, level=None):
    return {i["code"] for i in issues if level is None or i["level"] == level}


def test_clean_synthetic_bundle_has_no_errors(bundle):
    b, d = bundle
    assert codes(check_bundle(b, assets_dir=d), "error") == set()


def test_duplicate_ids(bundle):
    b, _ = bundle
    b["questions"][1]["id"] = b["questions"][0]["id"]
    assert "duplicate_id" in codes(check_bundle(b))


def test_missing_text_and_mcq_options(bundle):
    b, _ = bundle
    b["questions"][0]["options"] = [b["questions"][0]["options"][0]]
    b["questions"][1]["text"] = " "
    c = codes(check_bundle(b))
    assert {"missing_text", "mcq_options"} <= c


def test_numbering_gap_and_sequences():
    assert numbering_issues(["1", "2", "4"], "paper", "e", None)[0]["code"] == "numbering_gap"
    assert numbering_issues(["a", "b", "c"], "x", "e", None) == []
    assert numbering_issues(["i", "ii", "iii", "iv"], "x", "e", None) == []
    assert numbering_issues(["i", "iii"], "x", "e", None)
    assert numbering_issues(["a)", "b)", "d)"], "x", "e", None)


def test_count_mismatch_against_numbers_seen_on_the_page(bundle):
    b, _ = bundle
    eid = b["exams"][0]["id"]
    issues = check_bundle(b, extras={eid: {"visible_numbers": ["1", "2", "3", "4"]}})
    assert any(i["code"] == "question_count_mismatch" and i["level"] == "error" and "4" in i["message"] for i in issues)


def test_missing_source_reference(bundle):
    b, _ = bundle
    b["questions"][0]["source_page"] = 99
    assert "source_reference" in codes(check_bundle(b), "error")


def test_missing_asset_file_and_reference(bundle, tmp_path):
    b, _ = bundle
    assert "asset_file_missing" in codes(check_bundle(b, assets_dir=tmp_path))
    b["assets"] = []
    assert "asset_missing" in codes(check_bundle(b))


def test_invalid_metadata_and_year_mismatch(bundle):
    b, _ = bundle
    b["exams"][0]["subject"] = None
    b["exams"][0]["exam_year"] = 2098
    c = check_bundle(b)
    assert "metadata_missing" in codes(c, "error")
    assert "metadata_year_mismatch" in codes(c)  # the file is "SYNTHETIC HND 2099.pdf"


def test_mark_totals(bundle):
    b, _ = bundle
    b["exams"][0]["total_marks"] = 50  # questions add up to 30
    c = check_bundle(b)
    assert "marks_total" in codes(c)
    q3 = b["questions"][2]
    q3["subquestions"][1]["marks"] = 5  # parts 10 + 5 != 28
    assert "marks_parts" in codes(check_bundle(b))


def test_low_confidence_and_unreadable_are_reported(bundle):
    b, _ = bundle
    c = codes(check_bundle(b))
    assert {"low_confidence", "unreadable"} <= c


def test_invalid_json_and_schema(tmp_path):
    f = tmp_path / "bad.json"
    f.write_text("{not json")
    with pytest.raises(ValueError, match="invalid JSON"):
        load_bundle(f)
    f.write_text(json.dumps({"schema": "boshplus.hnd-bank"}))
    with pytest.raises(ValueError, match="does not match"):
        load_bundle(f)


def test_sample_bundle_is_valid():
    from pathlib import Path

    sample = Path(__file__).resolve().parent.parent / "samples" / "hnd-bank.sample.json"
    b = load_bundle(sample)
    assert b["synthetic"] is True
    assert not [i for i in check_bundle(b) if i["level"] == "error"]
