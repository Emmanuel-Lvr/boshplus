// Migration 0010: the study-time log becomes one more synced document. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0010_sync_study_log.sql');

let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const put = (user, key, base, data) => call('select public.sync_put($1, $2, $3, $4::jsonb) as r', [user, key, base, JSON.stringify(data)]);
const LOG = { days: { '2026-07-19': { by: { dphone1: [1800, 1789000000000] } } }, weeklyGoal: 150, goalAt: 0 };

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(read('0006_sync_revision.sql'));
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.user_data');
});

describe('before the migration', () => {
  it('refuses a study log document (this is why the app must tolerate it)', async () => {
    await assert.rejects(put('user_aaaa', 'studylog', 0, LOG), /check constraint|user_data_key_check/i);
  });
});

describe('the study log migration', () => {
  it('accepts a study log document, saves on top of its version, and leaves the other documents alone', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 5 });
    await put('user_aaaa', 'revision', 0, { cards: {} });
    await db.exec(MIGRATION);
    assert.deepEqual(await put('user_aaaa', 'studylog', 0, LOG), { ok: true, version: 1 });
    assert.deepEqual(await put('user_aaaa', 'studylog', 1, { days: {}, weeklyGoal: 120, goalAt: 5 }), { ok: true, version: 2 });
    assert.deepEqual(await put('user_aaaa', 'studylog', 1, LOG), { ok: false, version: 2, data: { days: {}, weeklyGoal: 120, goalAt: 5 }, updated_at: (await call("select public.sync_get_all('user_aaaa') -> 'studylog' -> 'updated_at' as r")) });
    assert.deepEqual(await call("select public.sync_get_all('user_aaaa') -> 'progress' -> 'data' as r"), { totalXp: 5 });
    assert.deepEqual(await call("select public.sync_get_all('user_aaaa') -> 'revision' -> 'data' as r"), { cards: {} });
  });

  it('still refuses an unknown document name', async () => {
    await db.exec(MIGRATION);
    await assert.rejects(put('user_aaaa', 'secrets', 0, {}), /check constraint|user_data_key_check/i);
  });

  it('keeps students apart', async () => {
    await db.exec(MIGRATION);
    await put('user_aaaa', 'studylog', 0, LOG);
    assert.equal(await call("select public.sync_get_all('user_bbbb') -> 'studylog' as r"), null);
  });

  it('can be run twice, and keeps exactly one constraint on the key column', async () => {
    await db.exec(MIGRATION);
    await db.exec(MIGRATION);
    const { rows } = await db.query("select count(*)::int as n from pg_constraint where conrelid = 'public.user_data'::regclass and conname = 'user_data_key_check'");
    assert.equal(rows[0].n, 1);
  });

  it('lists the names it accepts, and every one of them can be saved', async () => {
    await db.exec(MIGRATION);
    const keys = await call('select public.sync_doc_keys() as r');
    assert.deepEqual([...keys].sort(), ['chats', 'mistakes', 'profile', 'progress', 'revision', 'settings', 'studylog']);
    for (const key of keys) assert.equal((await put('user_bbbb', key, 0, {})).ok, true);
  });

  it('reports itself as run, for the setup checker', async () => {
    await db.exec(MIGRATION);
    assert.equal(await call('select public.sync_study_log_ready() as r'), true);
  });

  it('is removed with the rest of an account that is deleted', async () => {
    await db.exec(MIGRATION);
    await put('user_aaaa', 'studylog', 0, LOG);
    await call("select public.sync_delete_user('user_aaaa') as r");
    assert.equal(await call("select public.sync_get_all('user_aaaa') -> 'studylog' as r"), null);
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
