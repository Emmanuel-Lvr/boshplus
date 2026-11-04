// The Exam Centre's tables and functions (0017-0019) are closed to Supabase's public roles, run on a real (in-process)
// Postgres with stand-ins for those roles: a student's app can never read another student's attempts, papers, jobs or
// reports straight from the database, only through our server, which signs in as the service role.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');

let db;

before(async () => {
  db = new PGlite();
  // Supabase's roles, as they exist on a real project (the migrations lock them out only where they exist).
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `);
  for (const f of ['0017_exam_attempts.sql', '0018_exam_writer.sql', '0019_paper_reports.sql']) await db.exec(read(f));
  // Some SYNTHETIC data to try to reach.
  await db.query(
    `select public.ex_start('user_a', $1::jsonb, $2::jsonb, 'learning', 'client_lock_1', null)`,
    [JSON.stringify({ ref: 'ai-x', source: 'ai', path: 'HND', subjectId: 'hnd-x', subject: 'X', label: 'P1', durationMin: 5 }), JSON.stringify([{ ref: 'q', prompt: 'SYNTHETIC?', options: ['A', 'B'], correct: 0, explanation: '' }])],
  );
  await db.query(`select public.pr_report('user_a', 'official', 'pp_1', 'other', 'SYNTHETIC note', 'P')`);
});
after(async () => db.close());

const as = async (role, sql) => {
  await db.exec(`set role ${role}`);
  try {
    return await db.query(sql);
  } finally {
    await db.exec('reset role');
  }
};

const TABLES = ['exam_papers', 'exam_questions', 'exam_attempts', 'exam_answers', 'exam_jobs', 'exam_job_questions', 'paper_reports'];
const CALLS = [
  "select public.ex_history('user_a', 10)",
  "select public.ex_paper('user_a', 'ai-x')",
  "select public.ex_delete_user('user_a')",
  "select public.pr_reports_open(10)",
  "select public.ex_job_create('user_b', '{}'::jsonb, 'client_lock_2', 5)",
];

describe('the public roles', () => {
  for (const role of ['anon', 'authenticated']) {
    it(`${role} cannot read any Exam Centre table`, async () => {
      for (const t of TABLES) await assert.rejects(as(role, `select * from public.${t}`), /permission denied/, `${role} read ${t}`);
    });

    it(`${role} cannot write any Exam Centre table`, async () => {
      await assert.rejects(as(role, "insert into public.paper_reports (user_id, source, ref, reason) values ('x', 'official', 'p', 'other')"), /permission denied/);
      await assert.rejects(as(role, "update public.exam_attempts set score = 100"), /permission denied/);
      await assert.rejects(as(role, 'delete from public.exam_papers'), /permission denied/);
    });

    it(`${role} cannot call any Exam Centre function`, async () => {
      for (const sql of CALLS) await assert.rejects(as(role, sql), /permission denied/, `${role}: ${sql}`);
    });
  }

  it('has row-level security switched on for every Exam Centre table', async () => {
    const r = await db.query(`select relname, relrowsecurity from pg_class where relname = any($1)`, [TABLES]);
    assert.equal(r.rows.length, TABLES.length);
    assert.ok(r.rows.every((x) => x.relrowsecurity), JSON.stringify(r.rows));
  });

  it('still works for the server', async () => {
    assert.equal((await db.query("select public.ex_history('user_a', 10) as r")).rows[0].r.length, 0);
    assert.equal((await db.query('select count(*)::int as n from public.paper_reports')).rows[0].n, 1);
  });
});
