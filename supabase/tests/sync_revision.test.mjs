// Migration 0006: the review schedule becomes one more synced document. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const SYNC = read('0001_user_data.sql');
const MIGRATION = read('0006_sync_revision.sql');

let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const put = (user, key, base, data) => call('select public.sync_put($1, $2, $3, $4::jsonb) as r', [user, key, base, JSON.stringify(data)]);

before(async () => {
  db = new PGlite();
  await db.exec(SYNC);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.user_data');
});

describe('before the migration', () => {
  it('refuses a revision document (this is why the app must tolerate it)', async () => {
    await assert.rejects(put('user_aaaa', 'revision', 0, { cards: {} }), /check constraint|user_data_key_check/i);
  });
});

describe('the revision migration', () => {
  it('accepts a revision document, saves on top of its version, and leaves the other documents alone', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 5 });
    await db.exec(MIGRATION);
    assert.deepEqual(await put('user_aaaa', 'revision', 0, { cards: { a: { due: '2026-10-11' } } }), { ok: true, version: 1 });
    assert.deepEqual(await put('user_aaaa', 'revision', 1, { cards: {} }), { ok: true, version: 2 });
    const progress = await call("select public.sync_get_all('user_aaaa') -> 'progress' -> 'data' as r");
    assert.deepEqual(progress, { totalXp: 5 });
  });

  it('still refuses an unknown document name', async () => {
    await db.exec(MIGRATION);
    await assert.rejects(put('user_aaaa', 'secrets', 0, {}), /check constraint|user_data_key_check/i);
  });

  it('can be run twice, and keeps exactly one constraint on the key column', async () => {
    await db.exec(MIGRATION);
    await db.exec(MIGRATION);
    const { rows } = await db.query("select count(*)::int as n from pg_constraint where conrelid = 'public.user_data'::regclass and conname = 'user_data_key_check'");
    assert.equal(rows[0].n, 1);
    const { rows: all } = await db.query("select pg_get_constraintdef(oid) as d from pg_constraint where conrelid = 'public.user_data'::regclass and contype = 'c'");
    assert.equal(all.filter((r) => /key/.test(r.d) && !/user_id/.test(r.d) && !/jsonb_typeof/.test(r.d)).length, 1);
  });

  it('lists the names it accepts, and every one of them can be saved', async () => {
    await db.exec(MIGRATION);
    const keys = await call('select public.sync_doc_keys() as r');
    assert.deepEqual([...keys].sort(), ['chats', 'mistakes', 'profile', 'progress', 'revision', 'settings']);
    for (const key of keys) assert.equal((await put('user_aaaa', key, 0, {})).ok, true);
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
