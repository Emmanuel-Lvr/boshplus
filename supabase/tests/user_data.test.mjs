// The sync migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db   (Node's own test runner: PGlite is an ES module and does not load inside Jest.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0001_user_data.sql', import.meta.url), 'utf8');

let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const put = (user, key, base, data) => call('select public.sync_put($1, $2, $3, $4::jsonb) as r', [user, key, base, JSON.stringify(data)]);
const all = (user) => call('select public.sync_get_all($1) as r', [user]);

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.user_data');
});

describe('the sync migration', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('creates a document the first time (base 0), as version 1', async () => {
    assert.deepEqual(await put('user_aaaa', 'progress', 0, { totalXp: 120 }), { ok: true, version: 1 });
    const docs = await all('user_aaaa');
    assert.equal(docs.progress.version, 1);
    assert.deepEqual(docs.progress.data, { totalXp: 120 });
  });

  it('saves on top of the version it was based on, and counts up', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 120 });
    assert.deepEqual(await put('user_aaaa', 'progress', 1, { totalXp: 150 }), { ok: true, version: 2 });
    assert.deepEqual(await put('user_aaaa', 'progress', 2, { totalXp: 160 }), { ok: true, version: 3 });
    const { progress } = await all('user_aaaa');
    assert.equal(progress.version, 3);
    assert.deepEqual(progress.data, { totalXp: 160 });
  });

  it('refuses a save based on an old version and hands back the current document to merge with', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 120 });
    await put('user_aaaa', 'progress', 1, { totalXp: 150 }); // another phone got in first: now version 2
    const refused = await put('user_aaaa', 'progress', 1, { totalXp: 999 });
    assert.equal(refused.ok, false);
    assert.equal(refused.version, 2);
    assert.deepEqual(refused.data, { totalXp: 150 });
    // Nothing was overwritten.
    assert.deepEqual((await all('user_aaaa')).progress.data, { totalXp: 150 });
  });

  it('refuses to create a document that already exists (two phones signing in at once)', async () => {
    await put('user_aaaa', 'mistakes', 0, { items: { a: 1 } });
    const refused = await put('user_aaaa', 'mistakes', 0, { items: { b: 2 } });
    assert.equal(refused.ok, false);
    assert.equal(refused.version, 1);
    assert.deepEqual(refused.data, { items: { a: 1 } });
  });

  it('tells a phone that updates a document which no longer exists to start again from nothing', async () => {
    const refused = await put('user_aaaa', 'chats', 4, { chats: {} });
    assert.equal(refused.ok, false);
    assert.equal(refused.version, 0);
  });

  it('keeps every student and every area apart', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 1 });
    await put('user_aaaa', 'settings', 0, { language: 'fr' });
    await put('user_bbbb', 'progress', 0, { totalXp: 2 });
    assert.deepEqual(Object.keys(await all('user_aaaa')).sort(), ['progress', 'settings']);
    assert.deepEqual((await all('user_bbbb')).progress.data, { totalXp: 2 });
    assert.deepEqual(await all('user_nobody'), {});
  });

  it('only accepts the known areas, JSON objects, and documents of a sensible size', async () => {
    await assert.rejects(put('user_aaaa', 'passwords', 0, { a: 1 }));
    await assert.rejects(call("select public.sync_put('user_aaaa', 'progress', 0, '[1,2]'::jsonb) as r"));
    await assert.rejects(call("select public.sync_put('user_aaaa', 'progress', 0, '\"text\"'::jsonb) as r"));
    await assert.rejects(put('user_aaaa', 'progress', 0, { blob: 'x'.repeat(401_000) }));
    await assert.rejects(put('ab', 'progress', 0, { a: 1 })); // an implausible user id
    assert.deepEqual(await all('user_aaaa'), {});
  });

  it('forgets a student completely, and only that student', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 1 });
    await put('user_aaaa', 'profile', 0, { name: 'A' });
    await put('user_bbbb', 'progress', 0, { totalXp: 2 });
    assert.equal(await call('select public.sync_delete_user($1) as r', ['user_aaaa']), 2);
    assert.deepEqual(await all('user_aaaa'), {});
    assert.deepEqual((await all('user_bbbb')).progress.data, { totalXp: 2 });
    // And the student can start again from nothing.
    assert.deepEqual(await put('user_aaaa', 'progress', 0, { totalXp: 5 }), { ok: true, version: 1 });
  });

  it('forgets one document of a student and leaves their others', async () => {
    await put('user_aaaa', 'chats', 0, { chats: {} });
    await put('user_aaaa', 'progress', 0, { totalXp: 1 });
    assert.equal(await call('select public.sync_delete_doc($1, $2) as r', ['user_aaaa', 'chats']), 1);
    assert.equal(await call('select public.sync_delete_doc($1, $2) as r', ['user_aaaa', 'chats']), 0);
    assert.deepEqual(Object.keys(await all('user_aaaa')), ['progress']);
  });

  it('turns on row level security with no policies, so only the service role can read it', async () => {
    const rls = await db.query("select relrowsecurity from pg_class where oid = 'public.user_data'::regclass");
    assert.equal(rls.rows[0].relrowsecurity, true);
    const policies = await db.query("select 1 from pg_policies where tablename = 'user_data'");
    assert.equal(policies.rows.length, 0);
  });

  it('lets two phones race to save the same version: exactly one wins', async () => {
    await put('user_aaaa', 'progress', 0, { totalXp: 1 });
    const results = await Promise.all([put('user_aaaa', 'progress', 1, { by: 'phone-a' }), put('user_aaaa', 'progress', 1, { by: 'phone-b' })]);
    assert.deepEqual(results.map((r) => r.ok).sort(), [false, true]);
    assert.equal((await all('user_aaaa')).progress.version, 2);
  });
});
