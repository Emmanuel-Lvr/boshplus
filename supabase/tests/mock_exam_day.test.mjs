// Mock Exam Day, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// The clock is moved by moving the day: `shift` slides every hour of the day so that "now" falls where the test needs it.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();

let db;
const cast = (a) => (a !== null && typeof a === 'object' && !Array.isArray(a) ? '::jsonb' : '');
const call = async (fn, ...args) =>
  (await db.query(`select public.${fn}(${args.map((a, i) => `$${i + 1}${cast(a)}`).join(',')}) as r`, args.map((a) => (cast(a) ? JSON.stringify(a) : a)))).rows[0].r;
const save = async (user, paper, answers, finished = null) => (await db.query('select public.mock_save($1,$2,$3::jsonb,$4) as r', [user, paper, JSON.stringify(answers), finished])).rows[0].r;
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];

const MIN = 60_000;
const at = (minutes) => new Date(Date.now() + minutes * MIN).toISOString();
// SYNTHETIC questions only. The right answer of question i is i % 4.
const questions = (n = 10) => Array.from({ length: n }, (_, i) => ({ prompt: `SYNTHETIC ${i}?`, options: ['w', 'x', 'y', 'z'], correct: i % 4, topic: i < 6 ? 'Algebra' : 'Vectors', explanation: `Because ${i}.` }));
const THE_DAY = (over = {}) => ({
  id: 'al-april-2027', path: 'GCE_AL', day: '2027-04-10', resultsAt: at(60 * 40), status: 'open', rankMin: 3,
  papers: [
    { subjectId: 'al-math', subject: 'Mathematics', subjectFr: 'Mathématiques', startsAt: at(60), minutes: 90, questions: questions() },
    { subjectId: 'al-physics', subject: 'Physics', startsAt: at(210), minutes: 90, questions: questions(5) },
  ],
  ...over,
});
/** Moves the whole day so that the first paper started `minutes` ago (negative: starts in that many minutes). */
const startedAgo = (minutes) =>
  db.exec(`do $$ declare d interval; begin
    select now() - interval '${minutes} minutes' - starts_at into d from public.mock_papers where idx = 0;
    update public.mock_papers set starts_at = starts_at + d;
    update public.mock_events set results_at = results_at + d;
    update public.mock_sits set opened_at = opened_at + d, deadline = deadline + d, finished_at = finished_at + d, received_at = received_at + d, saved_at = saved_at + d; end $$;`);
const RESULTS = 60 * 39 + 5; // minutes after the first paper started at which results are out
let maths, physics;
const book = (user, papers = [maths, physics], show = false) => call('mock_book', user, 'al-april-2027', papers, show);
const right = (n, seq = 1) => Array.from({ length: n }, (_, i) => ({ idx: i, choice: i % 4, seq: seq + i, at: Date.now() }));
const name = (user, value) => db.query("insert into public.user_data (user_id, key, data) values ($1, 'profile', $2::jsonb) on conflict (user_id, key) do update set data = excluded.data", [user, JSON.stringify({ name: value, avatar: null })]);

before(async () => {
  db = new PGlite();
  for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('delete from public.mock_events; delete from public.user_data;');
  await call('mock_load', THE_DAY());
  const rows = (await db.query('select id from public.mock_papers order by idx')).rows;
  [maths, physics] = rows.map((r) => r.id);
});

describe('loading a day', () => {
  it('stays out of sight until it is open, and only shows on its own course', async () => {
    assert.equal((await call('mock_home', 'user_ada', 'GCE_AL')).id, 'al-april-2027');
    assert.equal(await call('mock_home', 'user_ada', 'GCE_OL'), null);
    await call('mock_load', THE_DAY({ status: 'draft' }));
    assert.equal(await call('mock_home', 'user_ada', 'GCE_AL'), null);
  });
  it('keeps ids and keys when it is corrected, and drops a paper that was taken out', async () => {
    const before_ = await one('select id, key from public.mock_papers where idx = 0');
    const day = THE_DAY();
    day.papers = [{ ...day.papers[0], minutes: 80 }];
    assert.deepEqual(await call('mock_load', day), { id: 'al-april-2027', papers: 1, questions: 10, status: 'open' });
    assert.deepEqual(await one('select id, key from public.mock_papers'), before_);
  });
  it('says plainly what is wrong and then changes nothing', async () => {
    const day = THE_DAY();
    day.papers[0].questions[3].correct = 4;
    await assert.rejects(call('mock_load', day), /Mathematics, question 4/);
    await assert.rejects(call('mock_load', THE_DAY({ papers: [] })), /1 to 10/);
    await assert.rejects(call('mock_load', THE_DAY({ resultsAt: at(180) })), /results must come after/);
    assert.equal((await one('select count(*)::int as n from public.mock_questions')).n, 15);
  });
  it('cannot be changed once somebody has sat a paper', async () => {
    await book('user_ada');
    await startedAgo(5);
    await call('mock_open', 'user_ada', maths);
    await assert.rejects(call('mock_load', THE_DAY()), /cannot be changed/);
  });
});

