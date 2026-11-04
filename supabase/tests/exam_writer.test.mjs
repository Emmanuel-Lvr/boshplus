// The Exam Centre's paper writer migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');

let db;
const call = async (fn, ...args) => {
  const marks = args.map((a, i) => (a !== null && typeof a === 'object' ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',');
  const values = args.map((a) => (a !== null && typeof a === 'object' ? JSON.stringify(a) : a));
  return (await db.query(`select public.${fn}(${marks}) as r`, values)).rows[0].r;
};
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];

// SYNTHETIC content only.
const blueprint = (n = 2, count = 5) => Array.from({ length: n }, (_, i) => ({ topic: `Topic ${i}`, hint: `Covers ${i}`, count }));
const job = (over = {}) => ({ path: 'HND', subjectId: 'hnd-math', subject: 'Mathematics', kind: 'mock', language: 'en', questionCount: 10, durationMin: 20, blueprint: blueprint(), free: true, model: { provider: 'test' }, ...over });
const questions = (batch, n = 5) => Array.from({ length: n }, (_, i) => ({ prompt: `SYNTHETIC b${batch} q${i}?`, options: ['A', 'B', 'C', 'D'], correct: i % 4, explanation: 'Because.', hint: 'Think.', verified: true }));
const create = (user = 'user_a', over = {}, client = 'job_client_1', daily = 6) => call('ex_job_create', user, job(over), client, daily);
const writeAll = async (user, id, batches = 2, n = 5) => {
  for (let i = 0; i < batches; i++) {
    const c = await call('ex_job_claim', user, id);
    await call('ex_job_put_batch', user, id, c.batch, questions(c.batch, n), 1, 1, { provider: 'test', model: 'm1' });
  }
};

before(async () => {
  db = new PGlite();
  await db.exec(read('0017_exam_attempts.sql'));
  await db.exec(read('0018_exam_writer.sql'));
  // Safe to run again.
  await db.exec(read('0018_exam_writer.sql'));
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('delete from public.exam_jobs; delete from public.exam_attempts; delete from public.exam_papers;');
});

describe('starting a paper', () => {
  it('records the blueprint and returns the same job for the same client id', async () => {
    const a = await create();
    const b = await create();
    assert.equal(a.id, b.id);
    assert.equal(a.status, 'writing');
    assert.deepEqual(a.topics, ['Topic 0', 'Topic 1']);
    assert.equal(a.batches, 2);
    assert.equal(a.done, 0);
  });

  it('keeps to the daily limit', async () => {
    await create('user_a', {}, 'job_client_1', 2);
    await create('user_a', {}, 'job_client_2', 2);
    assert.deepEqual(await create('user_a', {}, 'job_client_3', 2), { error: 'quota' });
    assert.equal((await create('user_b', {}, 'job_client_3', 2)).status, 'writing');
  });

  it('refuses broken input', async () => {
    assert.deepEqual(await create('user_a', { kind: 'speedrun' }), { error: 'bad_request' });
    assert.deepEqual(await create('user_a', { questionCount: 500 }), { error: 'bad_request' });
    assert.deepEqual(await create('user_a', {}, 'x'), { error: 'bad_request' });
  });
});

describe('writing it batch by batch', () => {
  it('hands out each batch once while it is being written, and again once the claim runs out', async () => {
    const j = await create();
    const first = await call('ex_job_claim', 'user_a', j.id);
    const second = await call('ex_job_claim', 'user_a', j.id);
    assert.equal(first.batch, 0);
    assert.equal(first.topic, 'Topic 0');
    assert.equal(first.count, 5);
    assert.equal(second.batch, 1);
    assert.equal((await call('ex_job_claim', 'user_a', j.id)).batch, null, 'both batches are being written');
    await db.query(`update public.exam_jobs set claims = jsonb_set(claims, '{0}', to_jsonb(now() - interval '1 second')) where id = $1`, [j.id]);
    assert.equal((await call('ex_job_claim', 'user_a', j.id)).batch, 0);
  });

  it('stores a batch once and never replaces it', async () => {
    const j = await create();
    await call('ex_job_put_batch', 'user_a', j.id, 0, questions(0), 2, 1, null);
    const again = await call('ex_job_put_batch', 'user_a', j.id, 0, questions(0, 3), 0, 0, null);
    assert.equal(again.written, 5);
    assert.equal(again.done, 1);
    assert.equal(again.dropped, 2);
    assert.equal(again.replaced, 1);
  });

  it('releases the claim when nothing usable came back', async () => {
    const j = await create();
    const c = await call('ex_job_claim', 'user_a', j.id);
    await call('ex_job_put_batch', 'user_a', j.id, c.batch, [], 0, 0, null);
    assert.equal((await call('ex_job_claim', 'user_a', j.id)).batch, 0);
  });

  it('skips malformed questions', async () => {
    const j = await create();
    const qs = questions(0);
    qs[1].correct = 9;
    const r = await call('ex_job_put_batch', 'user_a', j.id, 0, qs, 0, 0, null);
    assert.equal(r.written, 4);
  });

  it('keeps students apart', async () => {
    const j = await create();
    assert.deepEqual(await call('ex_job_claim', 'user_b', j.id), { error: 'not_found' });
    assert.deepEqual(await call('ex_job_put_batch', 'user_b', j.id, 0, questions(0), 0, 0, null), { error: 'not_found' });
    assert.deepEqual(await call('ex_job', 'user_b', j.id), { error: 'not_found' });
    assert.deepEqual(await call('ex_paper', 'user_b', 'job-x'), { error: 'not_found' });
  });
});

