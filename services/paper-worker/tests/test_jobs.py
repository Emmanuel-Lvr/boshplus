"""The job runner against a stand-in Supabase (the real SQL is tested in supabase/tests/paper_processing.test.mjs)."""

from __future__ import annotations

import hashlib
import shutil

import pytest
from conftest import digital_pdf

from paperworker.jobs import output_path, process_job, run
from paperworker.latex import NotReconstructable, reconstruct
from paperworker.supa import SupabaseError

PAPER = {"id": "pp_hnd_synthetic_2099", "academicPath": "HND", "subject": "Information Systems", "year": 2099, "paperNumber": None,
         "kind": "question_paper", "language": "en", "title": "SYNTHETIC", "storagePath": "papers/hnd_synthetic.pdf"}


class FakeDb:
    def __init__(self, files, taken=()):
        self.files = dict(files)
        self.taken = set(taken)
        self.calls = []
        self.queue = []
        self.fail_download = None

    def rpc(self, fn, args):
        self.calls.append((fn, args))
        if fn == "paper_output_path_free":
            return args["p_path"] not in self.taken
        if fn == "paper_job_complete":
            return {"applied": True, "replacedPath": None}
        if fn == "paper_job_fail":
            return "pending" if args["p_retryable"] else "failed"
        if fn == "paper_job_claim":
            items, self.queue = self.queue, []
            return items
        return None

    def download(self, path):
        if self.fail_download:
            raise self.fail_download
        return self.files[path]

    def upload(self, path, data):
        assert path.startswith("enhanced/"), "never over an original"
        self.files[path] = data

    def remove(self, path):
        self.files.pop(path, None)


def item(data, paper=PAPER):
    return {"job": {"id": 7, "attempts": 1, "maxAttempts": 3, "pipelineVersion": 1, "sourceSha256": hashlib.sha256(data).hexdigest()}, "paper": paper}


def test_output_names_use_real_metadata_only():
    assert output_path(PAPER) == "enhanced/v1/HND/Information_Systems/2099/HND_Information_Systems_2099_BoshPlus.pdf"
    p = {**PAPER, "academicPath": "GCE_OL", "subject": "Mathématiques", "year": 2024, "paperNumber": "2", "kind": "marking_scheme", "language": "fr"}
    assert output_path(p) == "enhanced/v1/GCE_Ordinary_Level/Mathematiques/2024/GCE_OL_Mathematiques_2024_P2_Marking_Guide_FR_BoshPlus.pdf"
    assert output_path({**PAPER, "year": None}) == "enhanced/v1/HND/Information_Systems/Undated/HND_Information_Systems_BoshPlus.pdf"
    assert output_path(PAPER, n=2).endswith("_2099_2_BoshPlus.pdf")


def test_a_good_job_uploads_the_copy_and_reports_it(tmp_path):
    src = digital_pdf()
    db = FakeDb({PAPER["storagePath"]: src})
    o = process_job(db, item(src), "w1", tmp_path)
    assert o.status == "completed"
    path = "enhanced/v1/HND/Information_Systems/2099/HND_Information_Systems_2099_BoshPlus.pdf"
    assert path in db.files and db.files[PAPER["storagePath"]] == src, "the original is untouched"
    fn, args = db.calls[-1]
    assert fn == "paper_job_complete" and args["p_result"]["output"]["path"] == path
    assert args["p_result"]["output"]["md5"] == hashlib.md5(db.files[path]).hexdigest()
    assert (tmp_path / "reports" / f"{PAPER['id']}.json").exists() and (tmp_path / "reports" / f"{PAPER['id']}.png").exists()


def test_a_name_another_paper_has_is_not_reused(tmp_path):
    src = digital_pdf()
    taken = "enhanced/v1/HND/Information_Systems/2099/HND_Information_Systems_2099_BoshPlus.pdf"
    db = FakeDb({PAPER["storagePath"]: src}, taken=[taken])
    process_job(db, item(src), "w1", tmp_path)
    assert taken not in db.files
    assert "enhanced/v1/HND/Information_Systems/2099/HND_Information_Systems_2099_2_BoshPlus.pdf" in db.files


def test_a_changed_source_is_not_processed(tmp_path):
    db = FakeDb({PAPER["storagePath"]: digital_pdf()})
    o = process_job(db, item(b"%PDF-other"), "w1", tmp_path)
    assert o.status == "failed"
    assert db.calls[-1][0] == "paper_job_fail" and db.calls[-1][1]["p_retryable"] is False


def test_a_damaged_file_fails_for_good_and_network_trouble_is_retried(tmp_path):
    bad = b"%PDF-1.4 broken"
    db = FakeDb({PAPER["storagePath"]: bad})
    assert process_job(db, item(bad), "w1", tmp_path).status == "failed"
    assert db.calls[-1][1]["p_retryable"] is False
    src = digital_pdf()
    db = FakeDb({PAPER["storagePath"]: src})
    db.fail_download = SupabaseError("timed out", 0)
    assert process_job(db, item(src), "w1", tmp_path).status == "retry"
    assert db.calls[-1][1]["p_retryable"] is True


def test_run_stops_when_the_queue_is_empty(tmp_path):
    src = digital_pdf()
    db = FakeDb({PAPER["storagePath"]: src})
    db.queue = [item(src)]
    outcomes = run(db, tmp_path, batch=2, log=lambda _: None)
    assert [o.status for o in outcomes] == ["completed"]


def test_latex_needs_a_verified_source(tmp_path):
    with pytest.raises(NotReconstructable, match="verified line by line"):
        reconstruct({"exam": {}, "questions": []}, "HND", tmp_path)


@pytest.mark.skipif(not shutil.which("xelatex"), reason="XeLaTeX is not installed here")
def test_latex_typesets_a_verified_paper_with_branding(tmp_path):
    import pymupdf

    paper = {"verifiedLineByLine": True, "exam": {"subject": "Synthetic Mathématiques", "exam_year": 2099, "total_marks": 20,
             "general_instructions": ["Answer ALL questions (100%)."], "sections": [{"id": "A", "label": "Section A", "marks": 20}]},
             "questions": [{"label": "1.", "text": "Solve $x^2 = 9$ and give 3,5 or 7.", "marks_text": "(5 marks)", "section_id": "A",
                            "options": [{"label": "A", "text": "x = 3"}], "subquestions": [{"label": "a)", "text": "Évaluez 2 + 2.", "marks_text": "(1 mark)"}]}]}
    for level in ("GCE_OL", "GCE_AL", "HND", "BTS"):
        r = reconstruct(paper, level, tmp_path / level)
        doc = pymupdf.open(stream=r["pdf"], filetype="pdf")
        t = doc[0].get_text()
        assert "BoshPlus | Smart Exam Preparation" in t and "Page 1 of 1" in t and "Évaluez" in t
        assert doc[0].get_images(), "the watermark is on the page"
        assert r["tex"].exists() and r["log"].exists() and r["report"]["problems"] == []
