# Past-paper import tool

Puts exam PDFs into the BoshPlus past-paper library (`supabase/migrations/0014_past_papers.sql`, bucket `boshplus-papers`).
It **never publishes**: every paper it adds waits as `needs_review` until you have checked it and run `public.paper_review`.

```bash
node scripts/papers/import.mjs --manifest papers.csv --dir ./pdfs --dry-run          # check everything, send nothing
node scripts/papers/import.mjs --manifest papers.csv --dir ./pdfs --report out.json  # upload + record
node scripts/papers/import.mjs --queue                                               # what is waiting for review
npm run test:papers                                                                  # its tests (no network)
```

It reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `.env.local` and never prints them. Run it again as often as you like:
an unchanged file is not sent again, and a paper is never added twice (its id comes from what it is, and the same file can
only be in the library once).

## The manifest

A CSV (or a JSON array with the same keys). One row per PDF; the PDFs sit in the `--dir` folder, named in `file`
(a plain file name: the tool refuses paths that leave that folder). See `manifest.example.csv`.

| Column | Needed | What it is |
|---|---|---|
| `file` | yes | the PDF's file name in `--dir` |
| `path` | yes | `GCE_OL`, `GCE_AL`, `HND` or `BTS` |
| `subject_id` | GCE: yes | the app's subject id (`src/academic/subjects.ts`), e.g. `ol-math`, `al-physics` |
| `subject_name` | HND/BTS: yes | the subject as printed; GCE takes the catalogue's name when empty |
| `subject_code` | no | the code printed on the paper (e.g. `0570`); GCE takes the catalogue's code when empty and warns when they differ (the catalogue's codes are not verified) |
| `specialty_ids` | no | HND/BTS official specialty ids (`src/academic/syllabus/specialties.json`), separated by `;`. Empty = for every student of the path |
| `year` | yes | the exam year |
| `session` | no | e.g. `June`, `Resit` |
| `paper_number` | no | e.g. `1`, `2`, `3` |
| `kind` | no | `question_paper` (default), `marking_scheme`, `examiner_report`, `specimen` |
| `language` | no | `en` (default), `fr`, `bilingual` |
| `title` | no | made from the rest when empty ("GCE O Level Mathematics 2023 Paper 1") |
| `description` | no | up to 1000 characters |
| `access` | no | `premium` (default) or `free` |
| `id` | no | only to force an id (`pp_...`) when two rows would otherwise get the same one |
| `source_ref` | no | your own reference (a box number, a file in a shared drive) |

What is refused: unknown paths, subjects or specialties, a subject of another path, impossible years, files that are not
whole PDFs or are over 100 MB, the same file twice, and two rows that describe the same paper.

## Publishing (only after checking)

A paper reaches students only when all of this is true, and the database refuses anything less:
the level, the subject and the year have been checked against the paper itself, and you know you may share it
(`own`, `board` permission, `licensed`, or `public`). Then, in the Supabase SQL Editor:

```sql
select public.paper_review('pp_gceol_ol-math_2023_p1', 'publish', 'your name',
  '{"level": true, "subject": true, "year": true}', 'board', 'GCE Board letter of 2026-11-02');
select public.paper_review('pp_...', 'reject', 'your name', '{}', null, 'blurred scan');
select public.paper_withdraw('pp_...', 'asked to remove it');
```

Importing a corrected file for a published paper takes it back to review (new version); phones that have the old copy are
offered the new one.

Every imported paper is also queued for the paper worker by the database (`supabase/migrations/0015`): run
`services/paper-worker` (`python -m paperworker run`, or a hosted `watch`) to make its clearer, branded copy. Until that copy
passes validation, students get the original.

## Other sources

A source yields `{ file, row, ref }` with the manifest's column names (`sources.mjs`). `--hnd-bank <folder>` reads papers
re-typeset by the HND bank pipeline (`services/hnd-bank`): `<exam id>.pdf` made with `hndbank render` (kind `original`) next to
`<exam id>.json` holding that paper's `hnd_exams` row, plus `--specialty <official id>` because the bank's specialty codes
are not official ids. Their titles say "(re-typeset)". Like everything else they wait for review, rights included.

### The HND bank's original scans

`export-hnd-scans.py` cuts every paper approved in the HND bank out of its original scan (the scan itself, not re-typeset) and
writes a manifest for the import:

```bash
services/hnd-bank/.venv/bin/python -I scripts/papers/export-hnd-scans.py services/hnd-bank/work/library-export
node scripts/papers/import.mjs --manifest services/hnd-bank/work/library-export/manifest.csv --dir services/hnd-bank/work/library-export
```

Done on 2026-10-28: 47 papers (2020 to 2025) imported, then published by the owner as free, rights `public`.
