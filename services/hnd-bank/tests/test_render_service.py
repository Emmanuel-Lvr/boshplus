"""Student PDFs (from SYNTHETIC approved papers), the PDF service, the Supabase client and publishing, with mocked HTTP."""

import json
import threading
import urllib.request
from http.server import ThreadingHTTPServer

import httpx
import pymupdf
import pytest

from hndbank.publish import publish_approved, search_text
from hndbank.render import RenderError, RenderRequest, cache_key, load, render_pdf
from hndbank.service import handle_render, make_handler
from hndbank.store import LocalBank, StoreError, Supabase

from conftest import FakeReader


@pytest.fixture
def approved(workspace, synthetic_pdf):
    doc = workspace.register(synthetic_pdf)["document"]
    workspace.process(doc["id"], FakeReader())
    b = workspace.bundle(doc["id"])
    for e in b["exams"]:
        workspace.set_exam_status(doc["id"], e["id"], "verified", "tester")
    return workspace, workspace.bundle(doc["id"])


def pdf_text(pdf: bytes) -> str:
    with pymupdf.open(stream=pdf, filetype="pdf") as d:
        return "\n".join(p.get_text() for p in d)


def test_request_validation():
    with pytest.raises(RenderError):
        RenderRequest.from_json({"kind": "official"})
    with pytest.raises(RenderError):
        RenderRequest.from_json({"kind": "original", "examId": "../x"})
    with pytest.raises(RenderError, match="whole paper"):
        RenderRequest.from_json({"kind": "original", "examId": "hnd_a_01", "questionIds": ["hnd_a__q1"]})
    with pytest.raises(RenderError, match="twice"):
        RenderRequest.from_json({"kind": "selection", "questionIds": ["hnd_a__q1", "hnd_a__q1"]})
    with pytest.raises(RenderError, match="At most"):
        RenderRequest.from_json({"kind": "selection", "questionIds": [f"hnd_a__q{i}" for i in range(101)]})
    r = RenderRequest.from_json({"kind": "compilation", "questionIds": ["hnd_a__q1"], "title": "  My\u0007 revision  "})
    assert r.title == "My revision"


def test_original_paper(approved):
    ws, b = approved
    e1 = b["exams"][0]
    pdf, meta = render_pdf(RenderRequest("original", exam_id=e1["id"]), LocalBank(ws))
    text = pdf_text(pdf)
    assert pdf.startswith(b"%PDF") and meta["pages"] >= 1 and meta["questions"] == 3
    for expected in ("SYNTHETIC HND exam 2099", "Test Engineering (TST)", "Synthetic Algorithms (TST101)", "3 hours", "Answer all questions.",
                     "SECTION A", "SECTION B", "Which number is even?", "Describe the", "algorithm in your own words.", "(28 marks)", "(18 marks)",
                     "Re-typeset by BoshPlus", "not a facsimile", "Page 1 of"):
        assert expected in text, expected
    # the order of the original is kept
    assert text.index("Which number is even?") < text.index("Study the table") < text.index("Prove that the loop")
    # never presented as something it is not
    assert "Not an official" not in text
    # the table and the cropped figure are in the PDF
    assert "time" in text
    with pymupdf.open(stream=pdf, filetype="pdf") as d:
        assert sum(len(p.get_images()) for p in d) >= 2  # the figure + the typeset integral


def test_compilation_is_labelled_and_names_sources(approved):
    ws, b = approved
    q_ids = [b["questions"][4]["id"], b["questions"][0]["id"]]  # paper 2 then paper 1
    pdf, meta = render_pdf(RenderRequest("compilation", question_ids=q_ids, title="My mock"), LocalBank(ws))
    text = pdf_text(pdf)
    assert "My mock" in text and "Revision compilation" in text
    assert "NOT AN OFFICIAL EXAMINATION PAPER" in text and "Not an official examination paper" in text
    assert "Source: HND 2099 · Synthetic Networks · Paper 2" in text and "Source: HND 2099 · Synthetic Algorithms · Paper 1" in text
    assert text.index("Synthetic Networks") < text.index("Synthetic Algorithms"), "grouped by paper in the order chosen"
    assert "Citer deux topologies." in text and "Which number is even?" in text
    assert meta["questions"] == 2


