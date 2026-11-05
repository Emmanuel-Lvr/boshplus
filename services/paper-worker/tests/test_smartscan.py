"""SmartScan in the worker: reading pages, checking the AI's answer against them, and the job, against a stand-in Supabase
and a stand-in AI (the real SQL is tested in supabase/tests/smartscan.test.mjs). Synthetic documents only."""

from __future__ import annotations

import hashlib
import shutil

import pymupdf
import pytest
from conftest import digital_pdf, scanned_pdf

from paperworker.smartscan import PageError, Settings, process, read_digital, read_scanned, run
from paperworker.structure import PageText, StructureError, build_prompt, check, words

LINES = [
    "SYNTHETIC GCE ADVANCED LEVEL 2099",
    "SECTION A (40 marks)",
    "1. Define the term capital expenditure. (2 marks)",
    "2. Explain five advantages of keeping a cash book. (10 marks)",
    "3. Distinguish between:",
    "(a) a trial balance and a balance sheet; (4 marks)",
    "(b) bad debts and doubtful debts. (4 marks)",
    "4. Study Figure 1 below and name the parts labelled X and Y.",
    "Figure 1",
]

PAPER = {"id": "pp_al_synthetic_2099", "academicPath": "GCE_AL", "subject": "Accounting", "year": 2099, "paperNumber": "1",
         "kind": "question_paper", "language": "en", "title": "SYNTHETIC", "storagePath": "papers/al_synthetic.pdf", "current": True}


def with_figure(page: pymupdf.Page) -> None:
    """A small vector diagram (a box with a circle and two labels) under the text."""
    page.draw_rect(pymupdf.Rect(80, 300, 300, 460), color=(0, 0, 0), width=1.2)
    page.draw_circle((190, 380), 40, color=(0, 0, 0), width=1.2)
    page.draw_line((110, 320), (270, 440), color=(0, 0, 0), width=1)


class Uploads:
    def __init__(self):
        self.files: dict[str, tuple[bytes, str]] = {}

    def __call__(self, path, data, ctype):
        self.files[path] = (data, ctype)


class FakeDb:
    def __init__(self, files):
        self.files = dict(files)
        self.calls: list[tuple[str, dict]] = []
        self.queue: list[dict] = []
        self.uploads = Uploads()

    def rpc(self, fn, args):
        self.calls.append((fn, args))
        if fn == "ss_doc_claim":
            return self.queue.pop(0) if self.queue else None
        if fn == "ss_page_put":
            r = args["p_result"]
            return ("pending" if r.get("retryable") else "failed") if "error" in r else "done"
        if fn == "ss_doc_put":
            return {"status": "ready" if args["p_result"]["questions"] else "empty"}
        if fn == "ss_doc_fail":
            return "reading" if args["p_retryable"] else "failed"
        return None

    def download(self, path):
        return self.files[path]

    def upload(self, path, data, content_type="application/pdf"):
        assert path.startswith("smartscan/"), "SmartScan only writes under smartscan/"
        self.uploads(path, data, content_type)

    def named(self, fn):
        return [a for f, a in self.calls if f == fn]


class FakeAi:
    name = "fake-model"

    def __init__(self, answer=None, transcript="", error=None):
        self.answer, self.transcript, self.error = answer, transcript, error
        self.prompts: list[str] = []

    def structure(self, system, user):
        self.prompts.append(user)
        if self.error:
            raise self.error
        return self.answer

    def read_image(self, png, language):
        return self.transcript


def item(data, pages=()):
    return {"doc": {"id": 41, "status": "reading", "pagesTotal": None, "attempts": 0, "sourceSha256": hashlib.sha256(data).hexdigest()}, "paper": PAPER, "pages": list(pages)}


def answer(**over):
    base = {
        "meta": {"title": "SYNTHETIC GCE ADVANCED LEVEL 2099", "year": 2099, "sections": [{"name": "A", "instructions": None}]},
        "questions": [
            {"number": "1", "section": "A", "text": "Define the term capital expenditure.", "marks": 2, "start": "p1 L3", "end": "p1 L3", "hasMath": False, "parts": [], "figures": [], "uncertain": False, "flags": []},
            {"number": "2", "section": "A", "text": "Explain five advantages of keeping a cash book.", "marks": 10, "start": "p1 L4", "end": "p1 L4", "hasMath": False, "parts": [], "figures": [], "uncertain": False, "flags": []},
            {"number": "3", "section": "A", "text": "Distinguish between:", "marks": None, "start": "p1 L5", "end": "p1 L7", "hasMath": False,
             "parts": [{"label": "a", "text": "a trial balance and a balance sheet;", "marks": 4}, {"label": "b", "text": "bad debts and doubtful debts.", "marks": 4}], "figures": [], "uncertain": False, "flags": []},
            {"number": "4", "section": "A", "text": "Study Figure 1 below and name the parts labelled X and Y.", "marks": None, "start": "p1 L8", "end": "p1 L9", "hasMath": False, "parts": [], "figures": ["p1-1"], "uncertain": False, "flags": []},
        ],
    }
    base.update(over)
    return base


