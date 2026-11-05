"""Command line. Run from services/paper-worker with its own Python:

    .venv/bin/python -m paperworker inventory [--local DIR ...] [--shallow]   full inventory -> work/inventory/
    .venv/bin/python -m paperworker enqueue                                   queue every paper not yet processed
    .venv/bin/python -m paperworker run [--batch 3] [--max N] [--no-ocr]       work through the queue
    .venv/bin/python -m paperworker watch [--every 300]                       keep working: new uploads are queued by the database
    .venv/bin/python -m paperworker status                                    where processing stands
    .venv/bin/python -m paperworker retry [PAPER_ID]                          failed / needs_review back in the queue
    .venv/bin/python -m paperworker file IN.pdf OUT.pdf [--language fr]        one local file, nothing sent anywhere
    .venv/bin/python -m paperworker smartscan run [--max N]                   SmartScan: read the papers students asked for
    .venv/bin/python -m paperworker smartscan watch [--every 60]              SmartScan: keep reading as requests come in
    .venv/bin/python -m paperworker smartscan file IN.pdf OUTDIR [--language fr]  SmartScan on one local file (AI key used if set)

Keys come from ../../.env.local (SUPABASE_URL, SUPABASE_SECRET_KEY, and GEMINI_API_KEY for SmartScan) or the environment;
they are never printed.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "work"


def _env() -> dict[str, str]:
    from .supa import read_env

    return read_env(ROOT.parents[1] / ".env.local")


def _db():
    from .supa import Supabase

    return Supabase.from_env(_env())


def _structurer(env: dict[str, str]):
    """Gemini when a key is set; otherwise None (pages are still read, questions wait for a key)."""
    from .structure import GeminiStructurer

    return GeminiStructurer.from_env(env) if (env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY")) else None


def _smartscan(a) -> int:
    from .smartscan import Settings, read_file, run

    env = _env()
    settings, structurer = Settings.from_env(env), _structurer(env)
    if a.action == "file":
        out = read_file(a.src.read_bytes(), a.language, a.out, structurer, settings, {"title": a.src.stem})
        (a.out / "smartscan.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
        found = len(out.get("questions") or [])
        print(f"{len(out['pages'])} pages read, {found} questions -> {a.out / 'smartscan.json'}" + ("" if structurer else " (no GEMINI_API_KEY: questions not found)"))
        for p in out["problems"]:
            print(f"  - {p}")
        return 0
    if structurer is None:
        print("note: no GEMINI_API_KEY, so pages are read but questions cannot be found yet")
    db = _db()
    if a.action == "run":
        outcomes = run(db, structurer, settings, max_docs=a.max)
        print(f"done: {len(outcomes)} papers" if outcomes else "nothing waiting for SmartScan")
        return 0
    import time

    from .supa import SupabaseError

    print(f"SmartScan: watching for requests every {a.every} s (Ctrl-C to stop)")
    while True:
        try:
            run(db, structurer, settings)
        except SupabaseError as exc:
            print(f"queue not reachable: {exc}")
        time.sleep(max(15, a.every))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="paperworker", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    inv = sub.add_parser("inventory")
    inv.add_argument("--local", action="append", default=[], type=Path)
    inv.add_argument("--shallow", action="store_true", help="do not download and inspect each file")
    sub.add_parser("enqueue")
    run = sub.add_parser("run")
    run.add_argument("--batch", type=int, default=3)
    run.add_argument("--max", type=int, default=None)
    run.add_argument("--no-ocr", action="store_true")
    watch = sub.add_parser("watch")
    watch.add_argument("--every", type=int, default=300, help="seconds between looks at the queue")
    watch.add_argument("--no-ocr", action="store_true")
    sub.add_parser("status")
    rt = sub.add_parser("retry")
    rt.add_argument("paper", nargs="?")
    one = sub.add_parser("file")
    one.add_argument("src", type=Path)
    one.add_argument("out", type=Path)
    one.add_argument("--language", default="en")
    one.add_argument("--no-ocr", action="store_true")
    ss = sub.add_parser("smartscan").add_subparsers(dest="action", required=True)
    ss_run = ss.add_parser("run")
    ss_run.add_argument("--max", type=int, default=None)
    ss_watch = ss.add_parser("watch")
    ss_watch.add_argument("--every", type=int, default=60, help="seconds between looks at the queue")
    ss_file = ss.add_parser("file")
    ss_file.add_argument("src", type=Path)
    ss_file.add_argument("out", type=Path)
    ss_file.add_argument("--language", default="en")
    a = ap.parse_args(argv)

    if a.cmd == "smartscan":
        return _smartscan(a)

    if a.cmd == "file":
        from .build import process_pdf
        from .preview import contact_sheet

        data = a.src.read_bytes()
        r = process_pdf(data, {"title": a.src.stem, "language": a.language}, ocr=not a.no_ocr)
        a.out.write_bytes(r.pdf)
        a.out.with_suffix(".json").write_text(json.dumps(r.report, indent=2))
        contact_sheet(data, r.pdf, a.out.with_suffix(".png"))
        print(f"{r.status} ({r.classification}, OCR {r.ocr_status}): {a.out}")
        for p in r.problems:
            print(f"  - {p}")
        return 0 if r.status == "completed" else 1

    db = _db()
    if a.cmd == "inventory":
        from .inventory import build, write

        rows = build(db, a.local, deep=not a.shallow)
        csv_path, _ = write(rows, WORK / "inventory")
        print(f"{len(rows)} rows -> {csv_path}")
        return 0
    if a.cmd == "enqueue":
        from .build import PIPELINE_VERSION

        print(f"{db.rpc('paper_jobs_enqueue', {'p_version': PIPELINE_VERSION, 'p_paper': None})} papers queued for pipeline v{PIPELINE_VERSION}")
        return 0
    if a.cmd == "run":
        from .jobs import run as run_jobs

        outcomes = run_jobs(db, WORK, batch=a.batch, max_jobs=a.max, ocr=not a.no_ocr)
        counts: dict[str, int] = {}
        for o in outcomes:
            counts[o.status] = counts.get(o.status, 0) + 1
        print(f"done: {len(outcomes)} jobs {counts}" if outcomes else "nothing in the queue")
        return 0
    if a.cmd == "watch":
        import time

        from .jobs import run as run_jobs
        from .supa import SupabaseError

        print(f"watching the queue every {a.every} s (Ctrl-C to stop)")
        while True:
            try:
                run_jobs(db, WORK, ocr=not a.no_ocr)
            except SupabaseError as exc:  # Supabase unreachable for a while: try again at the next look
                print(f"queue not reachable: {exc}")
            time.sleep(max(30, a.every))
    if a.cmd == "status":
        print(json.dumps(db.rpc("paper_processing_summary", {}), indent=2))
        return 0
    if a.cmd == "retry":
        print(f"{db.rpc('paper_jobs_retry', {'p_paper': a.paper})} jobs back in the queue")
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