def test_selection_keeps_chosen_order(approved):
    ws, b = approved
    ids = [b["questions"][2]["id"], b["questions"][0]["id"]]
    text = pdf_text(render_pdf(RenderRequest("selection", question_ids=ids), LocalBank(ws))[0])
    assert text.index("Study the table") < text.index("Which number is even?")
    assert "printed as 3)" in text and "Selected HND past questions" in text


def test_missing_and_unapproved_questions_are_refused(approved, workspace, synthetic_pdf):
    ws, b = approved
    with pytest.raises(RenderError) as e:
        load(RenderRequest("selection", question_ids=[b["questions"][0]["id"], "hnd_nope__q1"]), LocalBank(ws))
    assert e.value.status == 404 and e.value.details == {"missing": ["hnd_nope__q1"]}
    with pytest.raises(RenderError):
        load(RenderRequest("original", exam_id="hnd_nope_01"), LocalBank(ws))
    # a rejected paper is not served
    doc_id = b["documents"][0]["id"]
    ws.set_exam_status(doc_id, b["exams"][1]["id"], "rejected", "tester", note="test")
    with pytest.raises(RenderError):
        load(RenderRequest("original", exam_id=b["exams"][1]["id"]), LocalBank(ws))


def test_math_that_cannot_be_typeset_is_printed_as_latex(approved, monkeypatch):
    ws, b = approved
    import hndbank.render as r

    monkeypatch.setattr(r.MathCache, "image", lambda self, latex, size: None)
    pdf, meta = render_pdf(RenderRequest("original", exam_id=b["exams"][0]["id"]), LocalBank(ws))
    assert "$\\int_0^1 x\\,dx$" in pdf_text(pdf)
    assert any("could not typeset" in w for w in meta["warnings"])


def test_cache_key_changes_when_a_paper_is_republished():
    req = RenderRequest("original", exam_id="hnd_a_01")
    a = cache_key(req, [{"id": "hnd_a_01", "approved_at": "1", "published_at": "1"}])
    assert a == cache_key(req, [{"id": "hnd_a_01", "approved_at": "1", "published_at": "1"}])
    assert a != cache_key(req, [{"id": "hnd_a_01", "approved_at": "1", "published_at": "2"}])


# ------------------------------------------------------------------------------------------ PDF service


class FakeDb:
    def __init__(self, known=None):
        self.known = known
        self.uploads = {}
        self.rpcs = []

    def rpc(self, name, args):
        self.rpcs.append((name, args))
        return self.known if name == "hnd_pdf_get" else None

    def exists(self, path):
        return True

    def upload(self, path, data, ctype):
        self.uploads[path] = (data, ctype)

    def signed_url(self, path, expires, download_name=None):
        return f"https://db.example.test/storage/v1/object/sign/hnd/{path}?token=t"


def test_handle_render_makes_uploads_records_and_signs(approved):
    ws, b = approved
    db = FakeDb()
    status, out = handle_render({"userId": "user_123", "request": {"kind": "original", "examId": b["exams"][0]["id"]}}, db, bank=LocalBank(ws), link_seconds=60)
    assert status == 200 and out["cached"] is False and out["pages"] >= 1
    (path, (data, ctype)), = db.uploads.items()
    assert path.startswith("generated/") and data.startswith(b"%PDF") and ctype == "application/pdf"
    assert out["url"].endswith(f"{path}?token=t")
    assert [n for n, _ in db.rpcs] == ["hnd_pdf_get", "hnd_pdf_put"]
    # the same request again is served from the stored file
    db2 = FakeDb(known={"path": path, "pages": out["pages"]})
    status, again = handle_render({"userId": "user_456", "request": {"kind": "original", "examId": b["exams"][0]["id"]}}, db2, bank=LocalBank(ws))
    assert status == 200 and again["cached"] is True and db2.uploads == {}


