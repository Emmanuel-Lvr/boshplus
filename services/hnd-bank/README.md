# HND past questions: extraction, review and student PDFs

This folder is the BoshPlus HND question bank tooling. It reads scanned HND papers, lets an admin check every paper against the scan, publishes approved papers to Supabase, and makes student PDFs.

```
 scanned PDF ──► page images ──► AI page reader (Gemini) ──► assembler ──► QA checks ──► review website ──► publish
   (admin)        (PyMuPDF)       transcribes, never answers   papers, parts,   errors block     compare with      Supabase DB
                                  (+ text layer / Tesseract)   pages joined     approval         scan, correct,    + Storage
                                                                                                  approve/reject
 app ──► /api/hnd (Clerk login, Premium check) ──► PDF service (`hndbank serve`, ReportLab) ──► signed Storage link
```

It reuses what BoshPlus already runs: Clerk for logins, Supabase Postgres + Storage for data (`supabase/migrations/0008_hnd_bank.sql`), the Expo server routes for the app (`src/app/api/hnd+api.ts`), the existing Premium table, and the same Gemini key. Python (PyMuPDF + ReportLab) is used only where the work happens: reading PDFs and typesetting PDFs.

## Setup (once)

```bash
cd services/hnd-bank
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env        # optional: GEMINI_API_KEY / SUPABASE_* are also read from the app's .env.local
```

1. **Database**: paste `supabase/migrations/0008_hnd_bank.sql` (or the whole `supabase/setup-all.sql`) into the Supabase SQL editor and run it. It creates the tables, functions and the private `hnd` storage bucket. `npm run check:setup` (repo root) confirms it.
2. **Keys** (yours, never in the app): `GEMINI_API_KEY` (reading pages), `SUPABASE_URL` + `SUPABASE_SECRET_KEY` (publishing, PDF service), `HND_SERVICE_SECRET` (shared by the PDF service and the BoshPlus server; make one with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`).
3. Optional: `brew install tesseract tesseract-lang` adds a local OCR reading that QA uses as a second count of question numbers.

## Processing new PDFs

```bash
.venv/bin/python -m hndbank review              # opens http://127.0.0.1:8765 : upload, compare, correct, approve
# or from the command line:
.venv/bin/python -m hndbank ingest "~/Downloads/hnd questions"      # every PDF in the folder (2 at a time)
.venv/bin/python -m hndbank status
.venv/bin/python -m hndbank retry all-failed                        # re-reads only the pages that failed
.venv/bin/python -m hndbank report <doc_id>                         # pages, questions, warnings, failed pages, what needs review
```

* A PDF's id is the SHA-256 of its bytes: uploading the same file again (even renamed) is the same document, and every question id is derived from the file and the printed numbering, so retries and re-runs **update** records, never duplicate them.
* One PDF may hold many papers (the compilations do): a new paper starts at each paper header.
* Statuses: `pending` → `processing` → `needs_review` → `verified` (all papers approved or rejected), or `failed` (with the reason; retry it).
* Each page reading is cached in `work/documents/<doc_id>/pages/<n>.json`; a retry reads only failed pages.

### Reviewing (the important part)

In the review website pick a document, then a paper. The scan is on the left, the extraction on the right. QA issues are listed at the top:

* **errors** block approval: missing question text, question numbers printed on the page but not extracted, duplicate ids, missing source page, missing figure file, unknown year/subject, failed pages.
* **warnings** need a look: numbering gaps, low reader confidence, `[unreadable]` parts, marks that do not add up to a printed total, a part split from its question, a paper that looks like one already approved from another PDF (overlapping compilations: approve one copy, reject the other; nothing is ever deleted automatically).

Fix a question with **Edit** (its JSON; id, paper and position are locked) and paper details with **Edit paper details**. Every change is written to `edits.jsonl` (who, when, before, after). **Preview student PDF** shows exactly what students will download. Then **Approve**, or **Reject** with a note. "Approve despite errors" needs a note and is recorded.

Then **Publish approved** (or `.venv/bin/python -m hndbank publish`, `--dry-run` first): the source PDF and figure crops go to the `hnd` bucket, and each approved paper is written in one transaction (`hnd_publish_exam`), replacing its previous version. Only `verified` papers can be published; the database refuses anything else.

Export: `hndbank export approved.json` (normalized bundle) or `--flat` (one self-contained record per question). Check any bundle with `hndbank validate file.json`.

## The JSON format

`hndbank/schema/hnd-bank.v1.schema.json` (JSON Schema 2020-12, `schema_version` 1.x). A bundle has `documents`, `exams` (paper metadata once), `questions` (each with nested `subquestions` in printed order, `options`, `tables`, `diagrams` → asset ids, `formulas`, source file and pages, confidence, review status and flags) and `assets` (figure crops by stable path). Unknown scalars are `null`, empty collections `[]`, maths is LaTeX in `$…$`/`$$…$$`. `samples/hnd-bank.sample.json` is a **synthetic** example (`"synthetic": true`, never published).

## Student PDFs

The app calls `POST /api/hnd` with `{kind:'original', examId}` or `{kind:'compilation'|'selection', questionIds, title?}`. The BoshPlus server checks the Clerk login and Premium (from the database; set `HND_PDF_REQUIRES_PREMIUM=false` to open downloads to everyone), then asks the PDF service, which:

1. fetches the approved records (refuses missing or unapproved ones, naming them),
2. typesets them with a fixed ReportLab template (no AI rewriting; maths via ziamath; figures from the scan crops; page numbers; questions kept together where possible),
3. stores the file once per request and paper version (`generated/…` in the bucket),
4. returns a signed link valid for `HND_LINK_SECONDS` (15 minutes by default).

* **original**: the paper's order, instructions, sections, marks and figures, with a note that it is re-typeset from the scan (not a facsimile).
* **compilation**: grouped by source paper; every question says which year, paper and question it is. Marked "NOT AN OFFICIAL EXAMINATION PAPER" on page 1 and in every footer.
* **selection**: the chosen order, each with its source, same marking.

Preview locally: `hndbank render request.json out.pdf` (request = the same JSON as above, from the local approved bundle).

### Hosting the PDF service

`Dockerfile` runs `python -m hndbank serve` on port 8790. Give it `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `HND_SERVICE_SECRET`. Then set on the BoshPlus server: `HND_PDF_SERVICE_URL=https://<where it runs>` and the same `HND_SERVICE_SECRET`. For local testing: `.venv/bin/python -m hndbank serve` and `HND_PDF_SERVICE_URL=http://localhost:8790`.

## Tests

```bash
cd services/hnd-bank && .venv/bin/python -m pytest -q     # pipeline, QA, reader (mocked Gemini), renderer, service, publish, review site
npm run test:db                                            # (repo root) the migration on a real in-process Postgres
npx jest src/__tests__/hnd-server.test.ts                  # the app's API route
```

Every fixture is synthetic and labelled so; no test calls a real AI or database.

## Limits to know

* The page reader is an AI model: it can misread a smudged scan. That is why nothing reaches students without an admin approving it against the scan, and why QA cross-checks numbering, counts and marks.
* Figures are cropped from the scan where the reader located them; a figure it could not locate is flagged for the reviewer, and the PDF says "see the original paper, page N" instead of inventing it.
* PDFs re-typeset the content; they do not reproduce the original page layout.
* The review website runs on the admin's own computer (127.0.0.1); it is not a hosted admin panel.
