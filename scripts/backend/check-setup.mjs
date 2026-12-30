#!/usr/bin/env node
// Checks that BoshPlus is set up, and says what to do about anything that is not. Nothing is written anywhere and no secret is printed.
//
//   node scripts/backend/check-setup.mjs            reads .env.local
//
// It looks at: the keys in .env.local, and which database migrations (supabase/migrations) have been run on your Supabase,
// by calling one harmless read-only function from each (they only read, and only look up ids that do not exist).
import { existsSync, readFileSync } from 'node:fs';

/** The migrations, and one read-only function of each that proves it has been run. */
export const MIGRATIONS = [
  { file: '0001_user_data.sql', what: 'accounts and cloud sync', fn: 'sync_get_all', args: { p_user: 'check_setup' } },
  { file: '0002_community.sql', what: 'the student forum', fn: 'forum_list', args: { p_user: 'check_setup', p_path: 'GCE_AL', p_topic: null, p_q: null, p_before: null, p_limit: 1 } },
  { file: '0003_league.sql', what: 'the weekly league', fn: 'league_board', args: { p_user: 'check_setup', p_path: 'GCE_AL', p_from: '2000-01-03', p_to: '2000-01-09', p_limit: 1 } },
  { file: '0004_entitlements.sql', what: 'Premium', fn: 'entitlement_get', args: { p_user: 'check_setup' } },
  { file: '0005_forum_followups.sql', what: 'forum moderation and new-reply alerts', fn: 'forum_review_list', args: { p_limit: 1 } },
  { file: '0006_sync_revision.sql', what: 'syncing the review schedule between phones', fn: 'sync_doc_keys', args: {} },
  { file: '0007_study_rooms.sql', what: 'study rooms', fn: 'room_mine', args: { p_user: 'check_setup' } },
  { file: '0008_hnd_bank.sql', what: 'the HND past-question bank', fn: 'hnd_facets', args: {} },
  { file: '0009_notifications.sql', what: 'the notifications inbox', fn: 'notif_unread', args: { p_user: 'check_setup' } },
  { file: '0010_sync_study_log.sql', what: 'syncing study time between phones', fn: 'sync_study_log_ready', args: {} },
  { file: '0011_push.sql', what: 'phone alerts (push)', fn: 'push_ready', args: {} },
  { file: '0012_website.sql', what: "the website's forms (waitlist, newsletter, contact, donations)", fn: 'website_ready', args: {} },
  { file: '0013_website_stats.sql', what: "the website's live numbers (students, questions answered)", fn: 'website_stats', args: {} },
  { file: '0014_past_papers.sql', what: 'the past-paper PDF library', fn: 'paper_facets', args: { p_path: 'GCE_OL' } },
  { file: '0015_paper_processing.sql', what: 'clearer, branded past-paper PDFs (the paper worker)', fn: 'paper_processing_summary', args: {} },
  { file: '0016_quiz_rooms.sql', what: 'Quiz Battles', fn: 'qr_live_stats', args: {} },
  { file: '0017_exam_attempts.sql', what: 'Exam Centre attempts', fn: 'ex_history', args: { p_user: 'setup-check', p_limit: 1 } },
  { file: '0018_exam_writer.sql', what: 'Exam Centre papers written on the server', fn: 'ex_papers_for', args: { p_user: 'setup-check', p_subject: 'setup-check' } },
  { file: '0019_paper_reports.sql', what: 'reporting a problem with a paper', fn: 'pr_reports_open', args: { p_limit: 1 } },
  { file: '0020_smartscan.sql', what: 'SmartScan (the questions of a past paper)', fn: 'ss_admin_docs', args: { p_limit: 1 } },
  { file: '0022_website_rate_limit.sql', what: "the website's shared send limit (forms)", fn: 'website_rate_limit_ready', args: {} },
  { file: '0023_pawapay.sql', what: 'mobile money payments (pawaPay: Premium and donations)', fn: 'pay_get', args: { p_deposit_id: '00000000-0000-4000-8000-000000000000' } },
  { file: '0031_invites.sql', what: 'Invite a friend', fn: 'invite_lookup', args: { p_code: 'setup-check' } },
  { file: '0032_mock_exam_day.sql', what: 'Mock Exam Day', fn: 'mock_home', args: { p_user: 'setup-check', p_path: 'GCE_AL' } },
  { file: '0033_study_room_desks.sql', what: 'avatars and aimed cheers in the Study Room', fn: 'study_room_desks_ready', args: {} },
  { file: '0034_quiz_most_improved.sql', what: 'the Most improved award in Quiz Battles', fn: 'quiz_most_improved_ready', args: {} },
];

/** Reads KEY=value lines (quotes allowed, # comments ignored). */
export function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || m[1].startsWith('#')) continue;
    env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}

const b64urlToText = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

/** The Clerk address hidden in a publishable key, or null. */
export function clerkDomain(key) {
  const m = (key ?? '').match(/^pk_(test|live)_([A-Za-z0-9+/_-]+={0,2})$/);
  if (!m) return null;
  const domain = b64urlToText(m[2]).replace(/\$$/, '');
  return /^[a-z0-9.-]+\.[a-z]+$/i.test(domain) ? { domain, live: m[1] === 'live' } : null;
}