def test_handle_render_errors_are_safe(approved):
    ws, _ = approved
    assert handle_render({"request": {}}, FakeDb(), bank=LocalBank(ws))[0] == 400
    status, out = handle_render({"userId": "user_123", "request": {"kind": "selection", "questionIds": ["hnd_x__q1"]}}, FakeDb(), bank=LocalBank(ws))
    assert status == 404 and out["details"] == {"missing": ["hnd_x__q1"]}

    class Down(FakeDb):
        def rpc(self, name, args):
            raise StoreError("connection refused to 10.0.0.5")

    status, out = handle_render({"userId": "user_123", "request": {"kind": "original", "examId": _["exams"][0]["id"]}}, Down(), bank=LocalBank(ws))
    assert status == 503 and "10.0.0.5" not in json.dumps(out)


def test_http_service_requires_the_secret():
    secret = "s" * 40
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(secret, db_factory=lambda: (_ for _ in ()).throw(StoreError("no config"))))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    try:
        def call(headers, body=b'{"userId":"user_1","request":{}}'):
            req = urllib.request.Request(base + "/v1/render", data=body, headers={"content-type": "application/json", **headers}, method="POST")
            try:
                with urllib.request.urlopen(req) as r:
                    return r.status, json.loads(r.read())
            except urllib.error.HTTPError as e:
                return e.code, json.loads(e.read())

        assert call({})[0] == 401
        assert call({"x-hnd-service-key": "wrong"})[0] == 401
        assert call({"x-hnd-service-key": secret}, b"not json")[0] == 400
        assert call({"x-hnd-service-key": secret})[0] == 503  # authorised, but no database configured
        with urllib.request.urlopen(base + "/healthz") as r:
            assert json.loads(r.read()) == {"ok": True}
    finally:
        httpd.shutdown()


# ------------------------------------------------------------------------------------------ Supabase client + publishing


def test_supabase_client_headers_and_signed_url():
    seen = []

    def handler(req: httpx.Request):
        seen.append(req)
        if "/object/sign/" in req.url.path:
            return httpx.Response(200, json={"signedURL": "/object/sign/hnd/generated/x.pdf?token=abc"})
        return httpx.Response(200, json={"ok": True})

    db = Supabase("https://p.supabase.co/", "sb_secret_abc", client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert db.rpc("hnd_facets", {}) == {"ok": True}
    assert seen[0].headers["apikey"] == "sb_secret_abc" and "authorization" not in seen[0].headers
    url = db.signed_url("generated/x.pdf", 60, download_name="My file.pdf")
    assert url == "https://p.supabase.co/storage/v1/object/sign/hnd/generated/x.pdf?token=abc&download=My%20file.pdf"
    db.upload("assets/e/a.png", b"png", "image/png")
    assert seen[-1].headers["x-upsert"] == "true"
    with pytest.raises(StoreError, match="https"):
        Supabase("http://p.supabase.co", "k")
    with pytest.raises(StoreError, match="must be set"):
        Supabase("", "")


def test_publish_sends_only_approved_papers(workspace, synthetic_pdf):
    doc = workspace.register(synthetic_pdf)["document"]
    workspace.process(doc["id"], FakeReader())
    b = workspace.bundle(doc["id"])
    workspace.set_exam_status(doc["id"], b["exams"][1]["id"], "verified", "tester")

    class Rec:
        def __init__(self):
            self.uploads, self.rpcs = [], []

        def upload(self, path, data, ctype):
            self.uploads.append(path)

        def rpc(self, name, args):
            self.rpcs.append((name, args))
            return {"exam": args["p_exam"]["id"], "questions": len(args["p_questions"]), "assets": len(args["p_assets"]), "duplicate_of": None}

    db = Rec()
    out = publish_approved(workspace, db=db, progress=lambda m: None)
    assert [p["exam"] for p in out["published"]] == [b["exams"][1]["id"]]
    assert db.uploads == [doc["storage_path"]]  # paper 2 has no figures
    (name, args), = db.rpcs
    assert name == "hnd_publish_exam" and all(q["review_status"] == "verified" for q in args["p_questions"])
    assert "Citer deux topologies." in args["p_questions"][1]["search_text"]
    assert publish_approved(workspace, dry_run=True, progress=lambda m: None)["published"][0]["dry_run"] is True


def test_search_text_covers_parts_options_and_tables(approved):
    _, b = approved
    q3 = b["questions"][2]
    t = search_text(q3)
    assert "Study the table" in t and "Prove that the loop" in t and "time" in t
