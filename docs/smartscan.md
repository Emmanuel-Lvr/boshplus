# SmartScan: the questions of a past paper

SmartScan reads a library PDF and splits it into numbered questions (sections, parts (a), (b), marks, pages, diagrams).
Students get them in the paper reader, beside the PDF, which stays the source and is never changed.

Design: the "BoshPlus SmartScan" canvas (https://claude.ai/artifact/4Zk6qQHf6yjRpZxREbdDu8).

## What students see

The reader (`src/app/paper-reader.tsx`) has three modes:

- **Original:** the PDF, as before. It works offline and keeps its place. The bottom bar has **Extract all questions**.
- **Questions:**
  - The questions in paper order, with section headings and their instructions, section chips, marks, a page link that opens the PDF at that page, and diagrams.
  - Each question says **Checked by BoshPlus** or **Not checked yet**.
  - If pages could not be read, a banner names them ("We couldn't read pages 7 and 8… nothing was guessed").
  - A note says how many questions are waiting for a check.
- **Ask AI:** Professor Ollie on one question at a time (choose it with "Change"). There are eight actions:
  - Explain, Solve, and Hint (three hints, one at a time, then "Show the answer").
  - Break down, and Similar (three new practice questions, labelled as new).
  - Related: questions from other scanned papers, found by the database, not the AI.
  - Favourite: saved on the phone.
  - Practise: write an answer and Ollie marks it against the question. The mark is an estimate.

Other screens:

- **Question details** (`smartscan-question`): the question in full (maths drawn with KaTeX), its diagrams, "Open on page N", the four helper actions, "Practise this question", "Similar questions in N other papers", previous and next, and "Something wrong? Tell us".
- **Ask AI** (`smartscan-ask`): the same panel, opened from the details screen with the action already running.
- **Diagram viewer** (`smartscan-figure`): the original crop, never redrawn. Zoom buttons (pinch on iOS), rotate, "See it on page N", and a report for a wrong or cut-off picture.
- **Search** (`smartscan-search`):
  - Searches every scanned question of the student's level. Words match in any form ("integrate" finds "integration").
  - When opened from a paper, it has "This paper" and "All papers" tabs, each with its count.
  - Results have year filters, and a "Came up in N different years" banner.
  - With nothing typed, it shows the student's favourites.

States: never scanned, queued, reading (live progress through seven steps: analysing, text, OCR, questions, diagrams, structuring, saving), ready, some pages unread, no questions (for example a marking guide), failed (try again), no connection, Premium only, daily limit reached, and not set up yet.

## How it works

1. **The request.** A student taps Extract and the app calls `POST /api/smartscan {action: 'extract'}`. The database looks for a scan of the paper's current file (by sha256).
   - If one exists or is under way, the questions open, and that costs nothing.
   - Otherwise a scan is queued. That counts towards the daily limits: `SMARTSCAN_DAILY_PER_USER` (default 5) and `SMARTSCAN_DAILY_TOTAL` (default 200).
   - A changed PDF gets a new scan.
2. **The worker** (`services/paper-worker`, `python -m paperworker smartscan watch`) claims the document and reads it page by page. Each page is saved as soon as it is read.
   - **Typed pages** are read from the PDF's own text, with line positions. There is no OCR and no cost.
   - **Scanned pages** go through these steps:
     - Turned upright with Tesseract's orientation check.
     - Straightened and evened out with the enhanced-PDF cleaning (`enhance.py`).
     - Read by Tesseract (English and French), with each word's confidence.
     - Only when Tesseract is unsure (mean under 60) and a key is set, the AI transcribes the page image instead. The page is then marked "read by AI" and capped at 75%.
   - **Diagrams and tables** are found and cropped exactly as printed:
     - On typed pages, from images and vector drawings.
     - On scans, from large regions of ink that are not words.
     - The crops go to the private bucket under `smartscan/<doc>/`, with a small picture of each page for the admin's comparison.
   - A page that fails for a passing reason (network, a Tesseract crash) is retried on its own, up to 3 times. Other failures are final, and nothing is guessed.
3. **Finding the questions** (`paperworker/structure.py`). Gemini gets every line tagged `[p3 L12]` plus the figures, and returns sections, questions, parts, marks, start and end lines, and figures, as JSON. The prompt's rules are: copy the wording exactly, never invent or leave out a question, keep the numbering, LaTeX for maths, and flag uncertainty. Then the worker checks the answer itself:
   - Every word of a question must be on the pages, otherwise it is flagged `not_in_source`.
   - Numbering gaps are flagged.
   - "Figure 2" without a figure is flagged `missing_figure`.
   - Missing marks are flagged.
   - Confidence comes from how well the page was read and how well the question matches it.
4. **Saving** (`ss_doc_put`). Questions under 70%, or with a serious flag, are **held back** (status `review`) and never shown to students until an admin checks them. The rest are shown as "Not checked yet". Questions an admin checked or corrected are kept when the paper is read again.

**Access.**
- Students never touch these tables. Our server calls them with the secret key, only for published papers of the student's own path.
- A Premium paper's questions need Premium, checked in our database.
- Diagram links are signed for a few minutes. Storage paths never reach the app.
- Ask AI uses the question as stored on the server, never text the app sends.

## Admin review

Open it from Moderation, then "SmartScan questions", then "Open SmartScan review" (`smartscan-admin`). It is for `ADMIN_USER_IDS` only. On a wide screen (web or tablet) it shows three columns:

- **Papers**, with their status:
  - in progress, to check (held plus reported), ready, some pages unread (with "Retry failed pages"), or failed.
  - Below that, **Scan a library paper**, which queues any published or still-in-review paper with no daily limit.
- **The original page**, with the question highlighted, and the OCR confidence or "read by AI".
- **The extracted question**, to edit:
  - number, section, marks, text (LaTeX), whether the maths is drawn, and parts.
  - a preview for students, the flags in plain words, the confidence (90+ High, 70–89 Medium, under 70 Needs review), and the diagrams.
  - **Save and mark checked**, **Save**, **Re-read page N**, **Not a question** (hidden, and stays hidden), and next/previous.

On a phone it is the same, one column at a time. "Read the whole paper again" starts a document from scratch and keeps checked and corrected questions.

Student reports ("Something wrong? Tell us") put the question at the top of the review with a count. The question stays shown until someone looks at it. Checking it clears the reports.

## Setting it up

1. **Database:** run `supabase/setup-all.sql` again. It adds `0020_smartscan.sql` and `0021_smartscan_images.sql` (the private bucket also accepts the PNG and JPEG pictures SmartScan saves; without it every page fails to save). `npm run check:setup` then lists 0020.
2. **Server:** nothing new is required (`GEMINI_API_KEY`, `SUPABASE_*` and `ADMIN_USER_IDS` are already there). Optionally set `SMARTSCAN_DAILY_PER_USER` and `SMARTSCAN_DAILY_TOTAL`. Redeploy so the new routes are live.
3. **Worker:** on a machine with Tesseract (the `Dockerfile` installs it, with English and French):
   - Put `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `GEMINI_API_KEY` in its environment, or in `.env.local`.
   - Run `python -m paperworker smartscan watch`. It looks for new requests every minute; `run` works through the queue once.
   - Optional settings: `SMARTSCAN_OCR` (auto | tesseract | vision), `SMARTSCAN_VISION_BELOW` (60) and `SMARTSCAN_MODEL`.
   - Without a Gemini key, pages are still read and kept, and the document waits (it says so in the admin list).
4. **Try one file locally first:** `python -m paperworker smartscan file paper.pdf out/` writes `out/smartscan.json` and the crops. Nothing is stored anywhere.

## Cost

- PyMuPDF, Tesseract, OpenCV and Postgres search are free.
- The only paid part is Gemini:
  - one request per paper to find its questions (the whole paper's text);
  - one per page Tesseract cannot read;
  - one per Ask AI action.
- A paper is read once for everyone, typed pages never go through OCR, and a failed page is retried alone.
- The per-student and total daily limits cap the worst case. Ask AI shares the AI routes' global daily budget and has its own limit: 10 a minute, 60 a day per student.

## Not done yet

- **Seen on a phone:** the screens are tested with Jest, and the SQL and the worker with synthetic documents. The flow has not been run on a phone against the hosted database.
- **Semantic search with embeddings:** search is Postgres full-text, with stemming, so different forms of a word match but not different words with the same meaning. pgvector embeddings would need an embedding call per question.
- **Mathpix (or similar maths OCR):** not used, because it is paid. Maths on typed pages comes from the PDF text (superscripts are marked `^`). On scans, maths comes from Tesseract or the AI transcription. Questions with unreadable symbols are flagged for review.
- **Handwriting:** Tesseract reads print. Handwritten pages usually fall below 60 and go to the AI, marked as such and held when unsure.
- **Cropping a missing diagram by hand in the admin screen:** not built. "Re-read page" runs the detection again.
- **Uploading PDFs from the admin screen:** papers still come in with the import tool (`scripts/papers/import.mjs`). The admin screen queues any library paper.
- **French wording of the new screens:** written in English, like the reader they extend.
