// The website stats migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0013_website_stats.sql');
let db;
const stats = async () => (await db.query('select public.website_stats() as r')).rows[0].r;
const progress = (user, data) => db.query("insert into public.user_data (user_id, key, data) values ($1, 'progress', $2)", [user, JSON.stringify(data)]);

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.user_data');
});

describe('setup', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });
  it('says clearly when run before 0001', async () => {
    const lone = new PGlite();
    try {
      await assert.rejects(lone.exec(MIGRATION), /Run 0001_user_data\.sql first/);
    } finally {
      await lone.close();
    }
  });
});

describe('website_stats', () => {
  it('is zero on an empty database', async () => {
    assert.deepEqual(await stats(), { students: 0, answered: 0 });
  });

  it('counts students with XP and adds up answers across paths', async () => {
    await progress('user_ada1', { totalXp: 120, pathStats: { GCE_AL: { answered: 30, correct: 20 }, GCE_OL: { answered: 5, correct: 5 } } });
    await progress('user_ben2', { totalXp: 10, pathStats: { GCE_OL: { answered: 7, correct: 1 } } });
    await progress('user_cy003', { totalXp: 0, pathStats: {} });
    await db.query("insert into public.user_data (user_id, key, data) values ('user_ada1', 'settings', $1)", [JSON.stringify({ totalXp: 999, pathStats: { GCE_AL: { answered: 999 } } })]);
    assert.deepEqual(await stats(), { students: 2, answered: 42 });
  });

  it('ignores malformed numbers and caps one account', async () => {
    await progress('user_ada1', { totalXp: 'lots', pathStats: { GCE_AL: { answered: 'many' }, GCE_OL: 4, HND: { answered: -3 } } });
    await progress('user_ben2', { totalXp: 5, pathStats: { GCE_AL: { answered: 90000 }, GCE_OL: { answered: 90000 } } });
    await progress('user_cy003', { totalXp: 5, pathStats: { GCE_AL: { answered: 1e12 } } });
    await progress('user_dee4', { totalXp: 5, pathStats: [1, 2] });
    assert.deepEqual(await stats(), { students: 3, answered: 100000 });
  });
});
