"""Shared fixtures. Everything here is SYNTHETIC: made-up papers to test the code, never real HND content."""

from __future__ import annotations

import copy
import sys
from pathlib import Path

import pytest
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from hndbank.pipeline import Workspace  # noqa: E402

# What a correct reader returns for the 3-page synthetic PDF below: paper 1 runs over pages 1-2 (question 3 is split by
# the page break), paper 2 starts on page 3 with a different header.
SYNTH_PAGES = [
    {
        "page_kind": "paper_start", "language": "en",
        "header": {"authority": "SYNTHETIC Commission", "exam_title": "SYNTHETIC HND exam 2099", "year": 2099, "session": None,
                   "specialty": "Test Engineering (TST)", "specialty_codes": ["TST"], "subject": "Synthetic Algorithms", "subject_code": "TST101",
                   "paper_number": "1", "paper_type": "theory", "duration": "3 hours", "credit": "4", "total_marks": 30},
        "general_instructions": ["Answer all questions."],
        "sections": [{"label": "SECTION A", "title": "MCQ", "instructions": ["One mark each."], "marks": 2}],
        "items": [
            {"path": ["1"], "label": "1.", "section": "SECTION A", "continues_previous_page": False, "text": "Which number is even?", "marks": 1, "marks_text": None,
             "question_type": "mcq", "options": [{"label": "a", "text": "3"}, {"label": "b", "text": "4"}], "tables": [], "figures": [], "unreadable": [], "confidence": 0.98},
            {"path": ["2"], "label": "2.", "section": "SECTION A", "continues_previous_page": False, "text": "Evaluate $\\int_0^1 x\\,dx$.", "marks": 1, "marks_text": "(1 mark)",
             "question_type": "calculation", "options": [], "tables": [], "figures": [], "unreadable": [], "confidence": 0.95},
            {"path": ["3"], "label": "3)", "section": "SECTION B", "continues_previous_page": False, "text": "Study the table and the diagram.", "marks": 28, "marks_text": "(28 marks)",
             "question_type": "structured", "options": [], "tables": [{"caption": "Data", "rows": [["n", "time"], ["1", "2"]]}],
             "figures": [{"box_2d": [600, 100, 800, 500], "kind": "diagram", "caption": "Figure 1"}], "unreadable": [], "confidence": 0.9},
            {"path": ["3", "a"], "label": "a)", "section": "SECTION B", "continues_previous_page": False, "text": "Describe the", "marks": 10, "marks_text": "(10 marks)",
             "question_type": "short_answer", "options": [], "tables": [], "figures": [], "unreadable": [], "confidence": 0.9},
        ],
        "visible_question_numbers": ["1", "2", "3"], "printed_page": {"current": 1, "total": 2}, "notes": None,
    },
    {
        "page_kind": "continuation", "language": "en", "header": None, "general_instructions": [], "sections": [],
        "items": [
            {"path": ["3", "a"], "label": "a)", "section": None, "continues_previous_page": True, "text": "algorithm in your own words.", "marks": None, "marks_text": None,
             "question_type": "short_answer", "options": [], "tables": [], "figures": [], "unreadable": [], "confidence": 0.85},
            {"path": ["3", "b"], "label": "b)", "section": None, "continues_previous_page": False, "text": "Prove that the loop [unreadable] terminates.", "marks": 18, "marks_text": "(18 marks)",
             "question_type": "essay", "options": [], "tables": [], "figures": [], "unreadable": ["one word smudged"], "confidence": 0.6},
        ],
        "visible_question_numbers": [], "printed_page": {"current": 2, "total": 2}, "notes": None,
    },
    {
        "page_kind": "paper_start", "language": "fr",
        "header": {"authority": None, "exam_title": None, "year": 2099, "session": None, "specialty": "Test Engineering (TST)", "specialty_codes": [],
                   "subject": "Synthetic Networks", "subject_code": None, "paper_number": "2", "paper_type": None, "duration": "2h30", "credit": None, "total_marks": None},
        "general_instructions": [], "sections": [],
        "items": [
            {"path": ["1"], "label": "1.", "section": None, "continues_previous_page": False, "text": "Définir un réseau.", "marks": 5, "marks_text": "(5 pts)",
             "question_type": "short_answer", "options": [], "tables": [], "figures": [], "unreadable": [], "confidence": 0.97},
            {"path": ["2"], "label": "2.", "section": None, "continues_previous_page": False, "text": "Citer deux topologies.", "marks": 5, "marks_text": None,
             "question_type": "short_answer", "options": [], "tables": [], "figures": [], "unreadable": [], "confidence": 0.97},
        ],
        "visible_question_numbers": ["1", "2"], "printed_page": {"current": 1, "total": 1}, "notes": None,
    },
]


class FakeReader:
    """Returns the prepared answer for each page; `fail_pages` raise a retryable error (to test retries)."""

    def __init__(self, pages=None, fail_pages=()):
        self.pages = copy.deepcopy(pages if pages is not None else SYNTH_PAGES)
        self.fail_pages = set(fail_pages)
        self.calls: list[int] = []
        self.contexts: list[str] = []
        self.name = "fake"

    def read(self, image_png, text_hint, context, page_number):
        from hndbank.reader import ReaderError

        self.calls.append(page_number)
        self.contexts.append(context)
        if page_number in self.fail_pages:
            raise ReaderError("synthetic failure", retryable=True)
        return copy.deepcopy(self.pages[page_number - 1])


def make_synthetic_pdf(path: Path, pages: int = 3) -> Path:
    """A small text PDF clearly marked SYNTHETIC; its look does not matter because the reader is faked."""
    c = canvas.Canvas(str(path), pagesize=A4)
    for i in range(pages):
        c.setFont("Helvetica", 12)
        c.drawString(72, 800, f"SYNTHETIC TEST FIXTURE - NOT A REAL HND PAPER - page {i + 1}")
        c.drawString(72, 780, "1. Which number is even?  a. 3  b. 4")
        c.rect(100, 200, 200, 150)
        c.showPage()
    c.save()
    return path


@pytest.fixture
def synthetic_pdf(tmp_path):
    return make_synthetic_pdf(tmp_path / "SYNTHETIC HND 2099.pdf")


@pytest.fixture
def workspace(tmp_path):
    return Workspace(tmp_path / "work")
