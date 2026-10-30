"""The PDF service: a small HTTP server the BoshPlus server (src/app/api/hnd+api.ts) calls to make a student PDF.

It is NOT called by the app directly. The BoshPlus server checks the student's login and Premium first, then calls:

    POST /v1/render
        headers: x-hnd-service-key: <HND_SERVICE_SECRET>
        body:    {"userId": "user_...", "request": {"kind": "original", "examId": "..."}
                                                 | {"kind": "compilation"|"selection", "questionIds": [...], "title": "..."}}
        200:     {"url": "<signed link, valid HND_LINK_SECONDS>", "expiresAt": ISO, "pages": n, "questions": n, "filename": "...", "cached": bool}
        4xx/5xx: {"error": code, "message": "safe to show", "details"?: {...}}
    GET /healthz  -> {"ok": true}

The same request on the same version of the papers returns the same stored file (made once, then only re-signed).

Environment: HND_SERVICE_SECRET (required, long random), SUPABASE_URL, SUPABASE_SECRET_KEY, HND_BUCKET (default hnd),
HND_LINK_SECONDS (default 900), PORT (default 8790).
"""

from __future__ import annotations

import hmac
import json
import os
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from .render import RenderError, RenderRequest, cache_key, load, render_pdf
from .store import StoreError, Supabase, SupabaseBank

MAX_BODY = 64 * 1024


def handle_render(body: Any, db: Supabase, bank: SupabaseBank | None = None, link_seconds: int | None = None) -> tuple[int, dict[str, Any]]:
    """The whole job, without HTTP: returns (status, json). Never raises."""
    bank = bank or SupabaseBank(db)
    link_seconds = link_seconds or int(os.environ.get("HND_LINK_SECONDS", "900"))
    try:
        if not isinstance(body, dict) or not isinstance(body.get("userId"), str) or not 4 <= len(body["userId"]) <= 128:
            raise RenderError("bad_request", "userId and request are required.")
        req = RenderRequest.from_json(body.get("request"))
        loaded = load(req, bank)
        key = cache_key(req, loaded["exams"])
        path = f"generated/{key[:2]}/{key}.pdf"
        known = db.rpc("hnd_pdf_get", {"p_id": key})
        cached = bool(known) and db.exists(known["path"])
        if cached:
            meta = {"pages": known.get("pages"), "questions": len(req.question_ids) or None, "filename": None}
            path = known["path"]
        else:
            pdf, meta = render_pdf(req, bank, loaded)
            db.upload(path, pdf, "application/pdf")
            db.rpc("hnd_pdf_put", {"p_id": key, "p_user": body["userId"], "p_kind": req.kind, "p_request": req.to_json(), "p_path": path, "p_pages": meta["pages"]})
        filename = meta.get("filename") or "BoshPlus-HND-questions.pdf"
        url = db.signed_url(path, link_seconds, download_name=filename)
        expires = (datetime.now(timezone.utc) + timedelta(seconds=link_seconds)).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        if cached:
            # A cached file is still recorded for this student (who asked for what), without making it again.
            db.rpc("hnd_pdf_put", {"p_id": key, "p_user": body["userId"], "p_kind": req.kind, "p_request": req.to_json(), "p_path": path, "p_pages": meta.get("pages")})
        return 200, {"url": url, "expiresAt": expires, "pages": meta.get("pages"), "questions": meta.get("questions"), "filename": filename,
                     "cached": cached, "warnings": meta.get("warnings", [])}
    except RenderError as e:
        out = {"error": e.code, "message": str(e)}
        if e.details:
            out["details"] = e.details
        return e.status, out
    except StoreError as e:
        print(f"[hnd-service] storage/database: {e}", flush=True)
        return 503, {"error": "unavailable", "message": "The question bank is not reachable just now. Please try again."}
    except Exception as e:  # noqa: BLE001
        print(f"[hnd-service] render failed: {type(e).__name__}: {e}", flush=True)
        return 500, {"error": "server", "message": "The PDF could not be made. Please try again."}


def make_handler(secret: str, db_factory=Supabase):
    class Handler(BaseHTTPRequestHandler):
        server_version = "hnd-bank"

        def _json(self, status: int, value: dict[str, Any]) -> None:
            data = json.dumps(value).encode()
            self.send_response(status)
            self.send_header("content-type", "application/json")
            self.send_header("cache-control", "no-store")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, fmt, *args):  # no request bodies or keys in logs
            print(f"[hnd-service] {self.address_string()} {fmt % args}", flush=True)

        def do_GET(self):
            if self.path == "/healthz":
                return self._json(200, {"ok": True})
            return self._json(404, {"error": "not_found", "message": "Not found."})

        def do_POST(self):
            if self.path != "/v1/render":
                return self._json(404, {"error": "not_found", "message": "Not found."})
            given = self.headers.get("x-hnd-service-key", "")
            if not secret or not hmac.compare_digest(given.encode(), secret.encode()):
                return self._json(401, {"error": "unauthorized", "message": "Not allowed."})
            length = int(self.headers.get("content-length") or 0)
            if length <= 0 or length > MAX_BODY:
                return self._json(413 if length > MAX_BODY else 400, {"error": "bad_request", "message": "The request body is missing or too large."})
            try:
                body = json.loads(self.rfile.read(length))
            except (json.JSONDecodeError, UnicodeDecodeError):
                return self._json(400, {"error": "bad_request", "message": "The request is not valid JSON."})
            try:
                db = db_factory()
            except StoreError as e:
                print(f"[hnd-service] not configured: {e}", flush=True)
                return self._json(503, {"error": "not_configured", "message": "The question bank is not set up on the server."})
            status, out = handle_render(body, db)
            return self._json(status, out)

    return Handler


def serve(host: str = "0.0.0.0", port: int = 8790) -> None:
    secret = os.environ.get("HND_SERVICE_SECRET", "")
    if len(secret) < 32:
        raise SystemExit("HND_SERVICE_SECRET must be set to a random value of at least 32 characters (see .env.example).")
    httpd = ThreadingHTTPServer((host, port), make_handler(secret))
    print(f"[hnd-service] listening on http://{host}:{port}", flush=True)
    httpd.serve_forever()
