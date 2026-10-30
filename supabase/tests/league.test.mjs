// The league migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0003_league.sql');

let db;
const FROM = '2026-10-05'; // a Monday
const TO = '2026-10-11';

const put = (user, key, data) =>
  db.query('insert into public.user_data (user_id, key, data) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set data = excluded.data', [user, key, JSON.stringify(data)]);

/** A student with a profile, settings and progress document, like the app syncs them. */
async function student(id, { name = 'Ada Lovelace', path = 'GCE_AL', joined = true, totalXp = 500, daily = {}, settings, progress, profile } = {}) {
  await put(id, 'profile', profile ?? { name, academic: { path } });
  await put(id, 'settings', settings ?? { language: 'en', leagueJoined: joined });
  await put(id, 'progress', progress ?? { totalXp, daily: Object.fromEntries(Object.entries(daily).map(([d, xp]) => [d, { xp, questions: 1, lessons: 0 }])) });
}

const board = async (user = 'user_viewer1', over = {}) => {
  const a = { path: 'GCE_AL', from: FROM, to: TO, limit: 50, ...over };
  return (await db.query('select public.league_board($1,$2,$3,$4,$5) as r', [user, a.path, a.from, a.to, a.limit])).rows[0].r;
};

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

describe('the league migration', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('ranks joined students of the course by this week\'s XP, highest first', async () => {
    await student('user_aaaa01', { name: 'Ada Lovelace', daily: { '2026-10-05': 100, '2026-10-07': 50 } });
    await student('user_bbbb02', { name: 'Ben', daily: { '2026-10-06': 400 } });
    await student('user_cccc03', { name: 'Cy', daily: { '2026-10-11': 20 } });
    const b = await board();
    assert.deepEqual(b.rows.map((r) => [r.rank, r.name, r.xp]), [[1, 'Ben', 400], [2, 'Ada', 150], [3, 'Cy', 20]]);
    assert.equal(b.total, 3);
    assert.equal(b.you, null, 'the viewer has not joined');
  });

  it('only counts days inside the week', async () => {
    await student('user_aaaa01', { daily: { '2026-10-04': 900, '2026-10-05': 10, '2026-10-11': 5, '2026-10-12': 900 } });
    assert.equal((await board()).rows[0].xp, 15);
  });

  it('leaves out students who have not joined, and students of other courses', async () => {
    await student('user_aaaa01', { name: 'Ada', daily: { '2026-10-05': 100 } });
    await student('user_bbbb02', { name: 'Private', joined: false, daily: { '2026-10-05': 900 } });
    await student('user_cccc03', { name: 'Hana', path: 'HND', daily: { '2026-10-05': 900 } });
    await student('user_dddd04', { name: 'NoFlag', settings: { language: 'en' }, daily: { '2026-10-05': 900 } });
    assert.deepEqual((await board()).rows.map((r) => r.name), ['Ada']);
    assert.deepEqual((await board('user_viewer1', { path: 'HND' })).rows.map((r) => r.name), ['Hana']);
  });

  it('does not list a student whose settings or profile are not synced yet', async () => {
    await put('user_aaaa01', 'progress', { totalXp: 100, daily: { '2026-10-05': { xp: 100 } } });
    await put('user_bbbb02', 'progress', { totalXp: 100, daily: { '2026-10-05': { xp: 100 } } });
    await put('user_bbbb02', 'settings', { leagueJoined: true });
    assert.equal((await board()).rows.length, 0);
  });

  it('gives students with the same XP the same rank, and does not rank students with no XP', async () => {
    await student('user_aaaa01', { name: 'Ada', daily: { '2026-10-05': 100 } });
    await student('user_bbbb02', { name: 'Ben', daily: { '2026-10-05': 100 } });
    await student('user_cccc03', { name: 'Cy', daily: { '2026-10-05': 50 } });
    await student('user_dddd04', { name: 'Dee', daily: {} });
    const b = await board();
    assert.deepEqual(b.rows.map((r) => [r.rank, r.name]), [[1, 'Ada'], [1, 'Ben'], [3, 'Cy']]);
    assert.equal(b.total, 3);
  });

  it('shows only the first name, never an id or an email', async () => {
    await student('user_aaaa01', { name: '  Ada   Lovelace  ', daily: { '2026-10-05': 10 } });
    await student('user_bbbb02', { name: '', daily: { '2026-10-05': 5 } });
    const b = await board();
    assert.deepEqual(b.rows.map((r) => r.name), ['Ada', 'Student']);
    assert.ok(!JSON.stringify(b).includes('user_'));
  });

  it('caps what one day can add, so a forged number cannot win by itself', async () => {
    await student('user_aaaa01', { daily: { '2026-10-05': 9_000_000 } });
    assert.equal((await board()).rows[0].xp, 2000);
  });

  it('ignores junk in the documents instead of failing', async () => {
    await student('user_aaaa01', { name: 'Good', daily: { '2026-10-05': 70 } });
    await student('user_bbbb02', { name: 'Junk1', progress: { totalXp: 'lots', daily: 'nope' } });
    await student('user_cccc03', { name: 'Junk2', progress: { totalXp: -5, daily: { 'yesterday': { xp: 50 }, '2026-10-06': { xp: 'many' }, '2026-10-07': { xp: -9 }, '2026-10-08': 'x', '2026-10-09': { xp: 30 } } } });
    await student('user_dddd04', { name: 'Junk3', profile: { name: 42, academic: { path: 'GCE_AL' } }, progress: { daily: null } });
    const b = await board();
    assert.deepEqual(b.rows.map((r) => [r.name, r.xp]), [['Good', 70], ['Junk2', 30]]);
    assert.equal(b.rows[1].totalXp, 0);
  });

  it('tells the viewer where they are, flags their row, and who is just ahead', async () => {
    await student('user_aaaa01', { name: 'Ada', totalXp: 2000, daily: { '2026-10-05': 300 } });
    await student('user_bbbb02', { name: 'Ben', daily: { '2026-10-05': 200 } });
    await student('user_viewer1', { name: 'Vee', totalXp: 120, daily: { '2026-10-06': 150 } });
    const b = await board('user_viewer1');
    assert.deepEqual(b.you, { name: 'Vee', xp: 150, totalXp: 120, rank: 3, above: { rank: 2, name: 'Ben', xp: 200 } });
    assert.deepEqual(b.rows.map((r) => r.mine), [false, false, true]);
    assert.equal((await board('user_aaaa01')).you.above, null, 'nobody is ahead of first place');
  });

  it('knows a joined student with no XP yet, without ranking them', async () => {
    await student('user_aaaa01', { name: 'Ada', daily: { '2026-10-05': 100 } });
    await student('user_viewer1', { name: 'Vee', daily: {} });
    const b = await board('user_viewer1');
    assert.equal(b.you.rank, null);
    assert.equal(b.you.xp, 0);
    assert.deepEqual(b.you.above, { rank: 1, name: 'Ada', xp: 100 });
  });

  it('still reports the viewer\'s rank when they are outside the page that is returned', async () => {
    for (let i = 1; i <= 5; i++) await student(`user_stud${i}00`, { name: `S${i}`, daily: { '2026-10-05': 100 * (6 - i) } });
    await student('user_viewer1', { name: 'Vee', daily: { '2026-10-05': 10 } });
    const b = await board('user_viewer1', { limit: 3 });
    assert.equal(b.rows.length, 3);
    assert.equal(b.total, 6);
    assert.equal(b.you.rank, 6);
    assert.equal(b.you.above.name, 'S5');
  });

  it('caps the page size', async () => {
    await student('user_aaaa01', { daily: { '2026-10-05': 10 } });
    assert.equal((await board('user_viewer1', { limit: 100000 })).rows.length, 1);
    assert.equal((await board('user_viewer1', { limit: 0 })).rows.length, 1, 'at least one row');
  });

  it('is empty, not an error, when nobody has joined', async () => {
    assert.deepEqual(await board(), { total: 0, rows: [], you: null });
  });

  it('forgets a student completely when their documents are deleted (account deletion)', async () => {
    await student('user_aaaa01', { daily: { '2026-10-05': 100 } });
    await db.query('select public.sync_delete_user($1)', ['user_aaaa01']);
    assert.equal((await board()).rows.length, 0);
  });
});