describe('finishing', () => {
  it('waits for every batch, then makes one fixed paper with the topics mixed', async () => {
    const j = await create();
    await writeAll('user_a', j.id, 1);
    assert.equal((await call('ex_job_finish', 'user_a', j.id)).status, 'writing');
    await writeAll('user_a', j.id, 1);
    const done = await call('ex_job_finish', 'user_a', j.id);
    assert.equal(done.status, 'ready');
    assert.match(done.paperRef, /^job-[0-9a-f]{32}$/);
    const paper = await call('ex_paper', 'user_a', done.paperRef);
    assert.equal(paper.questions.length, 10);
    assert.equal(paper.label, 'Mock exam 1');
    assert.equal(paper.free, true);
    assert.deepEqual(paper.questions.slice(0, 4).map((q) => q.topic), ['Topic 0', 'Topic 1', 'Topic 0', 'Topic 1']);
    assert.equal(paper.questions[0].hint, 'Think.');
    const again = await call('ex_job_finish', 'user_a', j.id);
    assert.equal(again.paperRef, done.paperRef);
    assert.equal((await one('select count(*)::int as n from public.exam_papers')).n, 1);
  });

  it('fails instead of making a thin paper', async () => {
    const j = await create();
    await writeAll('user_a', j.id, 2, 3);
    const r = await call('ex_job_finish', 'user_a', j.id);
    assert.equal(r.status, 'failed');
    assert.equal(r.error, 'too_few');
  });

  it('starts an attempt at a stored paper without the phone sending the questions, then marks it with topics', async () => {
    const j = await create();
    await writeAll('user_a', j.id);
    const done = await call('ex_job_finish', 'user_a', j.id);
    const s = await call('ex_start_stored', 'user_a', done.paperRef, 'exam', 'attempt_00001', 20);
    assert.equal(s.status, 'in_progress');
    assert.equal(s.count, 10);
    const r = await call('ex_submit', 'user_a', s.id, [{ idx: 0, choice: 0, seq: 1 }]);
    assert.equal(r.result.score, 1);
    assert.equal(r.result.topics.length, 2);
    assert.deepEqual(await call('ex_start_stored', 'user_b', done.paperRef, 'exam', 'attempt_00002', 20), { error: 'not_found' });
  });

  it('cancels a job still being written, and nothing more is written after', async () => {
    const j = await create();
    const r = await call('ex_job_cancel', 'user_a', j.id);
    assert.equal(r.status, 'cancelled');
    assert.equal((await call('ex_job_claim', 'user_a', j.id)).batch, null);
  });

  it('counts the papers a student has had written for a subject', async () => {
    await create('user_a', {}, 'job_client_1');
    await create('user_a', { subjectId: 'hnd-other' }, 'job_client_2');
    assert.equal(await call('ex_papers_for', 'user_a', 'hnd-math'), 1);
  });

  it('removes jobs on account deletion', async () => {
    const j = await create();
    await writeAll('user_a', j.id);
    await call('ex_job_finish', 'user_a', j.id);
    await call('ex_delete_user', 'user_a');
    assert.equal((await one('select count(*)::int as n from public.exam_jobs')).n, 0);
    assert.equal((await one('select count(*)::int as n from public.exam_papers')).n, 0);
  });
});
