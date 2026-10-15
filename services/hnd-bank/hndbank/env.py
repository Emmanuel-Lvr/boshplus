"""Loads settings from services/hnd-bank/.env, then the app's .env.local (for the keys the BoshPlus server already has).

Values already in the environment win. Only KEY=VALUE lines are read; nothing is executed.
"""

from __future__ import annotations

import os
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent


def parse_env(text: str) -> dict[str, str]:
    out = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip().removeprefix("export ").strip()
        v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
            v = v[1:-1]
        if k:
            out[k] = v
    return out


def load_env(files: list[Path] | None = None) -> None:
    for f in files or [HERE / ".env", HERE.parent.parent / ".env.local"]:
        if f.is_file():
            for k, v in parse_env(f.read_text(encoding="utf-8")).items():
                if v and not os.environ.get(k):
                    os.environ[k] = v