describe('the seat', () => {
  it('numbers seats in order, and changing the papers keeps the number', async () => {
    assert.deepEqual(await book('user_ada', [maths]), { ok: true });
    await book('user_bih');
    await book('user_ada', [maths, physics], true);
    const home = await call('mock_home', 'user_ada', 'GCE_AL');
    assert.equal(home.seat.seat, 1);
    assert.deepEqual(home.seat.papers, [maths, physics]);
    assert.equal(home.seat.showName, true);
    assert.equal(home.seat.roomTaken, 2);
    assert.deepEqual(home.seat.takenSeats, [0, 1]);
    assert.equal((await call('mock_home', 'user_bih', 'GCE_AL')).seat.seat, 2);
  });
  it('refuses unknown papers and days, and lets go of a seat', async () => {
    assert.deepEqual(await call('mock_book', 'user_ada', 'no-such-day', [maths], false), { error: 'not_found' });
    assert.deepEqual(await book('user_ada', ['00000000-0000-4000-8000-000000000000']), { error: 'too_late' });
    await book('user_ada');
    assert.deepEqual(await call('mock_cancel', 'user_ada', 'al-april-2027'), { ok: true });
    assert.equal((await call('mock_home', 'user_ada', 'GCE_AL')).seat, null);
  });
  it('closes with the doors, paper by paper', async () => {
    await startedAgo(20);
    assert.deepEqual(await book('user_ada', [maths]), { error: 'too_late' });
    await book('user_ada', [maths, physics]);
    assert.deepEqual((await call('mock_home', 'user_ada', 'GCE_AL')).seat.papers, [physics]);
  });
  it('cannot be given back after a paper was opened, which also stays on the ticket', async () => {
    await book('user_ada');
    await startedAgo(5);
    await call('mock_open', 'user_ada', maths);
    assert.deepEqual(await call('mock_cancel', 'user_ada', 'al-april-2027'), { error: 'too_late' });
    await book('user_ada', [physics]);
    assert.deepEqual((await call('mock_home', 'user_ada', 'GCE_AL')).seat.papers, [maths, physics]);
  });
});

describe('the locked paper', () => {
  it('holds no answers and needs a seat', async () => {
    assert.deepEqual(await call('mock_pack', 'user_ada', maths), { error: 'no_seat' });
    await book('user_ada', [maths]);
    const pack = await call('mock_pack', 'user_ada', maths);
    assert.equal(pack.questions.length, 10);
    assert.deepEqual(Object.keys(pack.questions[0]).sort(), ['options', 'prompt', 'topic']);
    assert.match(pack.key, /^[0-9a-f]{64}$/);
    assert.deepEqual(await call('mock_pack', 'user_ada', physics), { error: 'no_seat' });
  });
  it('never shows its key or answers on the home card', async () => {
    await book('user_ada');
    const text = JSON.stringify(await call('mock_home', 'user_ada', 'GCE_AL'));
    assert.ok(!text.includes((await one('select key from public.mock_papers where idx = 0')).key));
    assert.ok(!/correct|SYNTHETIC/.test(text));
  });
});

describe('opening the paper', () => {
  it('waits for the hour, then gives the key and the same end to everyone', async () => {
    await book('user_ada');
    await book('user_bih');
    assert.deepEqual(await call('mock_open', 'user_ada', maths), { error: 'early' });
    await startedAgo(1);
    const a = await call('mock_open', 'user_ada', maths);
    assert.match(a.key, /^[0-9a-f]{64}$/);
    await startedAgo(12);
    const b = await call('mock_open', 'user_bih', maths);
    assert.ok(Math.abs((new Date(b.sit.deadline) - Date.now()) / MIN - 78) < 0.2);
  });
  it('closes the doors after 15 minutes, but lets a student back in', async () => {
    await book('user_ada');
    await book('user_bih');
    await startedAgo(5);
    await call('mock_open', 'user_ada', maths);
    await save('user_ada', maths, right(2));
    await startedAgo(16);
    assert.deepEqual(await call('mock_open', 'user_bih', maths), { error: 'doors_closed' });
    const again = await call('mock_open', 'user_ada', maths);
    assert.equal(again.answers.length, 2);
    assert.equal(again.sit.answered, 2);
  });
  it('needs a seat, and a missed paper opens only after everyone finished', async () => {
    await startedAgo(5);
    assert.deepEqual(await call('mock_open', 'user_eve1', maths), { error: 'no_seat' });
    assert.deepEqual(await call('mock_open', 'user_eve1', maths, true), { error: 'not_yet' });
    await startedAgo(95);
    const late = await call('mock_open', 'user_eve1', maths, true);
    assert.equal(late.sit.late, true);
    assert.ok(Math.abs((new Date(late.sit.deadline) - Date.now()) / MIN - 90) < 0.2);
  });
  it('counts who is waiting right now, only those with a seat', async () => {
    await book('user_ada');
    await book('user_bih');
    assert.equal(await call('mock_wait', 'user_ada', maths), 1);
    assert.equal(await call('mock_wait', 'user_bih', maths), 2);
    assert.equal(await call('mock_wait', 'user_eve1', maths), 0);
    await db.exec("update public.mock_waiting set seen_at = now() - interval '5 minutes' where user_id = 'user_bih'");
    assert.equal(await call('mock_wait', 'user_ada', maths), 1);
  });
});

