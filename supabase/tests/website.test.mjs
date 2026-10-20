// The website migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0012_website.sql', import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const rows = async (table) => (await db.query(`select * from public.${table} order by id`)).rows;
const signup = (kind, email) => call('select public.website_signup($1,$2) as r', [kind, email]);
const donation = (id, amount = 1000, currency = 'USD', frequency = 'once', wall = null) =>
  call('select public.website_donation($1,$2,$3,$4,$5) as r', [id, amount, currency, frequency, wall]);

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.website_signups, public.website_messages, public.website_donations');
});

describe('setup', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });
  it('reports itself as run', async () => {
    assert.equal(await call('select public.website_ready() as r'), true);
  });
});

describe('signups', () => {
  it('stores an address once per list, tidied', async () => {
    assert.equal(await signup('waitlist', '  Ada@Example.com '), true);
    assert.equal(await signup('waitlist', 'ada@example.com'), false);
    assert.equal(await signup('newsletter', 'ada@example.com'), true);
    const r = await rows('website_signups');
    assert.deepEqual(r.map((x) => [x.kind, x.email]), [['waitlist', 'ada@example.com'], ['newsletter', 'ada@example.com']]);
  });
  it('refuses an unknown list', async () => {
    await assert.rejects(signup('spam', 'ada@example.com'), /check/);
  });
});

describe('contact messages', () => {
  it('stores each message', async () => {
    assert.equal(await call('select public.website_message($1,$2,$3) as r', [' Ada ', 'ADA@example.com', ' Hello there, BoshPlus! ']), true);
    const [m] = await rows('website_messages');
    assert.deepEqual([m.name, m.email, m.message], ['Ada', 'ada@example.com', 'Hello there, BoshPlus!']);
  });
  it('refuses an over-long message', async () => {
    await assert.rejects(call('select public.website_message($1,$2,$3) as r', ['Ada', 'ada@example.com', 'x'.repeat(2001)]), /check/);
  });
});

describe('donations', () => {
  it('records a Stripe session once, however often Stripe sends it', async () => {
    assert.equal(await donation('cs_test_1', 500, 'USD', 'monthly', '  Ada '), true);
    assert.equal(await donation('cs_test_1', 500, 'USD', 'monthly', 'Ada'), false);
    const r = await rows('website_donations');
    assert.equal(r.length, 1);
    assert.deepEqual([r[0].amount, r[0].currency, r[0].frequency, r[0].wall_name], [500, 'usd', 'monthly', 'Ada']);
  });
  it('keeps no wall name unless one was given', async () => {
    await donation('cs_test_2', 1000, 'usd', 'once', '   ');
    assert.equal((await rows('website_donations'))[0].wall_name, null);
  });
});
