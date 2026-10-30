"""The page reader: model replies are untrusted and are coerced, never trusted; Gemini over a mocked transport."""

import json

import httpx
import pytest

from hndbank.reader import GeminiReader, ReaderError, normalize_page, parse_json_reply


def test_normalize_coerces_and_flags():
    raw = {
        "page_kind": "weird",
        "header": {"year": "2023", "subject": "  Maths ", "specialty_codes": ["CET", 7, ""], "total_marks": "100"},
        "items": [
            {"path": ["5)", "(b)"], "label": "b)", "text": " Find x. ", "marks": "4", "options": [{"label": "a.", "text": "1"}, "junk"],
             "figures": [{"box_2d": [100, 50, 400, 600], "kind": "chart"}, {"box_2d": [1, 2]}], "confidence": 1.7, "question_type": "nope"},
            "not an item",
            {"label": "", "text": "orphan text"},
        ],
        "visible_question_numbers": ["5.", 6],
        "printed_page": {"current": "2", "total": 8},
    }
    page, warns = normalize_page(raw)
    assert page["page_kind"] == "continuation"
    assert page["header"]["year"] == 2023 and page["header"]["subject"] == "Maths" and page["header"]["specialty_codes"] == ["CET", "7"]
    assert page["header"]["total_marks"] == 100.0
    a = page["items"][0]
    assert a["path"] == ["5", "b"] and a["text"] == "Find x." and a["marks"] == 4.0 and a["confidence"] == 1.0
    assert a["options"] == [{"label": "a", "text": "1"}] and a["question_type"] == "mcq"
    assert a["figures"][0] == {"box": (50.0, 100.0, 600.0, 400.0), "kind": "chart", "caption": None}
    assert a["figures"][1]["box"] is None, "a figure without a usable box is kept (and flagged), never dropped silently"
    assert page["items"][1]["path"] == ["?"], "an item without numbering is kept for review"
    assert page["visible_question_numbers"] == ["5", "6"]
    assert page["printed_page"] == {"current": 2, "total": 8}
    assert any("not an object" in w for w in warns) and any("no numbering" in w for w in warns)


def test_implausible_year_is_dropped():
    page, warns = normalize_page({"header": {"year": 3023}})
    assert page["header"]["year"] is None and warns


def test_parse_json_reply():
    assert parse_json_reply('```json\n{"a": 1}\n```') == {"a": 1}
    assert parse_json_reply('{"t": "$\\int x\\,dx$ and \\sqrt{2}"}') == {"t": "$\\int x\\,dx$ and \\sqrt{2}"}
    assert parse_json_reply('{"t": "$\\underline{x}$ \\u00e9"}') == {"t": "$\\underline{x}$ é"}
    with pytest.raises(ReaderError):
        parse_json_reply("not json")
    with pytest.raises(ReaderError):
        parse_json_reply("[1, 2]")


def _reader(handler, models=("m1", "m2")):
    return GeminiReader(api_key="test-key", models=list(models), client=httpx.Client(transport=httpx.MockTransport(handler)))


def test_gemini_sends_image_prompt_and_key_in_header(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    seen = {}

    def handler(req: httpx.Request):
        seen["url"] = str(req.url)
        seen["key"] = req.headers.get("x-goog-api-key")
        body = json.loads(req.content)
        seen["parts"] = body["contents"][0]["parts"]
        seen["config"] = body["generationConfig"]
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": '{"page_kind": "blank", "items": []}'}]}}]})

    out = _reader(handler).read(b"\x89PNG", "some text", "ctx", 3)
    assert out == {"page_kind": "blank", "items": []}
    assert "m1:generateContent" in seen["url"] and "key=" not in seen["url"]
    assert seen["key"] == "test-key"
    assert seen["parts"][0]["inline_data"]["mime_type"] == "image/png"
    prompt = seen["parts"][1]["text"]
    assert "PDF page 3" in prompt and "ctx" in prompt and "some text" in prompt
    assert "NEVER answer" in prompt
    assert seen["config"]["temperature"] == 0


def test_gemini_falls_back_to_next_model_on_quota(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    tried = []

    def handler(req):
        tried.append(req.url.path.split("/")[-1])
        if "m1" in req.url.path:
            return httpx.Response(429, json={})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "{}"}]}}]})

    assert _reader(handler).read(b"x", "", "", 1) == {}
    assert tried == ["m1:generateContent", "m1:generateContent", "m2:generateContent"]


def test_gemini_rejected_key_is_not_retried(monkeypatch):
    monkeypatch.setattr("time.sleep", lambda s: None)
    count = []

    def handler(req):
        count.append(1)
        return httpx.Response(403, json={})

    with pytest.raises(ReaderError, match="rejected") as e:
        _reader(handler).read(b"x", "", "", 1)
    assert not e.value.retryable and len(count) == 1


def test_missing_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    with pytest.raises(ReaderError, match="GEMINI_API_KEY"):
        GeminiReader()
