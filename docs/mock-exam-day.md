# Mock Exam Day

Everyone on a course sits the same papers at the same hours. The next day at the results hour each student sees their score, their
own rank, and what to revise. Until a day is loaded and opened, nothing about it shows in the app.

## Before the first day

1. Run `supabase/migrations/0031_invites.sql` and then `0032_mock_exam_day.sql` in the Supabase SQL editor (or `supabase/setup-all.sql`).
2. Deploy the server again, so that `/api/mock` and `/api/invite` exist (docs/deploy.md).

## Making a day

1. Copy `docs/mock-exam-day.example.json` and fill it in. The canvas uses three papers of 50 questions in 90 minutes: 09:00, 11:30, 14:30.
   Times carry their zone (`+01:00` is Cameroon). `correct` counts from 0. `topic` is what the result and the plan are grouped by.
2. **Have teachers check every question and answer.** The app tells students "Checked by teachers", so this must be true. The loader does
   not open a day without `checkedBy`.
3. Check the file: `node scripts/backend/load-mock-day.mjs my-day.json`. Load it: the same line with `--send`.
4. While `"status": "draft"`, students see nothing. Change it to `"open"` and load again to show it. Loading again keeps the seats already
   booked. After the first student opens a paper, the day can no longer be changed.
5. To call it off: `update public.mock_events set status = 'cancelled' where id = '...';`

## The rules (all in the database)

- The papers go to phones early, locked (ChaCha20). The key leaves the database at the start hour, so one moment of signal is needed then.
- Doors close 15 minutes after the start. The end is the same clock time for everyone.
- Answers may arrive up to 90 minutes after the end and still be ranked. Later ones get a score and no rank.
- A missed paper can be sat after everyone has finished, with its own timer: a score, no rank.
- Fewer than `rankMin` (20) students in a paper: a score, no rank, and nothing about the others.
- Right answers are not told to anybody before the results hour. A rank is only told to the student it belongs to. The top ten shows a
  first name only if that student said yes when booking.
- Opening the envelope gives 10 XP for each right answer, once per paper and account: the database remembers the first opening, so
  signing out or using a second phone does not give it again.

## Where things are

| Part | Files |
| --- | --- |
| Database | `supabase/migrations/0032_mock_exam_day.sql`, tests in `supabase/tests/mock_exam_day.test.mjs` |
| Server | `src/server/mock.ts`, `src/app/api/mock+api.ts` |
| Phone | `src/mock/` (store, sync, rules, reminders, the lock), screens `src/app/mock-*.tsx`, parts `src/components/mock/` |
| Phone to database test | `src/__tests__/mock-invite-e2e.test.ts` |