/** Calls one read-only function. Resolves to 'ok', 'missing' (the migration has not been run) or a short description of what else went wrong. */
export async function probe(env, fn, args, fetchImpl = fetch) {
  const headers = { 'content-type': 'application/json', apikey: env.SUPABASE_SECRET_KEY };
  if (env.SUPABASE_SECRET_KEY.startsWith('eyJ')) headers.authorization = `Bearer ${env.SUPABASE_SECRET_KEY}`;
  let response;
  try {
    response = await fetchImpl(`${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(10_000) });
  } catch {
    return { status: 'unreachable' };
  }
  if (response.ok) return { status: 'ok' };
  const text = await response.text().catch(() => '');
  if (response.status === 401 || response.status === 403) return { status: 'rejected' };
  // 404 / PGRST202: no such function. 42P01: the function exists but a table it needs does not.
  if (response.status === 404 || /PGRST202|42883|42P01|does not exist/i.test(text)) return { status: 'missing' };
  return { status: 'error', detail: `HTTP ${response.status}` };
}

/** Runs every check. Returns { lines, problems, todo } where `lines` is what to print. */
export async function checkSetup(env, fetchImpl = fetch) {
  const lines = [];
  const problems = [];
  const todo = [];
  const ok = (text) => lines.push(`  ✔ ${text}`);
  const bad = (text, fix) => {
    lines.push(`  ✖ ${text}`);
    problems.push(text);
    if (fix) todo.push(fix);
  };
  const note = (text) => lines.push(`  · ${text}`);

  lines.push('Keys (.env.local)');
  const clerk = clerkDomain(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);
  if (!env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY) bad('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is missing: logins will not work', 'Add your Clerk publishable key (pk_test_... or pk_live_...) to .env.local');
  else if (!clerk) bad('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY does not look like a Clerk publishable key', 'Copy the Publishable key from the Clerk dashboard > API keys');
  else ok(`Clerk key found (${clerk.live ? 'live' : 'test'} instance ${clerk.domain})`);
  if (clerk && !clerk.live) note('This is a Clerk TEST key. That is right for trying the app; use a live key for the real launch.');

  if (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || env.ANTHROPIC_API_KEY) ok('An AI key is set (the tutor, questions and the forum safety check need one)');
  else bad('No AI key (GEMINI_API_KEY): the tutor, practice questions and every forum post will fail', 'Add GEMINI_API_KEY to .env.local');

  const urlOk = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(env.SUPABASE_URL ?? '') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(env.SUPABASE_URL ?? '');
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) {
    bad('SUPABASE_URL or SUPABASE_SECRET_KEY is missing: accounts, sync, forum, league and Premium will not work', 'Add the Project URL and the secret key (Supabase > Project Settings > API Keys) to .env.local');
  } else if (!urlOk) {
    bad('SUPABASE_URL does not look like https://<project>.supabase.co', 'Copy the Project URL from Supabase > Project Settings > API');
  } else {
    ok('Supabase address and secret key found');
  }
  if (env.SUPABASE_SECRET_KEY && !/^(sb_secret_|eyJ)/.test(env.SUPABASE_SECRET_KEY)) bad('SUPABASE_SECRET_KEY does not start with sb_secret_ (is it the publishable key?)', 'Use the SECRET key, not the publishable/anon one');

  if (env.ADMIN_USER_IDS?.trim()) ok(`Moderation page: ${env.ADMIN_USER_IDS.split(',').filter((s) => s.trim()).length} owner id(s) set`);
  else note('ADMIN_USER_IDS is not set: nobody can open the Moderation page yet (optional). Add your Clerk user id to use it.');
  if (env.CLERK_SECRET_KEY?.trim()) ok('CLERK_SECRET_KEY set: deleting an account also removes the login');
  else note('CLERK_SECRET_KEY is not set: deleting an account removes the data but not the Clerk login (optional).');

  lines.push('', 'Database (Supabase)');
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY || !urlOk) {
    note('Skipped: fix the Supabase keys above first.');
  } else {
    let firstMissing = null;
    for (const m of MIGRATIONS) {
      const r = await probe(env, m.fn, m.args, fetchImpl);
      if (r.status === 'ok') ok(`${m.file}: ${m.what}`);
      else if (r.status === 'missing') {
        bad(`${m.file} has NOT been run (${m.what})`);
        firstMissing ??= m.file;
      } else if (r.status === 'unreachable') {
        bad(`Could not reach Supabase at ${env.SUPABASE_URL}`, 'Check SUPABASE_URL and your internet connection');
        break;
      } else if (r.status === 'rejected') {
        bad('Supabase refused the secret key', 'Check SUPABASE_SECRET_KEY: copy it again from Supabase > Project Settings > API Keys');
        break;
      } else bad(`${m.file}: unexpected answer (${r.detail})`);
    }
    if (firstMissing) todo.push('Open supabase/setup-all.sql, copy ALL of it into the Supabase SQL Editor and press Run (safe to run again), then run this check again');
  }
  return { lines, problems, todo };
}

async function main() {
  const path = new URL('../../.env.local', import.meta.url);
  const env = { ...(existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}) };
  for (const k of ['ADMIN_USER_IDS', 'CLERK_SECRET_KEY']) if (process.env[k]) env[k] ??= process.env[k];
  if (!existsSync(path)) console.log('There is no .env.local file yet: create it next to package.json.\n');
  const { lines, problems, todo } = await checkSetup(env);
  console.log(['BoshPlus setup check', '', ...lines, ''].join('\n'));
  if (problems.length === 0) console.log('Everything is set up.');
  else {
    console.log(`${problems.length} thing${problems.length === 1 ? '' : 's'} to fix:`);
    for (const t of [...new Set(todo)]) console.log(`  → ${t}`);
  }
  process.exitCode = problems.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
