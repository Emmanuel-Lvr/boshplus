// The Premium migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0004_entitlements.sql', import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const get = (u) => call('select public.entitlement_get($1) as r', [u]);
const grant = (u, days = null, source = 'manual', note = null) => call('select public.entitlement_grant($1,$2,$3,$4) as r', [u, days, source, note]);
const daysFromNow = (iso) => (Date.parse(iso) - Date.now()) / 86_400_000;

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.entitlements');
});

describe('the entitlements migration', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('says "not premium" for everyone by default', async () => {
    assert.deepEqual(await get('user_aaaa01'), { active: false });
  });

  it('grants Premium for a number of days', async () => {
    const e = await grant('user_aaaa01', 30, 'manual', 'beta tester');
    assert.equal(e.active, true);
    assert.equal(e.plan, 'premium');
    assert.equal(e.source, 'manual');
    assert.ok(Math.abs(daysFromNow(e.expiresAt) - 30) < 0.01);
    assert.equal((await get('user_aaaa01')).active, true);
    assert.equal((await get('user_bbbb02')).active, false, 'only the named student');
  });

  it('adds up when granted again while still active', async () => {
    await grant('user_aaaa01', 30);
    const e = await grant('user_aaaa01', 30);
    assert.ok(Math.abs(daysFromNow(e.expiresAt) - 60) < 0.01);
  });

  it('counts from today when the last grant has run out', async () => {
    await grant('user_aaaa01', 30);
    await db.query("update public.entitlements set expires_at = now() - interval '5 days'");
    assert.deepEqual(await get('user_aaaa01'), { active: false }, 'an expired grant is not active');
    const e = await grant('user_aaaa01', 10);
    assert.ok(Math.abs(daysFromNow(e.expiresAt) - 10) < 0.01);
  });

  it('can have no end date, and a timed grant never shortens that', async () => {
    const e = await grant('user_aaaa01', null, 'manual', 'founder');
    assert.equal(e.active, true);
    assert.equal(e.expiresAt, null);
    assert.equal((await grant('user_aaaa01', 7)).expiresAt, null);
  });

  it('keeps the earlier note when a later grant has none', async () => {
    await grant('user_aaaa01', 30, 'manual', 'beta tester');
    await grant('user_aaaa01', 30);
    assert.equal((await db.query('select note from public.entitlements')).rows[0].note, 'beta tester');
  });

  it('refuses silly lengths and unknown sources', async () => {
    await assert.rejects(grant('user_aaaa01', 0));
    await assert.rejects(grant('user_aaaa01', -3));
    await assert.rejects(grant('user_aaaa01', 100000));
    await assert.rejects(grant('user_aaaa01', 30, 'free-for-all'));
    await assert.rejects(grant('abc', 30), 'a made-up short id');
  });

  it('revokes at once', async () => {
    await grant('user_aaaa01', 30);
    assert.equal(await call('select public.entitlement_revoke($1) as r', ['user_aaaa01']), 1);
    assert.deepEqual(await get('user_aaaa01'), { active: false });
    assert.equal(await call('select public.entitlement_revoke($1) as r', ['user_aaaa01']), 0);
  });

  it('forgets a student\'s Premium record when their account is deleted', async () => {
    await grant('user_aaaa01', 30);
    await grant('user_bbbb02', 30);
    assert.equal(await call('select public.entitlement_delete_user($1) as r', ['user_aaaa01']), 1);
    assert.equal((await get('user_aaaa01')).active, false);
    assert.equal((await get('user_bbbb02')).active, true);
    assert.equal(await call('select public.entitlement_delete_user($1) as r', ['user_nobody']), 0);
  });
});
