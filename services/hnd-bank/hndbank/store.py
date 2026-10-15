"""Where approved questions are read from: Supabase in production, or the local workspace (for previews and tests).

Both give the renderer the same shapes: a paper {"exam", "questions", "assets"} and a list of {"question", "exam", "assets"},
with asset images fetched by their stable path.

Supabase environment (server/admin only, never in the app):
    SUPABASE_URL         https://<project>.supabase.co
    SUPABASE_SECRET_KEY  sb_secret_... (or the legacy service_role key)
    HND_BUCKET           storage bucket, default "hnd" (created by supabase/migrations/0008_hnd_bank.sql)
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import quote

import httpx


class StoreError(Exception):
    def __init__(self, message: str, status: int = 503):
        super().__init__(message)
        self.status = status


class Bank(Protocol):
    def get_exam(self, exam_id: str) -> dict[str, Any] | None: ...
    def get_questions(self, ids: list[str]) -> list[dict[str, Any]]: ...
    def asset_bytes(self, path: str) -> bytes | None: ...


# ----------------------------------------------------------------------------------------------------- Supabase


class Supabase:
    def __init__(self, url: str | None = None, key: str | None = None, bucket: str | None = None, client: httpx.Client | None = None):
        url = (url or os.environ.get("SUPABASE_URL") or "").strip().rstrip("/")
        key = (key or os.environ.get("SUPABASE_SECRET_KEY") or os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
        if not url or not key:
            raise StoreError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see services/hnd-bank/.env.example).")
        # The secret key only travels over HTTPS (plain http only for a database on this machine).
        if not re.match(r"^https://", url, re.I) and not re.match(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$", url, re.I):
            raise StoreError("SUPABASE_URL must start with https://")
        self.url, self.key = url, key
        self.bucket = bucket or os.environ.get("HND_BUCKET", "hnd")
        self.client = client or httpx.Client(timeout=60)

    def _headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        h = {"apikey": self.key}
        # New sb_secret_ keys go in `apikey`; the older JWT service_role key is also sent as a bearer token.
        if self.key.startswith("eyJ"):
            h["authorization"] = f"Bearer {self.key}"
        return {**h, **(extra or {})}

    def rpc(self, name: str, args: dict[str, Any]) -> Any:
        try:
            r = self.client.post(f"{self.url}/rest/v1/rpc/{name}", json=args, headers=self._headers({"content-type": "application/json"}))
        except httpx.HTTPError as e:
            raise StoreError(f"the database could not be reached ({type(e).__name__})") from e
        if r.status_code >= 400:
            raise StoreError(f"database function {name} failed ({r.status_code}): {r.text[:300]}", 503 if r.status_code >= 500 else 400)
        return r.json() if r.content else None

    def upload(self, path: str, data: bytes, content_type: str) -> None:
        url = f"{self.url}/storage/v1/object/{self.bucket}/{quote(path)}"
        try:
            r = self.client.post(url, content=data, headers=self._headers({"content-type": content_type, "x-upsert": "true", "cache-control": "3600"}))
        except httpx.HTTPError as e:
            raise StoreError(f"storage could not be reached ({type(e).__name__})") from e
        if r.status_code >= 400:
            raise StoreError(f"upload of {path} failed ({r.status_code}): {r.text[:300]}")

    def download(self, path: str) -> bytes | None:
        try:
            r = self.client.get(f"{self.url}/storage/v1/object/{self.bucket}/{quote(path)}", headers=self._headers())
        except httpx.HTTPError as e:
            raise StoreError(f"storage could not be reached ({type(e).__name__})") from e
        if r.status_code in (400, 404):
            return None
        if r.status_code >= 400:
            raise StoreError(f"download of {path} failed ({r.status_code})")
        return r.content

    def exists(self, path: str) -> bool:
        folder, _, name = path.rpartition("/")
        r = self.client.post(f"{self.url}/storage/v1/object/list/{self.bucket}", json={"prefix": folder, "search": name, "limit": 1},
                             headers=self._headers({"content-type": "application/json"}))
        return r.status_code == 200 and any(o.get("name") == name for o in r.json())

    def signed_url(self, path: str, expires_in: int = 900, download_name: str | None = None) -> str:
        """A real, time-limited link to a private file (Supabase Storage signed URL)."""
        r = self.client.post(f"{self.url}/storage/v1/object/sign/{self.bucket}/{quote(path)}", json={"expiresIn": expires_in},
                             headers=self._headers({"content-type": "application/json"}))
        if r.status_code >= 400:
            raise StoreError(f"could not sign {path} ({r.status_code})")
        signed = r.json().get("signedURL") or r.json().get("signedUrl")
        if not signed:
            raise StoreError("storage returned no signed URL")
        link = f"{self.url}/storage/v1{signed}" if signed.startswith("/") else signed
        if download_name:
            link += ("&" if "?" in link else "?") + "download=" + quote(download_name)
        return link


class SupabaseBank:
    def __init__(self, db: Supabase | None = None):
        self.db = db or Supabase()

    def get_exam(self, exam_id: str) -> dict[str, Any] | None:
        got = self.db.rpc("hnd_get_exam", {"p_id": exam_id})
        if not got:
            return None
        return {"exam": _exam_from_row(got["exam"]), "questions": [_question_from_row(q) for q in got["questions"]], "assets": got["assets"]}

    def get_questions(self, ids: list[str]) -> list[dict[str, Any]]:
        rows = self.db.rpc("hnd_get_questions", {"p_ids": ids}) or []
        return [{"question": _question_from_row(r["question"]), "exam": _exam_from_row(r["exam"]), "assets": r["assets"]} for r in rows]

    def asset_bytes(self, path: str) -> bytes | None:
        return self.db.download(path)


def _exam_from_row(row: dict[str, Any]) -> dict[str, Any]:
    return dict(row)


def _question_from_row(row: dict[str, Any]) -> dict[str, Any]:
    q = dict(row)
    q["text"] = q.pop("question_text", q.get("text", ""))
    return q


# ----------------------------------------------------------------------------------------------------- local workspace


class LocalBank:
    """Reads approved papers straight from the review workspace (for `hndbank render` previews and tests)."""

    def __init__(self, workspace, include_unapproved: bool = False):
        self.ws = workspace
        self.include_unapproved = include_unapproved

    def _bundles(self):
        for s in self.ws.documents():
            b = self.ws.bundle(s["document"]["id"])
            if b:
                yield s["document"]["id"], b

    def _ok(self, status: str) -> bool:
        return status == "verified" or (self.include_unapproved and status != "rejected")

    def get_exam(self, exam_id: str) -> dict[str, Any] | None:
        for _, b in self._bundles():
            ex = next((e for e in b["exams"] if e["id"] == exam_id and self._ok(e["review_status"])), None)
            if ex:
                return {"exam": ex, "questions": sorted([q for q in b["questions"] if q["exam_id"] == exam_id and self._ok(q["review_status"])], key=lambda q: q["position"]),
                        "assets": [a for a in b["assets"] if a["exam_id"] == exam_id]}
        return None

    def get_questions(self, ids: list[str]) -> list[dict[str, Any]]:
        found: dict[str, dict[str, Any]] = {}
        for _, b in self._bundles():
            exams = {e["id"]: e for e in b["exams"]}
            for q in b["questions"]:
                if q["id"] in ids and self._ok(q["review_status"]) and self._ok(exams[q["exam_id"]]["review_status"]):
                    wanted = {d["asset_id"] for d in _walk_diagrams(q)}
                    found[q["id"]] = {"question": q, "exam": exams[q["exam_id"]], "assets": [a for a in b["assets"] if a["id"] in wanted]}
        return [found[i] for i in ids if i in found]

    def asset_bytes(self, path: str) -> bytes | None:
        for doc_id, _ in self._bundles():
            f = Path(self.ws.doc_dir(doc_id)) / path
            if f.is_file():
                return f.read_bytes()
        return None


def _walk_diagrams(q: dict[str, Any]):
    yield from q.get("diagrams", [])
    for s in q.get("subquestions", []):
        yield from _walk_diagrams(s)