# ------------------------------------------------------------------------------------------------ reading pages


def test_a_digital_page_is_read_from_its_own_text_with_positions_and_figures():
    pdf = pymupdf.open(stream=digital_pdf(LINES, extra=with_figure), filetype="pdf")
    up = Uploads()
    r = read_digital(pdf[0], 41, up)
    assert r["source"] == "text" and r["confidence"] == 100
    assert [l["t"] for l in r["lines"]][:3] == LINES[:3]
    assert all(0 <= v <= 1 for l in r["lines"] for v in l["b"])
    assert r["lines"][0]["b"][1] < r["lines"][1]["b"][1], "top to bottom"
    assert len(r["figures"]) == 1
    fig = r["figures"][0]
    assert fig["id"] == "p1-1" and fig["path"] == "smartscan/41/fig-1-1.png"
    assert 0.1 < fig["b"][0] < 0.2 and 0.3 < fig["b"][1] < 0.4
    assert up.files["smartscan/41/fig-1-1.png"][1] == "image/png"
    assert up.files["smartscan/41/fig-1-1.png"][0].startswith(b"\x89PNG")
    assert up.files["smartscan/41/page-1.jpg"][1] == "image/jpeg"


def test_a_scan_with_no_tesseract_is_read_by_the_ai_and_marked_as_such(monkeypatch):
    monkeypatch.setattr("paperworker.smartscan.available_languages", lambda: set())
    pdf = pymupdf.open(stream=scanned_pdf(), filetype="pdf")
    ai = FakeAi(transcript="SYNTHETIC EXAMINATION PAPER 2099\n1) Which of the following is a prime number?")
    r = read_scanned(pdf[0], 41, "en", Uploads(), Settings(), ai)
    assert r["source"] == "vision" and r["confidence"] == 70
    assert [l["t"] for l in r["lines"]] == ["SYNTHETIC EXAMINATION PAPER 2099", "1) Which of the following is a prime number?"]


def test_a_scan_that_nothing_can_read_fails_for_good_instead_of_guessing(monkeypatch):
    monkeypatch.setattr("paperworker.smartscan.available_languages", lambda: set())
    pdf = pymupdf.open(stream=scanned_pdf(), filetype="pdf")
    with pytest.raises(PageError) as e:
        read_scanned(pdf[0], 41, "en", Uploads(), Settings(), None)
    assert not e.value.retryable


@pytest.mark.skipif(not shutil.which("tesseract"), reason="Tesseract is not installed here")
def test_a_scan_is_read_by_tesseract_with_confidence():
    pdf = pymupdf.open(stream=scanned_pdf(), filetype="pdf")
    r = read_scanned(pdf[0], 41, "en", Uploads(), Settings(ocr="tesseract"), None)
    assert r["source"] == "tesseract"
    assert r["confidence"] > 60
    assert any("prime" in l["t"] for l in r["lines"])


# ------------------------------------------------------------------------------------------------ checking the AI's answer


def page_of(lines=LINES, figures=None, source="text", confidence=100.0):
    return PageText(1, source, confidence, [{"t": t, "b": [0.1, 0.05 + i * 0.04, 0.9, 0.08 + i * 0.04]} for i, t in enumerate(lines)],
                    figures if figures is not None else [{"id": "p1-1", "b": [0.13, 0.36, 0.5, 0.55], "path": "smartscan/41/fig-1-1.png", "kind": "figure"}])


def test_questions_copied_from_the_page_pass_with_high_confidence():
    meta, qs = check(answer(), [page_of()])
    assert meta["year"] == 2099 and meta["sections"] == [{"name": "A", "instructions": None}]
    assert [q["number"] for q in qs] == ["1", "2", "3", "4"]
    assert qs[0]["confidence"] == 100 and qs[0]["flags"] == []
    assert qs[2]["parts"][1] == {"label": "b", "text": "bad debts and doubtful debts.", "marks": 4}
    assert "marks_missing" not in qs[2]["flags"], "the parts carry the marks"
    assert qs[3]["assets"][0]["path"] == "smartscan/41/fig-1-1.png"
    assert qs[3]["assets"][0]["caption"] is None or qs[3]["assets"][0]["caption"].startswith("Figure")
    assert qs[2]["bbox"]["page"] == 1 and qs[2]["bbox"]["b"][1] < qs[2]["bbox"]["b"][3]


