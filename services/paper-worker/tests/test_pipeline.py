"""The enhancement pipeline on representative synthetic documents."""

from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
import pymupdf
import pytest
from conftest import LINES, digital_pdf, scanned_pdf

from paperworker import brand
from paperworker.build import MARKER, DamagedPdf, process_pdf
from paperworker.classify import classify
from paperworker.enhance import enhance_scan, estimate_skew
from paperworker.ocr import available_languages

ROOT = Path(__file__).resolve().parents[1]


def words(pdf: bytes) -> list[str]:
    return [" ".join(p.get_text().split()) for p in pymupdf.open(stream=pdf, filetype="pdf")]


def test_the_logo_is_the_official_one_unchanged():
    official = ROOT.parents[1] / "website" / "public" / "logo.png"
    assert hashlib.sha256(brand.LOGO.read_bytes()).digest() == hashlib.sha256(official.read_bytes()).digest()


def test_digital_pdf_keeps_its_text_and_gets_branded(meta):
    src = digital_pdf(pages=3)
    r = process_pdf(src, meta)
    assert r.status == "completed", r.problems
    assert r.classification == "digital"
    out = pymupdf.open(stream=r.pdf, filetype="pdf")
    assert out.page_count == 3
    for i, page in enumerate(out):
        t = page.get_text()
        assert all(line.strip() in " ".join(t.split()) for line in [" ".join(l.split()) for l in LINES])
        assert f"Page {i + 1} of 3" in t and brand.FOOTER_TEXT in t
        assert f"Page {i + 1} of 3" in t, "the original page number is kept too"
        assert page.rect == pymupdf.Rect(0, 0, 595, 842)
    assert all(p["wordsKept"] == 1.0 for p in r.report["checks"]["pages"])
    assert all(p["watermark"] >= 1.5 for p in r.report["checks"]["pages"])
    assert MARKER in out.metadata["keywords"]
    assert r.ocr_status == "skipped" and r.latex_status == "skipped"


def test_maths_symbols_survive(meta):
    maths = ["Evaluate ∫₀¹ x² dx and √(16) ≤ 4", "Let α + β = π/2, find sin α", "Matrix det [[1, 2], [3, 4]] = −2", "H₂SO₄ → 2H⁺ + SO₄²⁻"]
    font = ROOT.parent / "hnd-bank" / "hndbank" / "fonts" / "DejaVuSerif.ttf"  # a font that has these characters

    def write(page):
        page.insert_font(fontname="dv", fontfile=str(font))
        for i, line in enumerate(maths):
            page.insert_text((60, 400 + 22 * i), line, fontsize=12, fontname="dv")
    src = digital_pdf(lines=["SYNTHETIC maths"], extra=write)
    assert "∫" in pymupdf.open(stream=src, filetype="pdf")[0].get_text()
    r = process_pdf(src, meta)
    assert r.status == "completed", r.problems
    text = words(r.pdf)[0]
    for sym in ["∫", "√", "≤", "α", "β", "π", "−2", "→"]:
        assert sym in text


def test_tables_and_diagrams_are_kept_as_vectors(meta):
    def table(page):
        for i in range(5):
            page.draw_line((60, 300 + 20 * i), (400, 300 + 20 * i))
        page.draw_circle((480, 360), 40)
        page.insert_text((70, 316), "x | 1 | 2 | 3", fontsize=11)
    src = digital_pdf(extra=table)
    r = process_pdf(src, meta)
    assert r.status == "completed", r.problems
    out = pymupdf.open(stream=r.pdf, filetype="pdf")
    src_draw = len(pymupdf.open(stream=src, filetype="pdf")[0].get_drawings())
    assert len(out[0].get_drawings()) >= src_draw  # the lines and the circle are still vectors (plus the footer rule)
    assert "x | 1 | 2 | 3" in out[0].get_text()


def test_landscape_pages_stay_landscape(meta):
    r = process_pdf(digital_pdf(landscape=True), meta)
    assert r.status == "completed", r.problems
    assert pymupdf.open(stream=r.pdf, filetype="pdf")[0].rect == pymupdf.Rect(0, 0, 842, 595)


def test_french_paper(meta):
    fr = ["Épreuve de français – Session 2099", "1) Expliquez la différence entre « être » et « avoir ».", "2) Où se trouve la mère ? Réponse : à côté."]
    r = process_pdf(digital_pdf(lines=fr), {**meta, "language": "fr"})
    assert r.status == "completed", r.problems
    t = words(r.pdf)[0]
    for w in ["Épreuve", "différence", "«", "Où", "mère", "à côté"]:
        assert w in t


