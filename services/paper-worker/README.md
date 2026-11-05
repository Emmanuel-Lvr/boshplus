# BoshPlus paper worker

Makes a clearer, branded copy of every past paper in the library (`supabase/migrations/0014`, bucket `boshplus-papers`)
and serves it to students instead of the original, once it has passed validation (`supabase/migrations/0015`).
Originals are never changed or deleted; copies go under `enhanced/v<pipeline>/<level>/<subject>/<year>/`.

```bash
cd services/paper-worker
python3.13 -m venv .venv && .venv/bin/pip install --only-binary=:all: -r requirements-dev.txt
.venv/bin/python -m paperworker file in.pdf out.pdf          # one local file, nothing sent anywhere (also writes out.json, out.png)
.venv/bin/python -m paperworker inventory                    # the whole collection -> work/inventory/inventory.csv
.venv/bin/python -m paperworker enqueue                      # queue every paper not processed by this pipeline version
.venv/bin/python -m paperworker run                          # work through the queue, then stop
.venv/bin/python -m paperworker watch                        # keep working (a server); new uploads are queued by the database
.venv/bin/python -m paperworker status                       # counts, progress by level and subject, errors
.venv/bin/python -m paperworker retry [pp_...]               # failed / needs_review back in the queue
.venv/bin/python -I -m pytest -q tests                       # tests (synthetic documents only)
```

Keys: `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `../../.env.local` (or the environment). The secret key stays on the
machine that runs the worker; it is never printed. The owner also sees progress, and can retry, on the app's Moderation
page (`/api/papers-admin`, `ADMIN_USER_IDS` only).

## What it does to a paper

1. **Classifies** each page: digital (real text, vectors), scanned (a picture of a page, with or without an OCR layer), or
   mixed. Damaged files (not a PDF, password, no pages, over 300 pages, already made by this worker) fail for good.
2. **Digital pages** are kept exactly: the page itself is placed on the new page (vectors and selectable text untouched),
   above the watermark.
3. **Scanned pages** are rendered at their own resolution (150 to 300 dpi; a 216-dpi phone scan is not enlarged), then:
   straightened when crooked by 0.3 to 5 degrees; the paper evened out (shadows, yellowing, grey cast removed by dividing by
   the paper's own brightness); faint print darkened only when it is faint; isolated 1-2 pixel specks away from print removed.
   No sharpening, no black-and-white thresholding, no blur, so thin lines, dots, superscripts and symbols stay.
4. **OCR** (Tesseract, English and French) puts the words on the page as an invisible, searchable layer over the scan.
   Nothing visible comes from OCR, so a misread word can never change the paper. Confidence is recorded per page.
5. **Watermark:** the official logo (`assets/boshplus-logo.png`, identical to `website/public/logo.png`; a test checks it),
   10% opacity, turned 40 degrees, centred, proportions kept. On scans it is blended like ink on paper (multiply), so print
   stays exactly as dark; on digital pages it sits under the content.
6. **Footer:** "BoshPlus | Smart Exam Preparation" and "Page X of Y" in a 22-point band at the bottom. The original page is
   scaled about 3% to make room, so nothing on it (its own page numbers, edge content) is covered or cut. Page sizes and
   orientation stay the same.
7. **LaTeX** (`paperworker/latex.py`, `latex/`): a typeset copy, with the same branding, made ONLY from a structured copy of
   the paper that someone verified line by line against the original (`verifiedLineByLine: true`). Templates exist for
   GCE O Level, GCE A Level, HND and BTS. The typeset copy is checked again (every word and number of every question, the
   footer on every page). No paper in the library has such a verified copy yet, so every paper uses its enhanced original.

## Validation (before anything is served)

Structural: opens; same page count, sizes and order; not empty; text extracts; the footer with the right numbering and a
visible watermark on every page; a sensible size. Content: digital pages keep 98% or more of their words (in practice all);
scanned pages keep 97% or more of the source's print and add no more than 15% (compared after the same straightening,
ignoring the page edges), and every output page must look like its source (print-layout correlation 0.80 or more).
Anything below a threshold makes the job `needs_review`: the original keeps being served and the reasons are in the report
(`work/reports/<paper>.json`, with a side-by-side preview `work/reports/<paper>.png`).

## Jobs

One job per (paper, source file, pipeline version). A new or changed paper is queued by a database trigger; `enqueue`
queues everything for a new pipeline version. Workers lease jobs (several can run at once), retry network and server
errors 3 times with growing waits, and give up for good on damaged files. A completed job switches the paper to the new
copy only if the paper still has the file the job was made from; its version goes up, so phones that downloaded the
paper are offered the new copy (the app checks size and MD5 before replacing anything on the phone).

To change the processing rules: raise `PIPELINE_VERSION` in `paperworker/build.py`, then `enqueue` and `run`. New copies go
to `enhanced/v<new>/`; each paper switches to its new copy only once that copy is validated.

## SmartScan (the questions of a paper)

```bash
.venv/bin/python -m paperworker smartscan file in.pdf out/       # one local file: out/smartscan.json and the crops
.venv/bin/python -m paperworker smartscan run                    # read every paper students asked for, then stop
.venv/bin/python -m paperworker smartscan watch                  # keep reading as requests come in (a server)
```

Reads each page the cheapest reliable way (the PDF's own text; Tesseract on scans; the AI only for a page Tesseract cannot
read), crops diagrams and tables as printed, then asks Gemini (`GEMINI_API_KEY`) for the questions and checks every one
against the page text (`paperworker/structure.py`). Pages are saved one by one, so a failed page is retried on its own.
Nothing is guessed: unreadable pages stay unread, unsure questions are held for review. See `docs/smartscan.md`.

