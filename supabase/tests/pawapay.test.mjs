// Mobile money payments (pawaPay), run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');

let db;
const call = async (fn, ...args) => {
  const marks = args.map((_, i) => `$${i + 1}`).join(',');
  return (await db.query(`select public.${fn}(${marks}) as r`, args)).rows[0].r;
};
const premium = (id, user = 'user_abc', days = 30, amount = 2000) => call('pay_create', id, 'premium', user, days, amount, 'XAF', 'MTN_MOMO_CMR');

before(async () => {
  db = new PGlite();
  await db.exec(read('0004_entitlements.sql'));
  await db.exec(read('0012_website.sql'));
  await db.exec(read('0023_pawapay.sql'));
  await db.exec(read('0023_pawapay.sql')); // safe to run twice
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('delete from public.payments; delete from public.entitlements; delete from public.website_donations;');
});

describe('Premium paid by mobile money', () => {
  it('gives Premium once, for the days paid, only when the amount and currency match', async () => {
    const id = randomUUID();
    assert.deepEqual(await premium(id), { ok: true });
    assert.equal((await call('entitlement_get', 'user_abc')).active, false);

    assert.deepEqual(await call('pay_complete', id, 2000, 'xaf'), { ok: true, already: false, purpose: 'premium' });
    const ent = await call('entitlement_get', 'user_abc');
    assert.equal(ent.active, true);
    assert.equal(ent.source, 'payment');
    const days = (Date.parse(ent.expiresAt) - Date.now()) / 86_400_000;
    assert.ok(days > 29.9 && days < 30.1, `about 30 days, got ${days}`);

    // The callback and the phone both confirming: still one grant of 30 days.
    assert.deepEqual(await call('pay_complete', id, 2000, 'XAF'), { ok: true, already: true, purpose: 'premium' });
    const again = await call('entitlement_get', 'user_abc');
    assert.equal(again.expiresAt, ent.expiresAt);
    assert.equal((await call('pay_get', id)).status, 'completed');
  });

  it('refuses a payment whose amount or currency differs from what the server asked for', async () => {
    const a = randomUUID();
    await premium(a);
    assert.deepEqual(await call('pay_complete', a, 100, 'XAF'), { error: 'mismatch' });
    assert.equal((await call('entitlement_get', 'user_abc')).active, false);
    const row = await call('pay_get', a);
    assert.equal(row.status, 'failed');
    assert.equal(row.failure, 'amount_mismatch');

    const b = randomUUID();
    await premium(b);
    assert.deepEqual(await call('pay_complete', b, 2000, 'USD'), { error: 'mismatch' });
    assert.equal((await call('entitlement_get', 'user_abc')).active, false);
  });

  it('knows nothing about deposits it never created', async () => {
    assert.deepEqual(await call('pay_complete', randomUUID(), 2000, 'XAF'), { error: 'not_found' });
    assert.equal(await call('pay_get', randomUUID()), null);
  });

  it('records failures but never undoes a completed payment', async () => {
    const id = randomUUID();
    await premium(id);
    assert.equal(await call('pay_mark', id, 'accepted', null), true);
    assert.equal((await call('pay_get', id)).status, 'accepted');
    await call('pay_complete', id, 2000, 'XAF');
    assert.equal(await call('pay_mark', id, 'failed', 'PAYMENT_NOT_APPROVED'), false);
    assert.equal((await call('pay_get', id)).status, 'completed');

    const other = randomUUID();
    await premium(other);
    await call('pay_mark', other, 'failed', 'INSUFFICIENT_BALANCE');
    assert.deepEqual([(await call('pay_get', other)).status, (await call('pay_get', other)).failure], ['failed', 'INSUFFICIENT_BALANCE']);
  });

  it('stops a student starting more than 5 payments an hour', async () => {
    for (let i = 0; i < 5; i++) assert.deepEqual(await premium(randomUUID()), { ok: true });
    assert.deepEqual(await premium(randomUUID()), { error: 'slow_down' });
    assert.deepEqual(await premium(randomUUID(), 'user_other'), { ok: true });
  });

  it('refuses a premium row without a student or days, and a donation with one', async () => {
    await assert.rejects(call('pay_create', randomUUID(), 'premium', null, 30, 2000, 'XAF', 'MTN_MOMO_CMR'));
    await assert.rejects(call('pay_create', randomUUID(), 'donation', 'user_abc', 30, 2000, 'XAF', 'MTN_MOMO_CMR'));
  });

  it('deletes a student\'s payment rows with their account', async () => {
    await premium(randomUUID());
    await premium(randomUUID());
    assert.equal(await call('pay_delete_user', 'user_abc'), 2);
  });
});

describe('donations by mobile money', () => {
  it('logs the donation once in website_donations', async () => {
    const id = randomUUID();
    assert.deepEqual(await call('pay_create', id, 'donation', null, null, 1000, 'XAF', 'ORANGE_CMR'), { ok: true });
    assert.deepEqual(await call('pay_complete', id, 1000, 'XAF'), { ok: true, already: false, purpose: 'donation' });
    assert.deepEqual(await call('pay_complete', id, 1000, 'XAF'), { ok: true, already: true, purpose: 'donation' });
    const rows = (await db.query('select provider_id, amount, currency, frequency from public.website_donations')).rows;
    assert.deepEqual(rows, [{ provider_id: `pawapay:${id}`, amount: 1000, currency: 'xaf', frequency: 'once' }]);
  });
});