describe('answers', () => {
  const open = async (user = 'user_ada', ago = 5) => {
    await book(user);
    await startedAgo(ago);
    return call('mock_open', user, maths);
  };
  it('keeps the newest of each question whatever order they arrive in', async () => {
    await open();
    await save('user_ada', maths, [{ idx: 0, choice: 2, seq: 5, at: Date.now() }, { idx: 1, choice: 1, seq: 6, at: Date.now() }]);
    await save('user_ada', maths, [{ idx: 0, choice: 1, seq: 3, at: Date.now() }, { idx: 1, choice: null, seq: 7, at: Date.now() }]);
    const rows = (await db.query('select idx, choice, seq from public.mock_answers order by idx')).rows;
    assert.deepEqual(rows, [{ idx: 0, choice: 2, seq: 5 }, { idx: 1, choice: null, seq: 7 }]);
  });
  it('drops answers given after the end and questions that do not exist', async () => {
    await open();
    const deadline = Date.parse((await one('select deadline from public.mock_sits')).deadline);
    await save('user_ada', maths, [{ idx: 0, choice: 0, seq: 1, at: deadline + 5 * MIN }, { idx: 1, choice: 1, seq: 2, at: deadline - MIN }, { idx: 50, choice: 1, seq: 3, at: Date.now() }]);
    assert.deepEqual((await db.query('select idx from public.mock_answers')).rows, [{ idx: 1 }]);
  });
  it('hands in once: ranked when it arrives in time, not after', async () => {
    await open();
    const done = await save('user_ada', maths, right(4), new Date().toISOString());
    assert.equal(done.ranked, true);
    assert.ok(done.receivedAt);
    await save('user_ada', maths, right(8, 50));
    assert.equal((await one('select count(*)::int as n from public.mock_answers')).n, 4);
    assert.ok(!('score' in done));
  });
  it('still takes a paper that arrives too late, without a rank', async () => {
    await open();
    await startedAgo(200);
    const deadline = Date.parse((await one('select deadline from public.mock_sits')).deadline);
    const done = await save('user_ada', maths, right(4).map((a) => ({ ...a, at: deadline - MIN })), new Date(deadline - MIN).toISOString());
    assert.equal(done.ranked, false);
    assert.equal(done.answered, 4);
  });
  it('is refused without an opened paper', async () => {
    assert.deepEqual(await save('user_eve1', maths, right(2)), { error: 'not_found' });
  });
});