def test_words_that_are_not_on_the_page_are_flagged():
    a = answer()
    a["questions"].append({"number": "5", "section": "A", "text": "Discuss the impact of blockchain on modern auditing practice.", "marks": 20, "start": "p1 L9"})
    _, qs = check(a, [page_of()])
    made_up = qs[-1]
    assert "not_in_source" in made_up["flags"]
    assert made_up["confidence"] < 70, "held back by the database"


def test_numbering_gaps_missing_figures_and_marks_are_flagged():
    a = answer()
    a["questions"][1]["number"] = "3"
    a["questions"][2]["number"] = "5"
    a["questions"][3]["figures"] = []
    _, qs = check(a, [page_of()])
    assert "numbering_gap" in qs[2]["flags"]
    assert "missing_figure" in qs[3]["flags"]
    assert "marks_missing" in qs[3]["flags"]


def test_a_faint_scan_lowers_confidence_and_an_unsure_model_more():
    a = answer()
    a["questions"][0]["uncertain"] = True
    _, qs = check(a, [page_of(source="tesseract", confidence=64.0)])
    assert "low_ocr" in qs[1]["flags"] and qs[1]["confidence"] == 64
    assert qs[0]["confidence"] < qs[1]["confidence"]


def test_bad_shapes_from_the_model_are_dropped_not_trusted():
    a = {"meta": "nonsense", "questions": [{"text": ""}, "a string", {"number": "1", "text": "Define the term capital expenditure.", "marks": "lots", "start": "p9 L99", "flags": ["DROP TABLE", "merged"]}]}
    meta, qs = check(a, [page_of()])
    assert meta == {}
    assert len(qs) == 1
    assert qs[0]["marks"] is None and qs[0]["pageStart"] == 1 and qs[0]["bbox"] is None
    assert qs[0]["flags"] == ["marks_missing", "merged"]


def test_latex_is_compared_by_its_words():
    assert words("Show that $\\int_0^2 x^2 e^{-x} dx = 2 - 10e^{-2}$") == ["show", "that", "0", "2", "x", "2", "e", "x", "dx", "2", "10e", "2"]


def test_the_prompt_tags_every_line_and_figure():
    system, user = build_prompt(PAPER, [page_of()])
    assert "GCE Advanced Level" in system and "Never invent" in system
    assert "[p1 L3] 1. Define the term capital expenditure. (2 marks)" in user
    assert "[fig p1-1] figure on page 1" in user


# ------------------------------------------------------------------------------------------------ the job


def test_a_paper_is_read_page_by_page_then_its_questions_saved():
    data = digital_pdf(LINES, pages=2, extra=with_figure)
    db = FakeDb({PAPER["storagePath"]: data})
    ai = FakeAi(answer())
    assert process(db, item(data), "w1", ai, Settings()) == "ready"
    assert db.named("ss_doc_pages")[0]["p_pages"] == [{"page": 1, "kind": "digital"}, {"page": 2, "kind": "digital"}]
    assert [a["p_page"] for a in db.named("ss_page_put")] == [1, 2]
    steps = [a["p_step"] for a in db.named("ss_doc_step")]
    assert steps[0] == "analysing" and steps[-3:] == ["questions", "diagrams", "saving"]
    saved = db.named("ss_doc_put")[0]["p_result"]
    assert saved["model"] == {"name": "fake-model"}
    assert [q["number"] for q in saved["questions"]] == ["1", "2", "3", "4"]
    assert saved["questions"][3]["assets"][0]["path"] == "smartscan/41/fig-1-1.png"
    assert "[p2 L1]" in ai.prompts[0], "every page goes to the model"
    assert "smartscan/41/page-2.jpg" in db.uploads.files


