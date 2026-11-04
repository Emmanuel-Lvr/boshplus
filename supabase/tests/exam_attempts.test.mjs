// The Exam Centre's attempts migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0017_exam_attempts.sql', import.meta.url), 'utf8');

let db;
const call = async (fn, ...args) => {
  const marks = args.map((a, i) => (a !== null && typeof a === 'object' ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',');
  const values = args.map((a) => (a !== null && typeof a === 'object' ? JSON.stringify(a) : a));
  return (await db.query(`select public.${fn}(${marks}) as r`, values)).rows[0].r;
};
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];

// SYNTHETIC papers only.
const paper = (over = {}) => ({ ref: 'ai-HND-math-abc', source: 'ai', path: 'HND', subjectId: 'hnd-math', subject: 'Mathematics', label: 'Practice Paper 1', durationMin: 10, ...over });
const QUESTIONS = (n = 4) =>
  Array.from({ length: n }, (_, i) => ({ ref: `q${i}`, prompt: `SYNTHETIC ${i}?`, options: ['A', 'B', 'C', 'D'], correct: i % 4, explanation: `Because ${i}.`, topic: i < 2 ? 'Algebra' : 'Probability' }));
const start = (user = 'user_a', over = {}) =>
  call('ex_start', user, over.paper ?? paper(), over.questions ?? QUESTIONS(), over.mode ?? 'exam', over.client ?? 'client_0001', over.minutes === undefined ? 10 : over.minutes);
const ans = (idx, choice, seq, flagged = false) => ({ idx, choice, seq, flagged });

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('delete from public.exam_attempts; delete from public.exam_papers;');
});

describe('starting', () => {
  it('stores the paper the first time and starts a timed attempt from the database clock', async () => {
    const s = await start();
    assert.equal(s.status, 'in_progress');
    assert.equal(s.mode, 'exam');
    assert.equal(s.count, 4);
    assert.equal(s.result, null);
    const left = (new Date(s.deadlineAt) - new Date(s.serverNow)) / 60000;
    assert.ok(left > 9.9 && left <= 10, `minutes left: ${left}`);
    assert.equal((await one('select count(*)::int as n from public.exam_questions')).n, 4);
  });

  it('returns the same attempt when the phone starts it again with the same id', async () => {
    const a = await start();
    const b = await start();
    assert.equal(a.id, b.id);
    assert.equal((await one('select count(*)::int as n from public.exam_attempts')).n, 1);
  });

  it('reuses the stored paper for a second attempt, and refuses a paper whose questions changed', async () => {
    const a = await start('user_a', { client: 'client_0001' });
    const b = await start('user_a', { client: 'client_0002', mode: 'learning', minutes: null });
    assert.notEqual(a.id, b.id);
    assert.equal(b.deadlineAt, null);
    assert.equal((await one('select count(*)::int as n from public.exam_papers')).n, 1);
    const changed = QUESTIONS();
    changed[0].correct = 3;
    assert.deepEqual(await start('user_a', { client: 'client_0003', questions: changed }), { error: 'paper_changed' });
  });

  it('keeps each student\'s papers apart even with the same ref', async () => {
    await start('user_a');
    const other = QUESTIONS();
    other[1].prompt = 'SYNTHETIC different';
    const s = await start('user_b', { questions: other });
    assert.equal(s.status, 'in_progress');
    assert.equal((await one('select count(*)::int as n from public.exam_papers')).n, 2);
  });

  it('refuses broken input', async () => {
    assert.deepEqual(await start('user_a', { mode: 'speedrun' }), { error: 'bad_request' });
    assert.deepEqual(await start('user_a', { client: 'x' }), { error: 'bad_request' });
    assert.deepEqual(await start('user_a', { minutes: null }), { error: 'bad_request' });
    assert.deepEqual(await start('user_a', { questions: [] }), { error: 'bad_request' });
    const bad = QUESTIONS();
    bad[0].correct = 7;
    assert.deepEqual(await start('user_a', { questions: bad }), { error: 'bad_request' });
    assert.deepEqual(await start('user_a', { paper: paper({ path: 'MBA' }) }), { error: 'bad_request' });
  });
});

