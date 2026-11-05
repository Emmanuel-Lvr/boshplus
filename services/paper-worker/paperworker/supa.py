"""The worker's link to Supabase: database functions (supabase/migrations/0014, 0015) and the private bucket.

Uses the SECRET key (service role), so it runs only on a trusted machine or server, never in the app. Plain standard
library (urllib) with certifi's certificates, so there is nothing else to install.
"""

from __future__ import annotations

import json
import os
import ssl
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import certifi

BUCKET = "boshplus-papers"


class SupabaseError(Exception):
    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.status = status

    @property
    def retryable(self) -> bool:
        return self.status == 0 or self.status >= 500 or self.status == 429


def read_env(path: Path) -> dict[str, str]:
    """KEY=value lines (quotes allowed). The process environment wins over the file."""
    env: dict[str, str] = {}
    if path.is_file():
        for line in path.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.removeprefix("export ").split("=", 1)
            env[k.strip()] = v.strip().strip("'\"")
    env.update({k: v for k, v in os.environ.items() if k.startswith(("SUPABASE_", "PAPERS_", "SMARTSCAN_", "GEMINI_")) or k == "GOOGLE_API_KEY"})
    return env


class Supabase:
    def __init__(self, url: str, key: str, bucket: str = BUCKET, timeout: float = 120.0):
        url = url.rstrip("/")
        if not url.startswith("https://") and not url.startswith(("http://localhost", "http://127.0.0.1")):
            raise ValueError("SUPABASE_URL must be https")
        if not key:
            raise ValueError("SUPABASE_SECRET_KEY is missing")
        self.url, self.key, self.bucket, self.timeout = url, key, bucket, timeout
        self._ssl = ssl.create_default_context(cafile=certifi.where())

    @classmethod
    def from_env(cls, env: dict[str, str]) -> "Supabase":
        return cls(env.get("SUPABASE_URL", ""), env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY", ""),
                   env.get("PAPERS_BUCKET") or BUCKET)

    def _headers(self, extra: dict | None = None) -> dict:
        h = {"apikey": self.key}
        if self.key.startswith("eyJ"):
            h["authorization"] = f"Bearer {self.key}"
        return {**h, **(extra or {})}

    def _request(self, method: str, path: str, body: bytes | None = None, headers: dict | None = None) -> bytes:
        req = urllib.request.Request(self.url + path, data=body, method=method, headers=self._headers(headers))
        try:
            with urllib.request.urlopen(req, timeout=self.timeout, context=self._ssl) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            detail = e.read()[:300].decode("utf8", "replace")
            raise SupabaseError(f"{method} {path.split('?')[0]}: {e.code} {detail}", e.code) from None
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise SupabaseError(f"{method} {path.split('?')[0]}: {e}", 0) from None

    def rpc(self, fn: str, args: dict):
        raw = self._request("POST", f"/rest/v1/rpc/{fn}", json.dumps(args).encode(), {"content-type": "application/json"})
        return json.loads(raw) if raw else None

    @staticmethod
    def _quote(path: str) -> str:
        return "/".join(urllib.parse.quote(part) for part in path.split("/"))

    def download(self, path: str) -> bytes:
        return self._request("GET", f"/storage/v1/object/{self.bucket}/{self._quote(path)}")

    def upload(self, path: str, data: bytes, content_type: str = "application/pdf") -> None:
        self._request("POST", f"/storage/v1/object/{self.bucket}/{self._quote(path)}", data,
                      {"content-type": content_type, "x-upsert": "true", "cache-control": "max-age=31536000"})

    def remove(self, path: str) -> None:
        self._request("DELETE", f"/storage/v1/object/{self.bucket}", json.dumps({"prefixes": [path]}).encode(), {"content-type": "application/json"})

    def list(self, prefix: str = "", limit: int = 1000) -> list[dict]:
        """Every object under `prefix`, following folders and pages."""
        found: list[dict] = []
        offset = 0
        while True:
            body = json.dumps({"prefix": prefix, "limit": limit, "offset": offset, "sortBy": {"column": "name", "order": "asc"}}).encode()
            rows = json.loads(self._request("POST", f"/storage/v1/object/list/{self.bucket}", body, {"content-type": "application/json"}))
            for row in rows:
                name = f"{prefix}/{row['name']}" if prefix else row["name"]
                if row.get("id") is None:  # a folder
                    found.extend(self.list(name, limit))
                else:
                    found.append({"path": name, "bytes": (row.get("metadata") or {}).get("size"), "updated": row.get("updated_at")})
            if len(rows) < limit:
                return found
            offset += limit