def test_pages_already_read_are_not_read_again():
    data = digital_pdf(LINES, pages=2)
    done = {"page": 1, "kind": "digital", "status": "done", "due": True, "source": "text", "confidence": 100,
            "lines": [{"t": t, "b": [0.1, 0.1, 0.9, 0.2]} for t in LINES], "figures": []}
    db = FakeDb({PAPER["storagePath"]: data})
    process(db, item(data, [done, {"page": 2, "kind": "digital", "status": "pending", "due": True}]), "w1", FakeAi(answer()), Settings())
    assert [a["p_page"] for a in db.named("ss_page_put")] == [2]
    assert not db.named("ss_doc_pages")


def test_a_page_waiting_for_a_retry_lets_go_of_the_paper():
    data = digital_pdf(LINES, pages=2)
    db = FakeDb({PAPER["storagePath"]: data})
    pages = [{"page": 1, "kind": "digital", "status": "pending", "due": True}, {"page": 2, "kind": "digital", "status": "pending", "due": False}]
    ai = FakeAi(answer())
    assert process(db, item(data, pages), "w1", ai, Settings()) == "waiting"
    assert db.named("ss_doc_release")
    assert not ai.prompts and not db.named("ss_doc_put")


def test_the_wrong_file_or_a_broken_one_fails_for_good():
    data = digital_pdf(LINES)
    db = FakeDb({PAPER["storagePath"]: b"%PDF-1.4 not really"})
    assert process(db, item(data), "w1", FakeAi(answer()), Settings()) == "failed"
    assert "not the one" in db.named("ss_doc_fail")[0]["p_error"]
    db = FakeDb({PAPER["storagePath"]: b"garbage"})
    assert process(db, item(b"garbage"), "w1", FakeAi(answer()), Settings()) == "failed"
    assert "cannot be read" in db.named("ss_doc_fail")[0]["p_error"]


def test_an_unreachable_model_is_retried_and_no_key_says_so():
    data = digital_pdf(LINES)
    db = FakeDb({PAPER["storagePath"]: data})
    assert process(db, item(data), "w1", FakeAi(error=StructureError("503 overloaded")), Settings()) == "reading"
    assert db.named("ss_doc_fail")[0]["p_retryable"] is True
    db = FakeDb({PAPER["storagePath"]: data})
    process(db, item(data), "w1", None, Settings())
    assert "GEMINI_API_KEY" in db.named("ss_doc_fail")[0]["p_error"]
    assert db.named("ss_page_put"), "the pages are still read and kept"


def test_run_works_through_the_queue():
    data = digital_pdf(LINES)
    db = FakeDb({PAPER["storagePath"]: data})
    db.queue = [item(data), item(data)]
    assert run(db, FakeAi(answer()), Settings(), worker="w1", log=lambda _: None) == ["ready", "ready"]


# ------------------------------------------------------------------------------------------------ Gemini when it is busy


def _busy(code=503):
    import io
    import urllib.error

    return urllib.error.HTTPError("https://x.test", code, "busy", {}, io.BytesIO(b'{"error": {"status": "UNAVAILABLE"}}'))


def _gemini(responses):
    from paperworker.structure import GeminiStructurer

    g = GeminiStructurer("test-key", ["model-a", "model-b"])
    calls, waits = [], []

    def call(model, body):
        calls.append(model)
        r = responses.pop(0)
        if isinstance(r, Exception):
            raise r
        return {"candidates": [{"content": {"parts": [{"text": r}]}}]}

    g._call = call
    g._sleep = waits.append
    return g, calls, waits


def test_a_busy_model_is_tried_again_with_growing_waits():
    g, calls, waits = _gemini([_busy(), _busy(429), '{"questions": []}'])
    assert g.structure("s", "u") == {"questions": []}
    assert calls == ["model-a", "model-a", "model-a"]
    assert waits == [3.0, 8.0]


def test_a_model_busy_every_time_hands_over_to_the_next_one():
    g, calls, waits = _gemini([_busy(), _busy(), _busy(), _busy(), '{"questions": []}'])
    assert g.structure("s", "u") == {"questions": []}
    assert calls == ["model-a"] * 4 + ["model-b"]
    assert waits == [3.0, 8.0, 20.0, 2]


def test_still_busy_after_every_try_stays_retryable_for_later():
    g, calls, _ = _gemini([_busy()] * 8)
    with pytest.raises(StructureError) as e:
        g.structure("s", "u")
    assert e.value.retryable
    assert calls == ["model-a"] * 4 + ["model-b"] * 4


def test_a_server_error_that_is_not_busy_moves_on_without_waiting():
    g, calls, waits = _gemini([_busy(500), '{"questions": []}'])
    assert g.structure("s", "u") == {"questions": []}
    assert calls == ["model-a", "model-b"]
    assert waits == [2]
