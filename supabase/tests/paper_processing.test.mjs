// The paper-processing migration (0015) on top of the library (0014), on a real (in-process) Postgres. SYNTHETIC data only.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const LIBRARY = read('0014_past_papers.sql');
const PROCESSING = read('0015_paper_processing.sql');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;

let n = 0;
const hex = (len, seed) => seed.toString(16).padStart(8, '0').repeat(Math.ceil(len / 8)).slice(0, len);
const paper = (id, extra = {}) => {
  n += 1;
  return {
    id, academic_path: 'HND', subject_id: null, subject_name: 'Synthetic Algorithms', subject_code: null, specialty_ids: [], exam_year: 2099,
    exam_session: null, paper_number: '1', kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, page_count: 4,
    bytes: 5000, sha256: hex(64, n * 7919), md5: hex(32, n * 104729), storage_path: `papers/${id.slice(3)}.pdf`, access: 'free', source: 'manual', ...extra,
  };
};
const upsert = (p) => call('select public.paper_upsert($1::jsonb) as r', [JSON.stringify(p)]);
const publish = (id) => call("select public.paper_review($1, 'publish', 'tester', '{\"level\": true, \"subject\": true, \"year\": true}'::jsonb, 'own', 'synthetic') as r", [id]);
const claim = (worker = 'w1', limit = 5) => call('select public.paper_job_claim($1, $2, 600) as r', [worker, limit]);
const complete = (job, result, worker = 'w1') => call('select public.paper_job_complete($1, $2, $3::jsonb) as r', [job, worker, JSON.stringify(result)]);
const fail = (job, error, retryable = true, worker = 'w1') => call('select public.paper_job_fail($1, $2, $3, $4) as r', [job, worker, error, retryable]);
const jobs = async () => (await db.query('select paper_id, status, attempts, pipeline_version from public.paper_jobs order by id')).rows;
const OUT = (path, md5 = 'c'.repeat(32)) => ({ path, sha256: 'd'.repeat(64), md5, bytes: 7000, pages: 4 });

before(async () => {
  db = new PGlite();
  await db.exec(LIBRARY);
  await db.exec(PROCESSING);
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('truncate public.past_papers, public.past_paper_downloads, public.paper_jobs cascade');
});

