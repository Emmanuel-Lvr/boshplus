// "Report a problem" with a paper, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0019_paper_reports.sql', import.meta.url), 'utf8');

let db;
const call = async (fn, ...args) => {
  const marks = args.map((_, i) => `$${i + 1}`).join(',');
  return (await db.query(`select public.${fn}(${marks}) as r`, args)).rows[0].r;
};
const report = (user, ref = 'pp_1', reason = 'missing_pages', note = '', source = 'official') => call('pr_report', user, source, ref, reason, note, 'SYNTHETIC paper');

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
  await db.exec(MIGRATION);
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('delete from public.paper_reports;');
});

describe('reporting a paper', () => {
  it('takes one report per student, paper and reason', async () => {
    assert.deepEqual(await report('user_a'), { ok: true, already: false });
    assert.deepEqual(await report('user_a'), { ok: true, already: true });
    assert.deepEqual(await report('user_a', 'pp_1', 'wrong_details'), { ok: true, already: false });
  });

  it('refuses unknown reasons and sources, and too many reports in a day', async () => {
    assert.deepEqual(await report('user_a', 'pp_1', 'boring'), { error: 'bad_request' });
    assert.deepEqual(await report('user_a', 'pp_1', 'other', '', 'forum'), { error: 'bad_request' });
    for (let i = 0; i < 20; i++) await report('user_b', `pp_${i}`);
    assert.deepEqual(await report('user_b', 'pp_99'), { error: 'slow_down' });
  });

  it('lists open reports grouped by paper and reason, with how many students and their latest notes', async () => {
    await report('user_a', 'pp_1', 'missing_pages', 'Page 4 is blank');
    await report('user_b', 'pp_1', 'missing_pages');
    await report('user_c', 'job-abc#q1-0', 'wrong_answer', 'B is right', 'ai');
    const open = await call('pr_reports_open', 50);
    assert.equal(open.length, 2);
    const pages = open.find((r) => r.ref === 'pp_1');
    assert.equal(pages.students, 2);
    assert.deepEqual(pages.notes, ['Page 4 is blank']);
    assert.ok(!JSON.stringify(open).includes('user_'), 'no student ids leave the database');
  });

  it('resolves a paper\'s reports for a reason, and the same student does not send the same one again', async () => {
    await report('user_a');
    await report('user_b');
    assert.equal(await call('pr_resolve', 'official', 'pp_1', 'missing_pages'), 2);
    assert.equal((await call('pr_reports_open', 50)).length, 0);
    assert.deepEqual(await report('user_a'), { ok: true, already: true });
  });

  it('removes a student\'s reports on account deletion', async () => {
    await report('user_a');
    await report('user_b');
    assert.equal(await call('pr_delete_user', 'user_a'), 1);
  });
});