describe('saving answers', () => {
  it('keeps the newest answer per question, whatever order the batches arrive in', async () => {
    const s = await start();
    let r = await call('ex_save', 'user_a', s.id, [ans(0, 1, 5), ans(1, 2, 6, true)]);
    assert.equal(r.saved, 2);
    r = await call('ex_save', 'user_a', s.id, [ans(0, 3, 4)]);
    assert.equal(r.saved, 0);
    assert.deepEqual(r.answers.map((a) => [a.idx, a.choice, a.flagged]), [[0, 1, false], [1, 2, true]]);
    r = await call('ex_save', 'user_a', s.id, [ans(0, null, 7)]);
    assert.equal(r.answers[0].choice, null);
  });

  it('ignores answers to questions that do not exist', async () => {
    const s = await start();
    const r = await call('ex_save', 'user_a', s.id, [ans(9, 1, 1), ans(-1, 1, 2), ans(2, 9, 3), { idx: 'x', seq: 4 }]);
    assert.equal(r.saved, 0);
  });

  it('does not let one student touch another\'s attempt', async () => {
    const s = await start();
    assert.deepEqual(await call('ex_save', 'user_b', s.id, [ans(0, 1, 1)]), { error: 'not_found' });
    assert.deepEqual(await call('ex_submit', 'user_b', s.id, []), { error: 'not_found' });
    assert.deepEqual(await call('ex_attempt', 'user_b', s.id), { error: 'not_found' });
  });
});

describe('handing in', () => {
  it('marks on the server, with right, wrong, blank and a result by topic', async () => {
    const s = await start();
    // Right answers are 0, 1, 2, 3 (i % 4).
    const r = await call('ex_submit', 'user_a', s.id, [ans(0, 0, 1), ans(1, 3, 2), ans(2, 2, 3)]);
    assert.equal(r.status, 'submitted');
    assert.equal(r.submittedBy, 'student');
    assert.equal(r.result.score, 2);
    assert.equal(r.result.max, 4);
    assert.equal(r.result.right, 2);
    assert.equal(r.result.wrong, 1);
    assert.equal(r.result.blank, 1);
    assert.deepEqual(r.result.topics, [
      { topic: 'Algebra', right: 1, total: 2 },
      { topic: 'Probability', right: 1, total: 2 },
    ]);
    assert.deepEqual(r.result.answers[1], { idx: 1, choice: 3, correct: 1, right: false });
  });

  it('returns the stored result when handed in twice, and saves nothing after', async () => {
    const s = await start();
    const first = await call('ex_submit', 'user_a', s.id, [ans(0, 0, 1)]);
    const again = await call('ex_submit', 'user_a', s.id, [ans(1, 1, 2)]);
    assert.equal(again.result.score, first.result.score);
    const saved = await call('ex_save', 'user_a', s.id, [ans(2, 2, 3)]);
    assert.equal(saved.closed, true);
    assert.equal(saved.saved, 0);
  });

  it('hides the right answers until the attempt is handed in', async () => {
    const s = await start();
    const r = await call('ex_attempt', 'user_a', s.id);
    assert.equal(r.result, null);
    assert.ok(!JSON.stringify(r).includes('"correct"'));
  });

  it('accepts late answers within the grace, then hands the attempt in when time is up', async () => {
    const s = await start();
    await db.query("update public.exam_attempts set deadline_at = now() - interval '1 minute' where id = $1", [s.id]);
    const late = await call('ex_save', 'user_a', s.id, [ans(0, 0, 1)]);
    assert.equal(late.saved, 1);
    await db.query("update public.exam_attempts set deadline_at = now() - interval '5 minutes' where id = $1", [s.id]);
    const r = await call('ex_attempt', 'user_a', s.id);
    assert.equal(r.status, 'submitted');
    assert.equal(r.submittedBy, 'time');
    assert.equal(r.result.score, 1);
    const tooLate = await call('ex_save', 'user_a', s.id, [ans(1, 1, 2)]);
    assert.equal(tooLate.saved, 0);
  });

  it('never runs out of time in Learning mode', async () => {
    const s = await start('user_a', { mode: 'learning', minutes: null });
    await db.query("update public.exam_attempts set started_at = now() - interval '3 days' where id = $1", [s.id]);
    assert.equal((await call('ex_attempt', 'user_a', s.id)).status, 'in_progress');
  });

  it('lists handed-in attempts, newest first', async () => {
    const a = await start('user_a', { client: 'client_0001' });
    await call('ex_submit', 'user_a', a.id, [ans(0, 0, 1)]);
    await start('user_a', { client: 'client_0002' });
    const h = await call('ex_history', 'user_a', 10);
    assert.equal(h.length, 1);
    assert.equal(h[0].subject, 'Mathematics');
    assert.equal(h[0].score, 1);
    assert.equal(h[0].maxScore, 4);
  });
});

describe('account deletion', () => {
  it('removes the student\'s papers, attempts and answers and nobody else\'s', async () => {
    const a = await start('user_a');
    await call('ex_save', 'user_a', a.id, [ans(0, 0, 1)]);
    await start('user_b');
    assert.equal(await call('ex_delete_user', 'user_a'), 1);
    assert.equal((await one("select count(*)::int as n from public.exam_papers where owner_id = 'user_a'")).n, 0);
    assert.equal((await one('select count(*)::int as n from public.exam_answers')).n, 0);
    assert.equal((await one('select count(*)::int as n from public.exam_attempts')).n, 1);
  });
});
