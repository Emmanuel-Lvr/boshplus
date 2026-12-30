# Exam Centre

The Exam Centre is the new Papers tab, for full papers and exams. It has three parts:

- **Home**: one top card with the next step (an open exam, a paper that is ready, Ollie writing, your first paper, or the next subject), how ready you are, and three ways to choose a paper. The order is in `src/exam-centre/home.ts`.
- **Papers**: Ollie's practice papers, official past papers, typed HND papers, and what is saved on this phone.
- **Progress**: readiness by subject, the last 5 exams, this week, and **My Study Library**.

The screens after that are Make my own, Your new paper (writing), Get ready, the exam with its "All questions" list, Your marked paper, and My answers (`/exam-answers`). Handing in lives in "All questions" and on the last question only.

**Revision lives on the Practice tab only**: today's plan, Smart Revision, revision cards, the Mistake Bank, topic drills and "Your topics". The two tabs never show the same feature; Practice links to the Exam Centre once ("Open the Exam Centre"). "Fix these" on a marked paper opens the mistakes quiz with that paper's questions only (`/quiz?mode=mistakes&from=<paper id>`).

It also covers the exam screen (Learning and Exam modes), Ollie writing papers on the server, My Study Library, "Report a problem", and the redesigned Practice tab.

It sits behind one switch, so it can reach students in stages while the old Papers and Practice tabs keep working.

## Turning it on

`EXPO_PUBLIC_EXAM_CENTRE` is set per build in `eas.json`:

| Value | Who sees it |
|---|---|
| `off` | nobody: the old Papers and Practice tabs |
| `beta` | each student who switches it on in **Settings > Study & tutor > Try something new > New Exam Centre** |
| `on` | everyone (the Settings switch goes away) |

`eas.json` has `development` and `preview` set to `beta`, and `production` set to `off`. Without the variable, a development build is `beta` and a store build is `off` (`src/exam-centre/flag.ts`).

### Rollout plan

1. **Owner:** install a `preview` build and switch it on in Settings. Sit a paper in each mode, have Ollie write one mock and one topic paper, download an official paper, and send a report.
2. **Testers:** send the same `preview` build to a few students and ask them to switch it on. For a week, watch the logs and the queries below.
3. **Everyone:** set `production` to `on` and ship a store build.
4. **Clean up:** after one release with no problems, remove the old screens. These are the `embedded` branches of `PapersCatalogue`, the old `PracticeScreen`, and the `quiz` paths for papers.

## Database

The Exam Centre adds these migrations. Each one only adds what is missing, so it is safe to run again.

| File | What it adds |
|---|---|
| `0017_exam_attempts.sql` | exam papers (fixed once sat), attempts, answers, server marking, the time limit |
| `0018_exam_writer.sql` | papers Ollie writes on the server: jobs, batches, claims, the finished paper |
| `0019_paper_reports.sql` | "Report a problem" |

`node scripts/backend/check-setup.mjs` confirms they are all on the hosted database.

Every table has row-level security on, and the `anon` and `authenticated` roles cannot read or write them or call their functions. Only our server, with the secret key, can (`supabase/tests/exam_lockdown.test.mjs`). The server passes the signed-in student's own id, so one student never reaches another's attempts, papers, jobs or reports. This is covered by the SQL tests and `src/__tests__/exam-e2e.test.ts`.

Account deletion removes the student's exam papers, attempts, answers, jobs and reports (`ex_delete_user`, `pr_delete_user`).

## Server settings

| Variable | Where | What it does |
|---|---|---|
| `EXAM_WRITER=off` | server | Pauses Ollie writing new papers (for example to hold AI costs). Papers already written still work. No new build needed. |
| `ADMIN_USER_IDS` | server | Your Clerk user id(s). Needed to see paper reports on the Moderation page. |
| `AI_DAILY_BUDGET` | server | The existing cap on AI requests across all students. Each writing step counts. |

Limits per student:

- **Papers Ollie writes:** 3 a day without Premium and 20 with it. The first paper per subject is free; more need Premium.
- **Rate limits:**
  - `exam`: starting, saving, handing in.
  - `examWrite`: one call per batch written.
