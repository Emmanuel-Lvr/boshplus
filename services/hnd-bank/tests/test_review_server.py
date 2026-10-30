"""The local review website: token-protected changes, upload, approval through HTTP. SYNTHETIC data only."""

import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

import hndbank.review_server as rs

from conftest import FakeReader


@pytest.fixture
def site(workspace, monkeypatch):
    started = []

    def fake_job(ws, doc_id, force=False):
        started.append(doc_id)
        ws.process(doc_id, FakeReader(), force=force)
        return True

    monkeypatch.setattr(rs, "_start_job", fake_job)
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), rs.make_handler(workspace, "tok", "tester"))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}", started
    httpd.shutdown()


def call(url, method="GET", body=None, headers=None):
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers


def test_review_flow(site, synthetic_pdf):
    base, started = site
    status, html, headers = call(base + "/")
    assert status == 200 and b'const TOKEN="tok"' in html and headers["x-frame-options"] == "DENY"
    pdf = synthetic_pdf.read_bytes()
    assert call(base + "/api/upload", "POST", pdf, {"x-filename": "a.pdf"})[0] == 403, "no token, no change"
    assert call(base + "/api/upload", "POST", b"hello", {"x-filename": "a.pdf", "x-review-token": "tok"})[0] == 400
    status, body, _ = call(base + "/api/upload", "POST", pdf, {"x-filename": "SYNTHETIC%20HND%202099.pdf", "x-review-token": "tok"})
    doc = json.loads(body)["document"]
    assert status == 200 and started == [doc["id"]]
    docs = json.loads(call(base + "/api/docs")[1])
    assert docs[0]["questions"] == 5 and docs[0]["status"] == "needs_review"
    detail = json.loads(call(base + f"/api/doc/{doc['id']}")[1])
    eid = detail["bundle"]["exams"][1]["id"]
    assert call(base + f"/api/doc/{doc['id']}/page/1.png")[0] == 200
    preview = call(base + f"/api/doc/{doc['id']}/preview/{eid}.pdf")
    assert preview[0] == 200 and preview[1].startswith(b"%PDF")
    status, body, _ = call(base + f"/api/doc/{doc['id']}/exam/{eid}/status", "POST", json.dumps({"status": "verified"}).encode(),
                           {"x-review-token": "tok", "content-type": "application/json"})
    assert status == 200 and json.loads(body)["approved_by"] == "tester"
    exported = json.loads(call(base + "/api/export")[1])
    assert [e["id"] for e in exported["exams"]] == [eid]
    flat = json.loads(call(base + "/api/export-flat")[1])
    assert flat[0]["exam_year"] == 2099 and flat[0]["question_text"] == "Définir un réseau."
    assert call(base + "/api/doc/doc_../../etc")[0] == 404


def test_review_site_refuses_other_hosts(workspace):
    with pytest.raises(SystemExit):
        rs.serve_review(workspace, host="0.0.0.0")
