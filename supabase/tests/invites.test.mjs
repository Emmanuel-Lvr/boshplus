// "Invite a friend", run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f) && f < '0032').sort();

let db;
const call = async (fn, ...args) => (await db.query(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(',')}) as r`, args)).rows[0].r;
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
let versions = {};
const put = async (user, key, data) => {
  const k = `${user}/${key}`;
  const r = await db.query('select public.sync_put($1,$2,$3,$4::jsonb) as r', [user, key, versions[k] ?? 0, JSON.stringify(data)]);
  versions[k] = r.rows[0].r.version;
  return r.rows[0].r;
};
const day = (n = 0) => new Date(Date.now() + 3600_000 + n * 86400_000).toISOString().slice(0, 10);
const signUp = (user, name) => put(user, 'profile', { name, avatar: null });
const finish = (user, daily = {}) => put(user, 'progress', { lessonsDone: ['l1'], daily: { [day()]: { xp: 20, questions: 0, lessons: 1 }, ...daily } });
const join = async (friend, name, inviter = 'user_ada', device = `phone-${friend}-0000`) => {
  await signUp(friend, name);
  return call('invite_redeem', friend, await call('invite_code', inviter), device);
};
const daysLeft = async (user) => (new Date((await call('entitlement_get', user)).expiresAt) - Date.now()) / 86400_000;

before(async () => {
  db = new PGlite();
  for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
});
after(async () => db.close());
beforeEach(async () => {
  versions = {};
  await db.exec('delete from public.invites; delete from public.invite_codes; delete from public.invite_devices; delete from public.user_data; delete from public.entitlements; delete from public.notifications;');
  await signUp('user_ada', 'Ada Ngum');
});

describe('the code', () => {
  it('starts with the first name, stays the same, and avoids look-alike characters', async () => {
    const code = await call('invite_code', 'user_ada');
    assert.match(code, /^ADA[2-9A-HJKMNP-Z]{4}$/);
    assert.equal(await call('invite_code', 'user_ada'), code);
  });
  it('drops accents, and falls back for short or awkward names', async () => {
    await signUp('user_eloi', 'Éloïse');
    assert.match(await call('invite_code', 'user_eloi'), /^ELO/);
    await signUp('user_bo', 'Bo');
    assert.match(await call('invite_code', 'user_bo'), /^BSH/);
    await signUp('user_con', 'Constance');
    assert.match(await call('invite_code', 'user_con'), /^BSH/);
    assert.match(await call('invite_code', 'user_nobody'), /^BSH/);
  });
  it('is found however it is typed, and says only a first name', async () => {
    const code = await call('invite_code', 'user_ada');
    assert.deepEqual(await call('invite_lookup', ` ${code.slice(0, 3).toLowerCase()}-${code.slice(3)} `), { name: 'Ada', avatar: null });
    assert.equal(await call('invite_lookup', 'ZZZ2222'), null);
  });
});

describe('taking a gift', () => {
  it('works for a new account, once, and answers the same when asked twice', async () => {
    assert.deepEqual(await join('user_bih', 'Bih Tanda'), { ok: true });
    assert.deepEqual(await call('invite_redeem', 'user_bih', await call('invite_code', 'user_ada'), 'phone-user_bih-0000'), { ok: true });
    const s = await call('invite_state', 'user_ada');
    assert.equal(s.friends.length, 1);
    assert.equal(s.friends[0].name, 'Bih');
    assert.equal(s.friends[0].status, 'waiting');
    const n = await one("select actor_name, subject from public.notifications where user_id = 'user_ada' and kind = 'invite'");
    assert.deepEqual(n, { actor_name: 'Bih', subject: 'joined' });
  });
  it('refuses unknown codes, your own, a second code, used accounts and used phones', async () => {
    const mine = await call('invite_code', 'user_ada');
    assert.deepEqual(await call('invite_redeem', 'user_ada', mine, 'phone-ada-00000'), { error: 'own' });
    assert.deepEqual(await call('invite_redeem', 'user_bih', 'QQQ2222', 'phone-bih-00000'), { error: 'unknown' });
    await join('user_bih', 'Bih');
    await signUp('user_eric', 'Eric');
    assert.deepEqual(await call('invite_redeem', 'user_bih', await call('invite_code', 'user_eric'), 'phone-other-0000'), { error: 'not_new' });
    // The same phone with another new account.
    assert.deepEqual(await join('user_tabe', 'Tabe', 'user_ada', 'phone-user_bih-0000'), { error: 'not_new' });
    // An account that already finished a lesson, and one that studied weeks ago.
    await finish('user_old1');
    assert.deepEqual(await join('user_old1', 'Old'), { error: 'not_new' });
    await put('user_old2', 'progress', { lessonsDone: [], daily: { [day(-20)]: { xp: 5 } } });
    assert.deepEqual(await join('user_old2', 'Old'), { error: 'not_new' });
    assert.equal((await one('select count(*)::int as n from public.invites')).n, 1);
  });
  it('does not use up the phone when the account is refused', async () => {
    await finish('user_old1');
    await join('user_old1', 'Old', 'user_ada', 'phone-shared-000');
    assert.deepEqual(await join('user_new1', 'New', 'user_ada', 'phone-shared-000'), { ok: true });
  });
});

describe('the reward', () => {
  it('gives both 3 days when the first lesson reaches the account, and only once', async () => {
    await join('user_bih', 'Bih');
    await put('user_bih', 'progress', { lessonsDone: [], daily: {} });
    assert.equal((await call('entitlement_get', 'user_bih')).active, false);
    await finish('user_bih');
    for (const u of ['user_bih', 'user_ada']) {
      const e = await call('entitlement_get', u);
      assert.equal(e.active, true);
      assert.equal(e.source, 'invite');
      const days = await daysLeft(u);
      assert.ok(days > 2.9 && days <= 3, `days: ${days}`);
    }
    await finish('user_bih', { [day(1)]: { xp: 1 } });
    assert.ok((await daysLeft('user_ada')) <= 3);
    assert.equal((await call('invite_state', 'user_bih')).gift.status, 'done');
  });
  it('adds to Premium that was paid for and still says it was paid for', async () => {
    await call('entitlement_grant', 'user_ada', 30, 'payment', null);
    await join('user_bih', 'Bih');
    await finish('user_bih');
    assert.equal((await call('entitlement_get', 'user_ada')).source, 'payment');
    assert.ok((await daysLeft('user_ada')) > 32);
  });
  it('rewards five friends a month, gives the gold frame, and still pays the sixth friend', async () => {
    for (let i = 1; i <= 6; i++) {
      assert.deepEqual(await join(`user_f${i}`, `Friend${i}`), { ok: true });
      await finish(`user_f${i}`);
      assert.equal((await call('invite_state', 'user_ada')).gold, i >= 5);
    }
    const s = await call('invite_state', 'user_ada');
    assert.equal(s.month, 5);
    assert.equal(s.friends.filter((f) => f.paid).length, 5);
    assert.match(s.resets, /^\d{4}-\d{2}-01$/);
    assert.ok((await daysLeft('user_ada')) < 15.01);
    assert.equal((await call('entitlement_get', 'user_f6')).active, true);
  });
  it('never blocks a student from saving, even when the reward fails', async () => {
    await join('user_bih', 'Bih');
    await db.exec('alter function public.invite_grant(text) rename to invite_grant_off');
    try {
      await finish('user_bih');
      assert.equal((await one("select count(*)::int as n from public.user_data where user_id='user_bih' and key='progress'")).n, 1);
    } finally {
      await db.exec('alter function public.invite_grant_off(text) rename to invite_grant');
    }
    assert.equal((await call('entitlement_get', 'user_ada')).active, false);
    // The next save pays.
    await finish('user_bih', { [day(1)]: { xp: 1 } });
    assert.equal((await call('entitlement_get', 'user_ada')).active, true);
  });
});

describe('the week together', () => {
  const together = async (n) => {
    await join('user_bih', 'Bih');
    await finish('user_bih');
    const daily = Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), { xp: 10 }]));
    await put('user_bih', 'progress', { lessonsDone: ['l1'], daily });
    await put('user_ada', 'progress', { lessonsDone: ['l9'], daily: { ...daily, [day(n)]: { xp: 3 } } });
    return (await call('invite_state', 'user_ada')).weeks[0];
  };
  it('shows who studied on which day, from both sides', async () => {
    const w = await together(2);
    assert.equal(w.name, 'Bih');
    assert.equal(w.start, day());
    assert.equal(w.days.length, 7);
    assert.deepEqual(w.days.slice(0, 4).map((d) => [d.you, d.friend]), [[true, true], [true, true], [true, false], [false, false]]);
    assert.equal(w.shared, 2);
    const other = (await call('invite_state', 'user_bih')).weeks[0];
    assert.equal(other.name, 'Ada');
    assert.deepEqual(other.days.slice(0, 3).map((d) => [d.you, d.friend]), [[true, true], [true, true], [false, true]]);
    assert.equal(await call('invite_claim_week', 'user_ada', w.id), 0);
  });
  it('gives each of them the XP once, for five days together', async () => {
    const w = await together(5);
    assert.equal(w.shared, 5);
    assert.equal(await call('invite_claim_week', 'user_ada', w.id), 50);
    assert.equal(await call('invite_claim_week', 'user_ada', w.id), 0);
    assert.equal(await call('invite_claim_week', 'user_bih', w.id), 50);
    assert.equal(await call('invite_claim_week', 'user_eve1', w.id), 0);
    assert.equal((await call('invite_state', 'user_ada')).weeks[0].claimed, true);
  });
  it('sends one ready-made cheer a day, and only between the two', async () => {
    await join('user_bih', 'Bih');
    const id = (await call('invite_state', 'user_ada')).friends[0].id;
    assert.deepEqual(await call('invite_cheer', 'user_ada', id, 9), { error: 'bad_request' });
    assert.deepEqual(await call('invite_cheer', 'user_eve1', id, 1), { error: 'not_found' });
    assert.deepEqual(await call('invite_cheer', 'user_ada', id, 1), { ok: true });
    assert.deepEqual(await call('invite_cheer', 'user_ada', id, 2), { ok: true });
    const rows = (await db.query("select body, actor_name from public.notifications where user_id='user_bih' and subject='cheer'")).rows;
    assert.deepEqual(rows, [{ body: '1', actor_name: 'Ada' }]);
    assert.equal((await call('invite_state', 'user_ada')).friends[0].cheered, true);
  });
});

describe('deleting an account', () => {
  it("forgets the inviter but keeps the friend's gift", async () => {
    await join('user_bih', 'Bih');
    await call('invite_delete_user', 'user_ada');
    await finish('user_bih');
    assert.equal((await call('entitlement_get', 'user_bih')).active, true);
    const s = await call('invite_state', 'user_bih');
    assert.equal(s.gift.name, null);
    assert.equal(s.weeks.length, 0);
  });
  it("forgets the friend, and the inviter's month still counts them", async () => {
    await join('user_bih', 'Bih');
    await finish('user_bih');
    await call('invite_delete_user', 'user_bih');
    const s = await call('invite_state', 'user_ada');
    assert.equal(s.month, 1);
    assert.equal(s.friends.length, 0);
    assert.equal((await one("select count(*)::int as n from public.invites where friend = 'user_bih'")).n, 0);
  });
});

describe('running it again', () => {
  it('is safe and keeps everything', async () => {
    await join('user_bih', 'Bih');
    await db.exec(readFileSync(new URL('0031_invites.sql', dir), 'utf8'));
    assert.equal((await one('select count(*)::int as n from public.invites')).n, 1);
    await finish('user_bih');
    assert.equal((await call('entitlement_get', 'user_ada')).active, true);
  });
});