- **Reports:** 20 a day, one per paper and reason.

## How it works

### Sitting a paper (`src/exams`, `0017`)

- **Saving:** every answer and flag is kept on the phone first (`useExams`), then sent in batches. That happens 1.5 s after the last change, every 20 s, and on hand-in.
- **Change numbers:** each change carries one, so the server keeps only the newest answer per question, whatever order batches arrive in.
- **Repeats are safe:** starting is idempotent (the phone names the attempt), and so is handing in.
- **Exam mode time limit:** the deadline comes from the database clock, with 2 minutes of grace for a phone that lost its connection at the end. After that, the next call hands the attempt in with what was saved.
- **Answers stay hidden:** right answers are never sent before hand-in.
- **Mistakes pile:** wrong answers and empty questions both go to the mistakes pile once the exam is handed in (`src/exams/rewards.ts`). A paper with no answer at all adds nothing.
- **Offline results:** the phone marks the paper itself straight away (`markLocal`, which mirrors `ex_mark`) and shows "Not confirmed yet" until the server's result arrives.

### Ollie writing a paper (`src/server/exam-writer.ts`, `src/exams/writer.ts`, `0018`)

1. **Blueprint:** the paper is split into batches of 5 questions, each on one syllabus topic. A mock spreads across the syllabus; a topic paper uses the chosen topics.
2. **Writing:** each `write` call claims a batch for 2 minutes, writes it, solves every question again blind, and proof-reads the explanations. It writes the shortfall once more if the first round took under 45 s.
3. **Finishing:** once every batch is in, the questions are mixed and stored as a fixed paper, with topics and hints.
4. **Not enough good questions:** if fewer than 70% of the requested questions survive, the job fails instead of making a thin paper.

The phone keeps the job going while the app is open, on the writing screen or anywhere else after leaving it (`followJob`). Closing the app pauses it, and the Exam Centre's Home picks it up again. Cancelling throws away a paper that arrives late.

### Readiness and Smart Revision (`src/exam-centre/readiness.ts`)

These come only from the student's own exams and topic drills on the phone.

- **Readiness score:** 85% recent accuracy (older practice fades with a 2-week half-life) and 15% volume.
- **Minimum data:** a subject needs 3 sittings and 30 questions before it gets a score.
- **Trend:** the last 2 sittings against the 2 before.
- **Smart Revision:** picks the topic with the lowest share right, and explains why.
- **How it's labelled:** always a study guide, never a prediction.

## Watching it

The server logs one line per batch written, and one per paper that fails. They name the job, never the student:

```
[exams] batch job=<id> batch=3 kept=5/5 dropped=1 replaced=1 ms=21400 provider=gemini
[exams] paper failed job=<id> error=too_few written=12/20
```

Useful queries in the Supabase SQL editor:

```sql
-- Papers written in the last day, and how many failed
select status, count(*) from exam_jobs where created_at > now() - interval '1 day' group by status;

-- How often the checks throw questions out
select sum(dropped) as dropped, sum(replaced) as replaced, sum(question_count) as asked from exam_jobs where created_at > now() - interval '7 days';

-- Jobs stuck writing for more than an hour (the student left; they carry on when the student comes back)
select id, subject, created_at from exam_jobs where status = 'writing' and updated_at < now() - interval '1 hour';

-- Attempts handed in by time rather than by the student
select submitted_by, count(*) from exam_attempts where submitted_at > now() - interval '7 days' group by submitted_by;

-- Open reports
select * from pr_reports_open(50);
```

## Tests

| What | Command |
|---|---|
| The SQL, on a real Postgres | `npm run test:db` (includes `exam_attempts`, `exam_writer`, `paper_reports`, `exam_lockdown`) |
| The app and the routes | `npx jest` |
| End to end on a real database | `node scripts/backend/local-stack.mjs`, then `EXAM_E2E=1 npx jest exam-e2e` |
| Accessibility basics of the Exam Centre's screens | `npx jest exam-centre-a11y` |