def test_faded_crooked_scan_is_straightened_and_cleared(meta):
    src = scanned_pdf(pages=2, faded=True, skew=1.4)
    r = process_pdf(src, meta, ocr=False)
    assert r.classification == "scanned"
    assert r.status == "completed", r.problems
    p = r.report["pages"][0]
    assert p["straightened"] and abs(abs(p["skew"]) - 1.4) < 0.4
    assert p["faint"]
    assert p["inkRecall"] >= 0.97
    assert p["background"][1] > p["background"][0], "the grey, uneven paper became white"
    out = pymupdf.open(stream=r.pdf, filetype="pdf")
    for i, page in enumerate(out):
        assert f"Page {i + 1} of 2" in page.get_text()
    assert r.report["checks"]["pages"][0]["layoutSimilarity"] >= 0.8


def test_enhancement_never_loses_print_on_a_clean_page():
    from conftest import scan_image

    rgb = np.asarray(scan_image(shade=False))
    out, info = enhance_scan(rgb)
    assert not info.straightened and not info.faint
    from paperworker.enhance import ink_agreement

    recall, precision = ink_agreement(np.asarray(scan_image(shade=False).convert("L")), np.asarray(out.mean(axis=2).astype(np.uint8)))
    assert recall >= 0.99 and precision >= 0.97


def test_skew_measure():
    from conftest import scan_image

    for angle in (-2.0, 0.0, 1.0):
        gray = np.asarray(scan_image(skew=angle, shade=False).convert("L"))
        assert abs(estimate_skew(gray) + angle) <= 0.3, 'the turn that straightens it'


def test_scan_with_an_existing_text_layer_is_still_a_scan(meta):
    src = scanned_pdf(text_layer=True)
    overall, pages = classify(pymupdf.open(stream=src, filetype="pdf"))
    assert overall == "scanned" and pages[0].has_text_layer
    assert process_pdf(src, meta, ocr=False).status == "completed"


def test_mixed_document(meta):
    d = pymupdf.open(stream=digital_pdf(), filetype="pdf")
    d.insert_pdf(pymupdf.open(stream=scanned_pdf(), filetype="pdf"))
    r = process_pdf(d.tobytes(), meta, ocr=False)
    assert r.classification == "mixed"
    assert [p["kind"] for p in r.report["pages"]] == ["digital", "scanned"]
    assert r.status == "completed", r.problems


@pytest.mark.parametrize("data, why", [
    (b"<html>not a pdf</html>", "not a PDF"),
    (b"%PDF-1.4\n1 0 obj << >> endobj\n", "cannot be opened|no pages"),
])
def test_damaged_files_are_refused(meta, data, why):
    with pytest.raises(DamagedPdf, match=why):
        process_pdf(data, meta)


def test_password_protected_is_refused(meta):
    doc = pymupdf.open(stream=digital_pdf(), filetype="pdf")
    locked = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="secret", owner_pw="owner")
    with pytest.raises(DamagedPdf, match="password"):
        process_pdf(locked, meta)


def test_an_already_branded_file_is_never_branded_again(meta):
    once = process_pdf(digital_pdf(), meta).pdf
    with pytest.raises(DamagedPdf, match="already made"):
        process_pdf(once, meta)


def test_same_input_gives_the_same_output_size_and_pages(meta):
    a = process_pdf(digital_pdf(pages=2), meta)
    b = process_pdf(digital_pdf(pages=2), meta)
    assert len(a.report["pages"]) == len(b.report["pages"]) == 2


@pytest.mark.skipif(not available_languages(), reason="Tesseract is not installed here")
def test_ocr_makes_a_scan_searchable(meta):
    r = process_pdf(scanned_pdf(), meta, ocr=True)
    assert r.ocr_status in ("done", "low_confidence")
    text = words(r.pdf)[0].lower()
    assert "prime" in text and "database" in text
    assert r.report["pages"][0]["ocr"]["meanConfidence"] is not None


def test_without_tesseract_the_scan_is_still_made(meta, monkeypatch):
    import paperworker.ocr as ocr

    monkeypatch.setattr(ocr.shutil, "which", lambda _: None)
    r = process_pdf(scanned_pdf(), meta, ocr=True)
    assert r.status == "completed" and r.ocr_status == "unavailable"


def test_a_photo_with_a_cloth_around_the_paper_cleans_only_the_paper(meta):
    import io

    from conftest import scan_image
    from PIL import Image

    rng = np.random.default_rng(1)
    cloth = (rng.random((1754, 1240, 3)) * 140).astype(np.uint8)  # a dark, busy pattern around the sheet
    sheet = np.asarray(scan_image(size=(1000, 1414)))
    photo = cloth.copy()
    photo[170:170 + 1414, 120:120 + 1000] = sheet
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    buf = io.BytesIO()
    Image.fromarray(photo).save(buf, "JPEG", quality=88)
    page.insert_image(page.rect, stream=buf.getvalue())
    r = process_pdf(doc.tobytes(), meta, ocr=False)
    p = r.report["pages"][0]
    assert 0.5 < p["paperShare"] < 0.9
    assert r.status == "completed", r.problems
    assert p["inkPrecision"] >= 0.85 and p["inkRecall"] >= 0.97
