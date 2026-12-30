// The setup checker (scripts/backend/check-setup.mjs) with a pretend Supabase. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MIGRATIONS, checkSetup, clerkDomain, parseEnv, probe } from '../../scripts/backend/check-setup.mjs';

const GOOD = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  GEMINI_API_KEY: 'x',
  SUPABASE_URL: 'https://abcd.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
};
/** A pretend Supabase that has run the migrations in `have`. */
const supabase = (have, calls = []) => async (url, init) => {
  const fn = String(url).split('/rpc/')[1];
  calls.push({ fn, method: init.method, key: init.headers.apikey });
  const m = MIGRATIONS.find((x) => x.fn === fn);
  return have.includes(m.file) ? Response.json({}) : new Response(JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }), { status: 404 });
};
const all = MIGRATIONS.map((m) => m.file);

describe('parseEnv', () => {
  it('reads KEY=value lines with quotes, export and comments', () => {
    assert.deepEqual(parseEnv('# c\nA=1\nexport B="two words"\nC=\'x\'\n\nD=\n  E = spaced  \n'), { A: '1', B: 'two words', C: 'x', D: '', E: 'spaced' });
  });
});

describe('clerkDomain', () => {
  it('finds the address inside a publishable key', () => {
    assert.deepEqual(clerkDomain('pk_test_Y2xlcmsuZXhhbXBsZS5jb20k'), { domain: 'clerk.example.com', live: false });
    assert.equal(clerkDomain('sk_test_abc'), null);
    assert.equal(clerkDomain(undefined), null);
  });
});

describe('probe', () => {
  it('tells a missing migration from a refused key and an unreachable server', async () => {
    const m = MIGRATIONS[1];
    assert.equal((await probe(GOOD, m.fn, m.args, supabase(all))).status, 'ok');
    assert.equal((await probe(GOOD, m.fn, m.args, supabase([]))).status, 'missing');
    assert.equal((await probe(GOOD, m.fn, m.args, async () => new Response('no', { status: 401 }))).status, 'rejected');
    assert.equal((await probe(GOOD, m.fn, m.args, async () => { throw new Error('down'); })).status, 'unreachable');
    assert.equal((await probe(GOOD, m.fn, m.args, async () => new Response(JSON.stringify({ code: '42P01', message: 'relation "public.forum_reports" does not exist' }), { status: 400 }))).status, 'missing', 'a table missing under an existing function');
    assert.equal((await probe(GOOD, m.fn, m.args, async () => new Response('boom', { status: 500 }))).status, 'error');
  });
});

describe('checkSetup', () => {
  it('says all is well when everything is in place', async () => {
    const r = await checkSetup(GOOD, supabase(all));
    assert.deepEqual(r.problems, []);
    assert.ok(r.lines.some((l) => l.includes('0005_forum_followups.sql')));
    assert.ok(r.lines.some((l) => l.includes('0006_sync_revision.sql')));
    assert.ok(r.lines.some((l) => l.includes('0007_study_rooms.sql')));
    assert.ok(r.lines.some((l) => l.includes('0008_hnd_bank.sql')));
    assert.ok(r.lines.some((l) => l.includes('0009_notifications.sql')));
    assert.ok(r.lines.some((l) => l.includes('0010_sync_study_log.sql')));
    assert.ok(r.lines.some((l) => l.includes('0011_push.sql')));
    assert.ok(r.lines.some((l) => l.includes('0012_website.sql')));
    assert.ok(r.lines.some((l) => l.includes('0013_website_stats.sql')));
    assert.ok(r.lines.some((l) => l.includes('0014_past_papers.sql')));
    assert.ok(r.lines.some((l) => l.includes('0015_paper_processing.sql')));
  });

  it('names exactly the migrations that were not run, and says what to do (the 0005-without-0002 case)', async () => {
    const r = await checkSetup(GOOD, supabase([all[0]]));
    assert.deepEqual(r.problems.map((p) => p.split(' ')[0]), ['0002_community.sql', '0003_league.sql', '0004_entitlements.sql', '0005_forum_followups.sql', '0006_sync_revision.sql', '0007_study_rooms.sql', '0008_hnd_bank.sql', '0009_notifications.sql', '0010_sync_study_log.sql', '0011_push.sql', '0012_website.sql', '0013_website_stats.sql', '0014_past_papers.sql', '0015_paper_processing.sql', '0016_quiz_rooms.sql', '0017_exam_attempts.sql', '0018_exam_writer.sql', '0019_paper_reports.sql', '0020_smartscan.sql', '0022_website_rate_limit.sql', '0023_pawapay.sql', '0031_invites.sql', '0032_mock_exam_day.sql', '0033_study_room_desks.sql', '0034_quiz_most_improved.sql']);
    assert.ok(r.todo.some((t) => t.includes('supabase/setup-all.sql')));
  });

  it('only reads: every call is a POST to a function that cannot change anything, and the key goes only in the header', async () => {
    const calls = [];
    await checkSetup(GOOD, supabase(all, calls));
    assert.equal(calls.length, MIGRATIONS.length);
    assert.ok(calls.every((c) => c.method === 'POST' && c.key === 'sb_secret_x'));
    assert.deepEqual(calls.map((c) => c.fn), ['sync_get_all', 'forum_list', 'league_board', 'entitlement_get', 'forum_review_list', 'sync_doc_keys', 'room_mine', 'hnd_facets', 'notif_unread', 'sync_study_log_ready', 'push_ready', 'website_ready', 'website_stats', 'paper_facets', 'paper_processing_summary', 'qr_live_stats', 'ex_history', 'ex_papers_for', 'pr_reports_open', 'ss_admin_docs', 'website_rate_limit_ready', 'pay_get', 'invite_lookup', 'mock_home', 'study_room_desks_ready', 'quiz_most_improved_ready']);
  });

  it('flags missing keys, skips the database when its keys are wrong, and never prints a secret', async () => {
    const r = await checkSetup({ SUPABASE_URL: 'http://evil.example', SUPABASE_SECRET_KEY: 'sb_secret_TOPSECRET' }, supabase(all));
    assert.ok(r.problems.length >= 3);
    const out = r.lines.join('\n') + r.todo.join('\n');
    assert.ok(!out.includes('TOPSECRET'));
    assert.ok(out.includes('Skipped'));
  });

  it('stops with a clear message when Supabase refuses the key', async () => {
    const r = await checkSetup(GOOD, async () => new Response('no', { status: 401 }));
    assert.ok(r.problems.some((p) => /refused the secret key/.test(p)));
  });

  it('treats the moderation id and the Clerk secret as optional', async () => {
    const r = await checkSetup(GOOD, supabase(all));
    assert.deepEqual(r.problems, []);
    assert.ok(r.lines.some((l) => l.includes('ADMIN_USER_IDS is not set')));
    const withOwner = await checkSetup({ ...GOOD, ADMIN_USER_IDS: 'user_a, user_b' }, supabase(all));
    assert.ok(withOwner.lines.some((l) => l.includes('2 owner id(s)')));
  });
});
