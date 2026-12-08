# Learn: backend plan

What the server and data side of BoshPlus needs so the Learn redesign (canvas: https://claude.ai/artifact/GoYLTbzz2Hmdziep1kvBtf) works well, in the order to build it. Written 1 December 2026 against the `feat/ollie-tutor` checkout.

Each item says why it matters, what changes, how it is tested, and what it needs from you. Nothing here moves XP or quiz scoring to a place where a reward could be paid twice, and every new kind of saved progress follows the existing rule: merging two phones never lowers anything.

## Where things stand today

- **Lessons reach phones** through `GET /api/lessons` (`src/app/api/lessons+api.ts`). It reads approved lessons with the `kb_lessons_list` database function, keeps them in memory for 5 minutes per server, and answers with the full list for a level (`?path=&lang=&specialty=`) or one lesson in full (`?id=`). Responses already carry `cache-control: public, max-age=300`.
- **The phone** (`src/lessons/downloads.ts`) asks for the list when Learn opens (at most every 30 minutes, one request at a time, waiting 2 minutes after a failure), and saves lesson text one request per lesson.
- **Progress** lives on the phone first and is backed up through `/api/sync` as whole documents (`progress`, `mistakes`, `chats`, `revision`, the study log), merged so nothing is ever lowered (`src/sync/merge.ts`).
- **Finished lessons** are a list of ids (`lessonsDone`) with no dates. The daily log keeps per-day lesson counts for the last 30 days.
- **AI routes** go through `src/server/guard.ts` (per-student daily limits, Redis when configured) and the AI permission check (`ensureAiConsent`).
- **Phone alerts** go through `src/server/push.ts` with the `push_tokens` and `push_queue` tables (migration 0011).
- **No email sender** exists for app emails: the account emails are Clerk's own.

## Priority 1: fix before there are more lessons

### 1.1 The lesson list stops at 200

**Problem.** `kb_lessons_list` caps its answer at 200 rows, newest first (`0027_knowledge.sql`, line 409), and `/api/lessons` asks for `p_limit: 200`. Once more than 200 lessons are approved across all levels (HND Software Engineering alone plans about 229), the oldest approved lessons silently disappear from every student's Learn path. Progress is kept by id, so nothing is lost, but the lessons vanish.

**Done (1 December 2026, not committed yet).**
- Migration `0029_kb_lessons_page.sql` adds `kb_lessons_page(p_status, p_before_id, p_limit)`: the same rows as `kb_lessons_list`, newest first, 200 a page, with a cursor so every lesson can be read. Only the server can call it.
- `src/server/lessons/rows.ts` (`lessonRows`) reads every page. Until 0029 is run it falls back to the old function, so nothing breaks while the migration waits.
- Used by `/api/lessons` (students' Learn path), Lesson Studio (the list of live lessons, and approving a draft: any draft can now be approved, not only the newest 200) and `scripts/knowledge/export-lessons.mjs` (which also warns when 0029 is missing).
- `supabase/setup-all.sql` rebuilt with 0029.

**Tests.** `supabase/tests/kb-lessons-page.test.mjs` runs the migration on a real in-process Postgres with 450 approved lessons: all come back across pages, newest first, none repeated, while the old function stops at 200. Server tests in `src/__tests__/lessons-publish.test.ts` cover 250 lessons through `/api/lessons` (the oldest can still be opened), the fallback, a real database failure, and a page whose ids do not go down.

**Still to do later.** The list is still built in the server's memory from every approved lesson, including their text. That is fine for a few thousand lessons; filtering by level in the database, with small rows and no text, is the next step if the list grows much larger.

**You need to:** run migration 0029 in Supabase (or all of `supabase/setup-all.sql`, which is safe to run again).

### 1.2 Only send what changed

**Problem.** Every check downloads the whole list, even when nothing changed. Students on bundles pay for that.

**Change.**
- `/api/lessons` adds an `ETag` (a short hash of the list for that level) and answers `304 Not Modified` with no body when the phone already has it.
- The phone keeps the tag with its list and sends it as `If-None-Match`.

**Tests.** The same list twice gives 304 the second time; a newly approved lesson changes the tag. A phone test checks that a 304 keeps the saved list and counts as a successful check.

### 1.3 One download per unit

**Problem.** Saving a unit makes one request per lesson, one after another. On a weak signal that is slow and fails part-way.

**Change.**
- `GET /api/lessons?unit=<unitId>&path=&lang=` returns every approved lesson of a unit in one compressed answer.
- `saveLessons` in `downloads.ts` uses it when saving a unit, and keeps the per-lesson request for opening a single lesson.
- This is also the file a lesson pack is built from (see 4.2).

**Tests.** A unit of 3 lessons saves with one request; a failure saves nothing half-written; versions are kept per lesson as today.

## Priority 2: progress the new features need

### 2.1 When each lesson was finished

**Problem.** Without dates, the weekly goal, the finish-by date and "welcome back" can only use the 30-day daily counts, and a second phone cannot tell when.

**Change.**
- A new progress field `lessonDates: Record<lessonId, "YYYY-MM-DD">`, written by `completeLesson` the first time only.
- Merging keeps the earliest date for each lesson (finishing on two phones never moves it later).
- Old progress without dates keeps working: those lessons simply have no date.

**Tests.** A merge test (earliest date wins, ids from both sides kept); a store test (finishing again does not change the date or pay XP again).

### 2.2 Your place inside a lesson

**Change.**
- A small `lessonPlace` document: `{ lessonId, section, at }` per lesson, the newest `at` wins on merge, kept for the last 50 lessons.
- Synced like the other documents through `/api/sync` (one new key in `src/sync/documents.ts`).

**Tests.** The newer place wins; a finished lesson's place is cleared.

### 2.3 Stars and Teach Ollie results

- **Stars** need no new data: they come from the best lesson score the app already stores (`lesson:<id>` in `scores`), with the thresholds already used on the path (1 to finish, 2 from 60%, 3 from 90%).
- **Teach Ollie results** (which key ideas were explained) are practice only: kept on the phone, never touch scores or XP. They can be synced later with the same "never lower" rule if students want them on a second phone.

## Priority 3: Lesson Studio gets smarter

### 3.1 Coverage table

**Change.** A Lesson Studio screen listing every subject and level with its number of approved lessons, lessons waiting for review, and planned lessons not written yet. It reads data the knowledge store already holds; no new tables.

**Why.** Gaps like A Level Chemistry (no lessons yet) become visible, so they are written first.

### 3.2 Questions students get wrong most

**Change.**
- Quiz results already land on the phone. With the student's permission (a line in the AI and privacy settings), the phone sends anonymous counts per question: asked, got right. No student id, no answers, nothing else.
- A table `kb_question_stats(question_id, asked, correct, updated_at)` (migration 0030), updated by a database function that only adds.
- Lesson Studio flags questions most students get wrong, so you can fix a confusing question or reteach in the lesson.

**Tests.** The counts only go up; a student who said no sends nothing.

**You need to:** run migration 0030, and decide the wording of the permission line.

### 3.3 French versions and key ideas, made at approval time

**Change.** When you approve a lesson, the server also prepares:
- a French version of each text block (formulas left as they are), saved with the lesson and shown in Lesson Studio for a quick check, for the side-by-side English/French feature;
- the lesson's 3 to 5 key ideas, which Teach Ollie checks a student's explanation against.

Both are made once per lesson version, so students' phones never wait for them and they work offline.

## Priority 4: new server pieces, only where they are needed

### 4.1 Teach Ollie check

- `POST /api/teach` with `{ lessonId, ideaId, explanation }`.
- It compares the explanation with that lesson's key ideas and answers which parts were clear, which were missed, and which section to reread.
- **Same rules as the tutor:** the AI permission check first, a daily limit in `guard.ts` (a new `teach` kind), and no scores or XP changed.
- Tests with fixed answers: a correct explanation is marked clear, a missing step is named.

### 4.2 Signed lesson packs

- A pack is the unit download from 1.3 plus a signature made on the server with a private key kept only on the server.
- The app holds the matching public key and refuses any pack that was changed or made for another course.
- No server call is needed to open a pack, so it works fully offline.
- **You need to:** create the signing key once (kept in the server secrets, like the AI key).

### 4.3 Topic tags on past questions

- AI suggests the syllabus topic for each past-paper question; you approve or correct them in a review queue.
- Only approved tags count towards "came up in N of the last N papers".
- Until enough papers are tagged, the feature stays off.

### 4.4 Tell me when lessons arrive

- A table `lesson_watch(student_id, subject_id, path, created_at)` (migration 0031).
- When the first lesson of a subject and level is approved, one phone alert goes to each student watching it, through the existing push queue, and the watch is removed.
- No new service: it uses the push setup you already have.

### 4.5 Classes for teachers

The biggest new piece; worth its own design review first.

- Tables `classes(id, teacher_id, name, code)` and `class_members(class_id, student_id, joined_at)`.
- **Teachers read only:** lessons finished and quiz results in the class's subject, through database rules that check membership. Never chats, notes or other subjects.
- A student can leave at any time, which removes the teacher's access at once.
- Teacher accounts need a way to be marked as teachers (Clerk role or a table you control).

### 4.6 Weekly report for parents

- Needs an email sender, which BoshPlus does not have today. That is a new outside service (for example Resend or Postmark) with its own key and cost.
- Each email has an unsubscribe link that works without signing in.
- Recommendation: build everything else first, and decide on the email service separately.

## Priority 5: reliability and safety

- **Cache the lesson list in front of the server.** It is the same for every student of a level, so with 1.1 and 1.2 in place it can be served from the hosting's edge cache.
- **Alerts on errors.** Know when `/api/lessons`, `/api/sync` or `/api/tutor` start failing, before students notice (EAS Hosting logs or a small error-reporting service).
- **Database rules review.** Check every Supabase table the app reads or writes has row-level rules that limit a student to their own rows, before classes add teacher access.
- **Limits on every AI route.** `guard.ts` already covers most; add the new `teach` kind and keep the daily AI budget.

## Order to build

1. **1.1 the 200-lesson cap**: a real problem waiting to happen. Small.
2. **1.2 only send what changed** and **1.3 one download per unit**: less data for every student.
3. **2.1 lesson dates** and **2.2 place in a lesson**: needed by the weekly goal, finish-by date and resume.
4. **3.1 coverage table** and **4.4 lesson alerts**: small, and they help fill the empty subjects.
5. **3.3 French and key ideas**, then **4.1 Teach Ollie** and **4.2 lesson packs**.
6. **3.2 question stats**, **4.3 topic tags**, **4.5 classes** and **4.6 parent reports** when you are ready for them.

## What you will need to do

- Run the new migrations in Supabase as each step lands (0029 first).
- Create the lesson-pack signing key (step 4.2) and add it to the server secrets.
- Decide the wording of the anonymous question-stats permission (3.2).
- Choose an email service before parent reports (4.6).
- Decide how teacher accounts are marked (4.5).
