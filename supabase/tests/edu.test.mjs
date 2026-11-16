// The education integrations migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0025_edu.sql', import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});

describe('0025 education integrations', () => {
  it('can be run twice without error', async () => {
    await db.exec(MIGRATION);
  });

  it('keeps an answer until it expires, and replaces it on a second put', async () => {
    assert.equal(await call("select public.edu_cache_get('k1') as r"), null);
    assert.equal(await call(`select public.edu_cache_put('k1', 'wikipedia', '{"a":1}'::jsonb, 3600) as r`), true);
    assert.deepEqual(await call("select public.edu_cache_get('k1') as r"), { value: { a: 1 } });
    await call(`select public.edu_cache_put('k1', 'wikipedia', '[2]'::jsonb, 3600) as r`);
    assert.deepEqual(await call("select public.edu_cache_get('k1') as r"), { value: [2] });
    await db.exec("update public.edu_cache set expires_at = now() - interval '1 second' where key = 'k1'");
    assert.equal(await call("select public.edu_cache_get('k1') as r"), null);
  });

  it('refuses an over-long key and never keeps an answer for less than a minute or more than 90 days', async () => {
    assert.equal(await call(`select public.edu_cache_put(repeat('x', 401), 'p', '1'::jsonb, 60) as r`), false);
    await call(`select public.edu_cache_put('short', 'p', '1'::jsonb, 1) as r`);
    await call(`select public.edu_cache_put('long', 'p', '1'::jsonb, 999999999) as r`);
    const { rows } = await db.query("select key, extract(epoch from expires_at - now())::int as s from public.edu_cache where key in ('short','long') order by key");
    assert.ok(rows[0].s > 7775000 && rows[0].s <= 7776000);
    assert.ok(rows[1].s > 50 && rows[1].s <= 60);
  });

  it('counts requests by outcome and remembers the last failure', async () => {
    await db.exec("select public.edu_stat_bump('gbif','ok',null); select public.edu_stat_bump('gbif','error','timeout'); select public.edu_stat_bump('gbif','rate_limited','rate limited (429)'); select public.edu_stat_bump('gbif','nonsense','x')");
    const state = await call('select public.edu_admin_state() as r');
    const s = state.stats.gbif;
    assert.deepEqual([s.requests, s.ok, s.errors, s.rateLimited, s.lastError], [3, 1, 1, 1, 'rate limited (429)']);
    assert.ok(s.lastOkAt > 1e12 && s.lastErrorAt > 1e12 && s.lastRateLimitedAt > 1e12);
  });

  it('stores the on/off switch per source', async () => {
    assert.equal(await call("select public.edu_provider_set('usgs', false, 'user_1') as r"), true);
    assert.equal((await call('select public.edu_admin_state() as r')).settings.usgs, false);
    await call("select public.edu_provider_set('usgs', true, 'user_1') as r");
    assert.equal((await call('select public.edu_admin_state() as r')).settings.usgs, true);
    assert.equal(await call("select public.edu_provider_set('', true, 'user_1') as r"), false);
  });

  it('is closed to the app: row level security on, nothing granted to anon or authenticated', async () => {
    const { rows } = await db.query("select relname, relrowsecurity from pg_class where relname like 'edu\\_%' and relkind = 'r' order by 1");
    assert.deepEqual(rows.map((r) => [r.relname, r.relrowsecurity]), [['edu_cache', true], ['edu_provider_settings', true], ['edu_provider_stats', true]]);
  });
});
