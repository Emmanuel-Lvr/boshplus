# BoshPlus knowledge engine: technical report

Date: 14 November 2026. Branch `feat/ollie-tutor` in `/Users/hugo/learning app-exam`; nothing is committed.

This is the backend and intelligence rebuild behind Ollie (the brief's "Professor Ori"), lessons and their notes, search
and pictures. No screen was redesigned. The only visible additions are new lesson parts (headings, lists, tables, diagrams,
credited pictures, a sources list), drawn with the existing lesson components. They appear only in generated lessons, after
you approve them.

## 1. What was built

```
                ┌──────────────────────── one-off download (scripts/knowledge) ────────────────────────┐
 seeds.json ──► ingest.mjs ──► snapshot/ (articles EN+FR, Wikidata facts, Commons pictures + credits) ──► load.mjs
 (syllabus                                                                                                 │
  topics)                                                                                                  ▼
                                                                Supabase: kb_documents · kb_chunks (full-text EN/FR)
                                                                          kb_media (+ Storage bucket kb-media) · kb_facts
                                                                          kb_diagrams · kb_lessons (versions + reviews)
                                                                                                           │
   app lessons (src/content) ──► lessons-index ──┐                                                         │
                                                  ├──► knowledge service: retrieve()  ◄────────────────────┘
                                                  │     subject + intent, rank, dedupe, number, credit, cache
                                                  │
         ┌────────────────────────────┬───────────┴──────────────┬───────────────────────────┐
         ▼                            ▼                          ▼                           ▼
  Ollie (/api/tutor)          lesson engine              /api/knowledge              Explore articles
  + open lesson's notes       (/api/knowledge-admin)     search · diagrams           (local copy first)
  + progress snapshot         → quality checks
  + cites [n], Sources list   → diagram engine
                              → owner review → export-lessons.mjs → bundled courses (offline)
```

### Services and files

| Part | Files | What it does |
|---|---|---|
| Knowledge store | `supabase/migrations/0027_knowledge.sql` | 7 server-only tables with row-level security. Full-text search in English and French (stemmed, weighted headings), at most 2 passages per article, any-word fallback. Content versioning by hash (unchanged articles are not rewritten; changed ones get version + 1). Lesson versions and the owner's review are kept. Creates the public Storage bucket `kb-media` for the pictures. |
| Downloader | `scripts/knowledge/build_seeds.py`, `seeds.json`, `ingest.mjs` | 1,651 search phrases from the syllabus topics the app already holds (20 GCE subjects). For each phrase it finds the article, then its French twin, its Wikidata facts and up to 3 pictures. Each picture's licence is checked file by file. It sends one request at a time with a pause and `maxlag`, obeys Retry-After, identifies itself in the User-Agent, and caches every answer on disk. Unsuitable articles and pictures are filtered out. |
| Loader | `scripts/knowledge/load.mjs` | Puts a snapshot into Supabase and the pictures into Storage. Safe to re-run: a second load rewrote 0 of 162 articles. |
| Knowledge service | `src/server/knowledge/` (`retrieve.ts`, `intent.ts`, `lessons-index.ts`, `context.ts`, `text.ts`, `licences.ts`, `tutor-context.ts`) | One `retrieve()` for every feature. It detects subject and intent (EN/FR, no AI call), searches the app's own lessons and then the store, and ranks them together. It drops near-duplicates, numbers the passages, keeps each credit line, and adds pictures and facts. Results are cached for 10 minutes and the same question is never asked twice at once. If the database is down, the app's lessons are still returned. |
| Ollie | `src/app/api/tutor+api.ts`, `src/lib/tutor.ts`, `src/lib/learning-snapshot.ts`, `src/app/tutor.tsx`, `src/store/{tutor,scan}.ts`, `src/lib/tutor-handoff.ts`, `src/app/lesson.tsx` | Each answer gets numbered reference passages, Wikidata facts and picture descriptions. Opened from a lesson, the chat remembers that lesson and Ollie reads its notes first. The app sends a progress snapshot: topics with unfixed mistakes and the number of finished lessons, topic names and counts only, never stored. Ollie cites `[n]` and the reply ends with a "Sources" list of what he actually cited. He is told to say when something is not from the library and never to invent sources. |
| Diagram engine | `src/server/diagrams/index.ts` | Draws SVG for function graphs, geometry, circuits (series and parallel), flowcharts, binary trees, network topologies, ER diagrams, bar charts and atoms (Z 1–20). Every description is checked first: atom shells must be the real arrangement, a voltmeter cannot be in series, a right-angle mark must be 90°, a labelled point must lie on its curve, and a decision box needs two exits. Text is escaped, and there are no scripts, links or outside references. Living structures are never drawn; they come from Commons pictures. Diagrams are kept by hash. |
| Lesson engine | `src/server/lessons/engine.ts`, `quality.ts`, `to-app.ts` | Retrieves material, then has Gemini transform it into a lesson. Each lesson has a title, introduction, objectives, prerequisites, sections (text, definitions, formulae, worked examples, tables, diagrams, pictures, check questions), applications, summary, key points, revision questions, exercises and references. Every fact carries the numbers of its sources; the AI's own explanations carry none. Diagrams are drawn or refused with reasons, and pictures can only come from the licensed list. |
| Quality control | `src/server/lessons/quality.ts` | Errors (which block approval): missing parts, incomplete citations, no sources, a defined term absent from its source, copied text, a bad picture licence. Warnings: numbers not found in the cited passage, unsourced definitions, formulae or tables, refused diagrams, duplicates of an existing app lesson. |
| Owner API | `src/app/api/knowledge-admin+api.ts` | `GET` returns store stats and drafts. `generate` writes and keeps a draft. `review` approves or rejects; a lesson that failed its checks cannot be approved. Owner only (ADMIN_USER_IDS). |
| App API | `src/app/api/knowledge+api.ts` | `search` returns ranked, credited passages, pictures and facts. `diagram` draws a checked diagram, or returns 422 with the reasons. |
| Into the app | `scripts/knowledge/export-lessons.mjs`, `src/content/generated.json`, `src/content/index.ts`, `src/content/types.ts`, `src/components/lesson/LessonBlocks.tsx` | Approved lessons become ordinary bundled lessons, in a "More lessons" unit of their course. They work offline, are read aloud, searched and quizzed (their check questions are the offline quiz backup), and keep a stable id across versions. |
| Explore | `src/server/edu/knowledge.ts` | The article summary is read from our copy first, with our stored picture, and Wikipedia is asked only when the article is not stored. |

### "Notes"
As agreed, the notes are the lesson notes in the Lessons section. Ollie gets the open lesson's full text. "Summarise this",
"explain this paragraph", "make flashcards" and "test me" work from those notes, and the existing **Save card** turns an
answer into a revision card. Approved generated lessons become new lesson notes. There is still no separate notes store
(see section 6).

## 2. Data sources and licences

| Source | Used? | Licence | How it is used and why |
|---|---|---|---|
| Wikipedia text (EN, FR) | **Yes** | CC BY-SA 4.0 | Plain text of syllabus articles, cut into passages. Every passage keeps title, address, revision id and the credit line. Share-alike applies: a lesson adapted from it is itself shared under CC BY-SA 4.0, and the exported lesson says so in its sources list. |
| Wikidata | **Yes** | CC0 | Labels, descriptions and selected facts (instance of, part of, formula, atomic number, melting point, inventor...) in EN and FR. No credit needed; it is credited anyway. |
| Wikimedia Commons | **Yes** | Per file | The licence is checked for each file. Kept: public domain, CC0, CC BY, CC BY-SA. Refused: NC, ND, fair use, GFDL-only, unknown. A 960-px copy goes into our Storage, with author, licence, address and description. |
| Wikipedia / Wikidata **full dumps** | No | as above | English Wikipedia text is about 22 GB compressed and Wikidata JSON about 130 GB compressed. Hosting either needs a paid always-on server: the Supabase free plan holds 500 MB. As you chose, I built the syllabus-sized subset, downloaded once through the official API with the etiquette above. The same pipeline can read dumps later if you get a server. |
| Wikidata incremental updates | No | CC0 | Not needed at this size: re-running `ingest.mjs` + `load.mjs` refreshes changed articles. Versioning means only changed articles are rewritten. |
| Wiktionary | Not downloaded | CC BY-SA 4.0 | The existing Explore dictionary keeps using it live. Bulk definitions would need a parser for its wikitext; left for later. |
| DBpedia | No | CC BY-SA | Derived from Wikipedia, which we already hold, so it would add duplicates. |
| OER (OpenStax) | Not yet | CC BY 4.0 | The best next source for Biology, Physics and Chemistry: commercial use allowed, attribution only. Needs its own importer. |
| Public-domain books (Project Gutenberg) | No | Public domain in the US | Useful only for Literature texts. Copyright status varies by country, so each book must be checked. |
| Scientific datasets (OpenAlex etc.) | Existing live use | CC0 | Already used live by Explore/research (0025). Not needed for lessons. |
| AI (Gemini) | Kept | Google's terms | As you chose, the existing Gemini setup is reused. It is the one quota-limited dependency left: the free tier has daily limits. The store reduces its load, because Ollie gets passages instead of researching. |

## 3. What you need to do

1. **Run `supabase/migrations/0027_knowledge.sql`** in the Supabase SQL editor (`supabase/setup-all.sql` is rebuilt too).
   It also creates the `kb-media` Storage bucket.
2. **Load the downloaded knowledge** with the server's secret key, from `/Users/hugo/learning app-exam`:
   `node scripts/knowledge/load.mjs` (reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from `.env.local`).
   The full snapshot is in `services/knowledge/snapshot/` (git-ignored). To refresh it later:
   `python3 scripts/knowledge/build_seeds.py && node scripts/knowledge/ingest.mjs` (answers are cached in
   `services/knowledge/cache/`).
3. **Write lessons**: `POST /api/knowledge-admin {action:'generate', subjectId, topic, path, lang}` as the owner. Review
   the quality report, then `{action:'review', id, status:'approved'}`. There is no review screen yet; the API is ready
   for one.
4. **Put approved lessons in the app**: `node scripts/knowledge/export-lessons.mjs`, then ship with `eas update`.
5. Optional: set `KB_CONTACT` (an email) for the downloader's User-Agent, as Wikimedia asks.

Storage: _see section 4 for the measured size_. Pictures go to Storage (1 GB on the free plan).

## 4. Tests

All of the following were run on 14 November 2026.

- **Database** (`npm run test:db`, real Postgres in-process): 354 pass. 16 of them are new for 0027: versioning,
  duplicate-free reloads, English and French stemming, the subject filter, 2 passages per article, the fallback, pictures,
  facts, diagrams, lesson versions and reviews, size and RLS.
- **App and server** (`npx jest`): 2,529 pass, 0 fail. The new files are:
  - `knowledge-core.test.ts` (15): XSS-safe text cleaning, sections, passages, licences, credit lines, EN/FR subject and
    intent, path-scoped lessons, prompt material, cited-sources footer;
  - `knowledge-retrieve.test.ts` (8): ranking, subject retry, de-duplication, pictures and facts in the student's language,
    caching and in-flight sharing, database down, no database;
  - `diagrams.test.ts` (10): every kind draws safe SVG, escaping, and every scientific refusal;
  - `lesson-engine.test.ts` (8): parsing, citation filtering, diagrams drawn and refused, pictures only from the list, every
    quality check, conversion into an app lesson with the share-alike notice;
  - `tutor-knowledge-api.test.ts` (6): reference block, Sources footer, lesson notes on the right path only, progress
    sanitising, malformed lesson id, streaming;
  - `lesson-blocks-new.test.tsx` (5): the new lesson parts render, and are read aloud, searched and given to the question
    writer.
- **Typecheck and lint**: clean.
- **Real end to end** (local Postgres stack + the app's own API server + real Wikipedia/Wikidata/Commons data + real
  Gemini):
  - downloaded and loaded 162 articles (84 EN, 78 FR), 1,651 passages, 84 facts and 96 pictures, about 5.7 MB;
  - real searches in English and French returned the right articles with licences;
  - Ollie answered "mass vs weight" citing 3 sources with a Sources list;
  - the engine wrote "Mass and Weight" (EN, score 96, 2 credited pictures, 5 references; its one warning was real: g = 9.81
    is not in the cited passage) and "Les lois du mouvement de Newton" (FR, score 96);
  - a non-owner was refused at review; approval worked; the export placed the lesson in O Level Physics;
  - the diagram endpoint drew a chlorine atom and refused a wrong electron arrangement.

## 5. Full download

_Filled in below when the background download finished._

## 6. Limitations and what is not done

- **Nothing was checked on a phone or simulator.** The new lesson parts are tested by rendering only.
- **Pictures in the local test** had no Storage, so the picture addresses were not opened. They will work once 0027 creates
  the bucket and `load.mjs` uploads them.
- **Notes**: no separate notes store. There is no saving, editing or searching of a student's own notes, and no notes from
  uploaded documents, because the app has no notes screen and the brief forbids new UI. SmartScan/OCR already read
  documents; joining them to a notes store is the next step once a screen is designed.
- **Diagrams in Ollie's chat** are not drawn: the chat shows text. Ollie can explain the library's pictures from their
  descriptions and lessons can carry diagrams, but a diagram inside a chat bubble needs a chat UI change.
- **Search screen**: unchanged (a UI change). `/api/knowledge` search is ready for it, and Explore articles already read
  from the store.
- **Admin review screen**: none. Generation and review are API calls for now.
- **Topic matching is good, not perfect.** Most phrases find the right article (Force, Virus, Couple (mechanics),
  Taxonomy (biology)), but some do not ("Economic equilibrium" under Physics, "Fifth Generation Computer Systems" under
  Computer Science). Off-topic articles mostly just rank low. A curated list of article titles per subject would fix it.
- **Fact checking is rule-based**: numbers and defined terms against their sources, copying, licences. It catches real
  problems (the 9.81 case) but cannot prove an explanation right. That is why nothing reaches students without your
  approval.
- **Speed**: one Ollie answer took about 60 s in the local test, which included the first model timing out and the server
  trying the next. A knowledge lookup adds at most 4 s (it gives up after that).
- **Offline**: approved lessons, their diagrams and their text are bundled. Their pictures are kept after the first view.
  Searching the store needs a connection (it lives on the server), as Ollie already does.
- **Gemini quota**: kept as you chose. It is the one free-tier-with-limits service the core still depends on.