describe('the results', () => {
  const sit = async (scores, shows = {}) => {
    for (const u of Object.keys(scores)) {
      await name(u, `${u.slice(5)} Surname`);
      await book(u, [maths], !!shows[u]);
    }
    await startedAgo(5);
    for (const [u, n] of Object.entries(scores)) {
      await call('mock_open', u, maths);
      await save(u, maths, right(n), new Date().toISOString());
    }
  };
  it('tells nobody anything before the hour', async () => {
    await sit({ user_ada: 7, user_bih: 5, user_tabe: 2 });
    const early = await call('mock_result', 'user_ada', maths);
    assert.equal(early.error, 'not_yet');
    assert.deepEqual(Object.keys(early).sort(), ['error', 'resultsAt']);
    assert.equal((await one('select count(*)::int as n from public.mock_sits where score is not null')).n, 0);
  });
  it('gives a score, a shared rank, topics, and the wrong questions with their answers', async () => {
    await sit({ user_ada: 7, user_bih: 9, user_tabe: 7, user_eric: 2 }, { user_bih: true });
    await startedAgo(RESULTS);
    const r = await call('mock_result', 'user_ada', maths);
    assert.equal(r.score, 7);
    assert.equal(r.max, 10);
    assert.equal(r.rank, 2);
    assert.equal(r.students, 4);
    assert.equal(r.betterThan, 25);
    assert.deepEqual(r.topics, [{ topic: 'Algebra', right: 6, total: 6 }, { topic: 'Vectors', right: 1, total: 4 }]);
    assert.deepEqual(r.wrong.map((w) => w.idx), [7, 8, 9]);
    assert.deepEqual([r.wrong[0].choice, r.wrong[0].correct, r.wrong[0].explanation], [null, 3, 'Because 7.']);
    assert.deepEqual(r.everyone.spread, [0, 1, 0, 2, 1]);
    assert.equal(r.everyone.average, 6);
    assert.equal(r.everyone.best, 9);
    assert.deepEqual(r.everyone.hardest, { idx: 9, topic: 'Vectors', right: 0 });
    assert.deepEqual(r.everyone.top.map((x) => [x.name, x.score, x.mine]), [['bih', 9, false], [null, 7, true], [null, 7, false], [null, 2, false]]);
    assert.ok(!JSON.stringify(r).includes('Surname') && !JSON.stringify(r).includes('user_'));
    assert.equal((await call('mock_home', 'user_ada', 'GCE_AL')).papers[0].sat, 4);
    // Saying no later hides the name again.
    await call('mock_show_name', 'user_bih', 'al-april-2027', false);
    assert.equal((await call('mock_result', 'user_ada', maths)).everyone.top[0].name, null);
  });
  it('gives the XP to the first opening of the envelope only', async () => {
    await sit({ user_ada: 7, user_bih: 5, user_tabe: 3 });
    assert.equal(await call('mock_claim', 'user_ada', maths, 'token-one-1'), false, 'not before the results are read');
    await startedAgo(RESULTS);
    await call('mock_result', 'user_ada', maths);
    assert.equal(await call('mock_claim', 'user_ada', maths, 'token-one-1'), true);
    assert.equal(await call('mock_claim', 'user_ada', maths, 'token-one-1'), true, 'the reply that got lost');
    assert.equal(await call('mock_claim', 'user_ada', maths, 'token-two-2'), false, 'another phone, or signed in again');
    assert.equal(await call('mock_claim', 'user_nobody', maths, 'token-one-1'), false);
    assert.equal(await call('mock_claim', 'user_ada', maths, 'short'), false);
  });

  it('gives no rank and nothing about the others when too few sat', async () => {
    await sit({ user_ada: 7, user_bih: 5 });
    await startedAgo(RESULTS);
    const r = await call('mock_result', 'user_ada', maths);
    assert.equal(r.score, 7);
    assert.equal(r.enough, false);
    assert.equal(r.rank, null);
    assert.equal(r.everyone, null);
    assert.equal(r.students, 2);
  });
  it('marks a paper sat later without ranking it or moving anyone else', async () => {
    await sit({ user_ada: 7, user_bih: 5, user_tabe: 3 });
    await startedAgo(100);
    await call('mock_open', 'user_late', maths, true);
    await save('user_late', maths, right(10), new Date().toISOString());
    assert.equal((await call('mock_result', 'user_late', maths)).error, 'not_yet');
    await startedAgo(RESULTS);
    const late = await call('mock_result', 'user_late', maths);
    assert.equal(late.score, 10);
    assert.equal(late.rank, null);
    assert.equal((await call('mock_result', 'user_ada', maths)).rank, 1);
  });
  it('counts a phone that never came back to hand in, from the answers it had sent', async () => {
    await sit({ user_ada: 7, user_bih: 5 });
    await book('user_tabe', [maths]);
    await call('mock_open', 'user_tabe', maths);
    await save('user_tabe', maths, right(6));
    await startedAgo(RESULTS);
    const r = await call('mock_result', 'user_tabe', maths);
    assert.deepEqual([r.score, r.rank, r.students], [6, 2, 3]);
    assert.deepEqual(await call('mock_result', 'user_none', maths), { error: 'none' });
  });
});

describe('deleting an account, and running the file again', () => {
  it('forgets the student', async () => {
    await book('user_ada');
    await startedAgo(5);
    await call('mock_open', 'user_ada', maths);
    await save('user_ada', maths, right(3));
    await call('mock_wait', 'user_ada', maths);
    assert.equal(await call('mock_delete_user', 'user_ada'), 1);
    for (const table of ['mock_seats', 'mock_sits', 'mock_answers', 'mock_waiting']) assert.equal((await one(`select count(*)::int as n from public.${table}`)).n, 0, table);
  });
  it('is safe to run twice', async () => {
    await book('user_ada');
    await db.exec(readFileSync(new URL('0032_mock_exam_day.sql', dir), 'utf8'));
    assert.equal((await call('mock_home', 'user_ada', 'GCE_AL')).seat.seat, 1);
  });
});