describe('paper processing', () => {
  it('runs twice, and on top of 0014 run again', async () => {
    await db.exec(PROCESSING);
    await db.exec(LIBRARY);
    await db.exec(PROCESSING);
  });

  it('queues a new paper by itself, once', async () => {
    await upsert(paper('pp_test_a'));
    await publish('pp_test_a');
    assert.deepEqual(await jobs(), [{ paper_id: 'pp_test_a', status: 'pending', attempts: 0, pipeline_version: 1 }]);
    assert.equal(await call('select public.paper_jobs_enqueue(1) as r'), 0, 'already queued');
    assert.equal(await call('select public.paper_jobs_enqueue(2) as r'), 1, 'a new pipeline version queues it again');
  });

  it('gives each job to one worker, and serves the enhanced copy only after a completed job', async () => {
    await upsert(paper('pp_test_a'));
    await publish('pp_test_a');
    const [c] = await claim('w1');
    assert.equal(c.paper.storagePath, 'papers/test_a.pdf');
    assert.deepEqual(await claim('w2'), [], 'nothing left for a second worker');
    await assert.rejects(complete(c.job.id, { status: 'completed', output: OUT('enhanced/v1/HND/A/2099/A_BoshPlus.pdf') }, 'w2'), /not held by w2/);

    const before = await call("select public.paper_get('HND', 'pp_test_a') as r");
    assert.equal(before.storagePath, 'papers/test_a.pdf');
    assert.deepEqual(await complete(c.job.id, { status: 'completed', classification: 'scanned', ocrStatus: 'done', latexStatus: 'skipped', report: { ok: true }, output: OUT('enhanced/v1/HND/A/2099/A_BoshPlus.pdf') }), { applied: true, replacedPath: null });
    const got = await call("select public.paper_get('HND', 'pp_test_a') as r");
    assert.equal(got.storagePath, 'enhanced/v1/HND/A/2099/A_BoshPlus.pdf');
    assert.equal(got.paper.md5, 'c'.repeat(32));
    assert.equal(got.paper.bytes, 7000);
    assert.equal(got.paper.enhanced, true);
    assert.equal(got.paper.version, 2, 'phones are offered the new copy');
    const check = await call("select public.paper_check('HND', array['pp_test_a']) as r");
    assert.equal(check[0].md5, 'c'.repeat(32));
  });

  it('keeps serving the original for a job that needs review', async () => {
    await upsert(paper('pp_test_a'));
    await publish('pp_test_a');
    const [c] = await claim();
    assert.deepEqual(await complete(c.job.id, { status: 'needs_review', report: { problems: ['ink lost on page 2'] } }), { applied: false, replacedPath: null });
    assert.equal((await call("select public.paper_get('HND', 'pp_test_a') as r")).storagePath, 'papers/test_a.pdf');
    assert.equal(await call('select public.paper_jobs_retry(null) as r'), 1);
    assert.equal((await jobs())[0].status, 'pending');
  });

  it('retries errors with a wait, then gives up', async () => {
    await upsert(paper('pp_test_a'));
    let [c] = await claim();
    assert.equal(await fail(c.job.id, 'network down'), 'pending');
    assert.deepEqual(await claim(), [], 'waits before the next try');
    await db.exec("update public.paper_jobs set next_attempt_at = now() - interval '1 second'");
    [c] = await claim();
    assert.equal(c.job.attempts, 2);
    assert.equal(await fail(c.job.id, 'network down'), 'pending');
    await db.exec("update public.paper_jobs set next_attempt_at = now() - interval '1 second'");
    [c] = await claim();
    assert.equal(await fail(c.job.id, 'network down'), 'failed', 'third attempt was the last');
    await upsert(paper('pp_test_b'));
    [c] = await claim();
    assert.equal(await fail(c.job.id, 'not a PDF', false), 'failed', 'a permanent error is not retried');
  });

  it('gives a crashed worker\'s job to another after its lease', async () => {
    await upsert(paper('pp_test_a'));
    const [c] = await claim('w1');
    await db.exec("update public.paper_jobs set locked_until = now() - interval '1 second'");
    const [again] = await claim('w2');
    assert.equal(again.job.id, c.job.id);
    await assert.rejects(complete(c.job.id, { status: 'completed', output: OUT('enhanced/v1/x/x_BoshPlus.pdf') }, 'w1'), /not held by w1/);
  });

  it('never applies a copy made from a file the paper no longer has, and a new file stops the old copy', async () => {
    const p = paper('pp_test_a');
    await upsert(p);
    await publish('pp_test_a');
    const [c] = await claim();
    await upsert({ ...p, sha256: 'e'.repeat(64), md5: 'f'.repeat(32), storage_path: 'papers/test_a.v2.pdf' });
    assert.deepEqual(await complete(c.job.id, { status: 'completed', output: OUT('enhanced/v1/a_BoshPlus.pdf') }), { applied: false, replacedPath: null });
    assert.equal((await db.query("select count(*)::int c from public.paper_jobs where paper_id = 'pp_test_a' and status = 'pending'")).rows[0].c, 1, 'the new file is queued');

    // Serve an enhanced copy, then change the file: the copy stops at once.
    await publish('pp_test_a');
    const [c2] = await claim();
    await complete(c2.job.id, { status: 'completed', output: OUT('enhanced/v1/a2_BoshPlus.pdf') });
    await upsert({ ...p, sha256: '1'.repeat(64), md5: '2'.repeat(32), storage_path: 'papers/test_a.v3.pdf' });
    const row = (await db.query("select enhanced_path, status from public.past_papers where id = 'pp_test_a'")).rows[0];
    assert.deepEqual(row, { enhanced_path: null, status: 'needs_review' });
  });

  it('refuses a bad output path', async () => {
    await upsert(paper('pp_test_a'));
    const [c] = await claim();
    await assert.rejects(complete(c.job.id, { status: 'completed', output: OUT('papers/../secret.pdf') }), /past_papers_enhanced_shape/);
  });

  it('never lets two papers share an output file, and lists every paper page by page', async () => {
    await upsert(paper('pp_test_a'));
    await upsert(paper('pp_test_b'));
    const cs = await claim('w1', 5);
    const a = cs.find((x) => x.paper.id === 'pp_test_a');
    await complete(a.job.id, { status: 'completed', output: OUT('enhanced/v1/HND/X/2099/HND_X_2099_BoshPlus.pdf') });
    assert.equal(await call("select public.paper_output_path_free('enhanced/v1/HND/X/2099/HND_X_2099_BoshPlus.pdf', 'pp_test_b') as r"), false);
    assert.equal(await call("select public.paper_output_path_free('enhanced/v1/HND/X/2099/HND_X_2099_BoshPlus.pdf', 'pp_test_a') as r"), true);
    const b = cs.find((x) => x.paper.id === 'pp_test_b');
    await assert.rejects(complete(b.job.id, { status: 'completed', output: OUT('enhanced/v1/HND/X/2099/HND_X_2099_BoshPlus.pdf') }), /past_papers_enhanced_path/);

    const first = await call('select public.paper_inventory(null, 1) as r');
    assert.deepEqual(first.items.map((i) => i.id), ['pp_test_a']);
    assert.equal(first.items[0].job.status, 'completed');
    const second = await call('select public.paper_inventory($1, 1) as r', [first.next]);
    assert.deepEqual(second.items.map((i) => i.id), ['pp_test_b']);
    assert.equal(second.next, null);
  });

  it('sums it all up for the owner', async () => {
    await upsert(paper('pp_test_a'));
    await upsert(paper('pp_test_b', { academic_path: 'GCE_OL', subject_id: 'ol-math', subject_name: 'Mathematics' }));
    await upsert(paper('pp_test_c'));
    await call("select public.paper_review('pp_test_c', 'reject', 'tester', '{}'::jsonb, null, 'synthetic') as r");
    const cs = await claim('w1', 5);
    await complete(cs.find((x) => x.paper.id === 'pp_test_a').job.id, { status: 'completed', output: OUT('enhanced/v1/a_BoshPlus.pdf') });
    await fail(cs.find((x) => x.paper.id === 'pp_test_b').job.id, 'boom', false);
    const s = await call('select public.paper_processing_summary() as r');
    assert.equal(s.papers, 3);
    assert.deepEqual(s.skipped, { rejected: 1, withdrawn: 0 });
    assert.equal(s.byStatus.completed, 1);
    assert.equal(s.byStatus.failed, 1);
    assert.equal(s.serving, 1);
    assert.equal(s.outputBytes, 7000);
    assert.deepEqual(s.byLevel.GCE_OL, { failed: 1 });
    assert.equal(s.errors[0].error, 'boom');
  });
});
