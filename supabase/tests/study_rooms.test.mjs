// The study-rooms migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0007_study_rooms.sql');

let db;
const call = async (fn, ...args) => {
  const marks = args.map((_, i) => `$${i + 1}`).join(',');
  return (await db.query(`select public.${fn}(${marks}) as r`, args)).rows[0].r;
};
const put = (user, key, data) =>
  db.query('insert into public.user_data (user_id, key, data) values ($1, $2, $3::jsonb) on conflict (user_id, key) do update set data = excluded.data', [user, key, JSON.stringify(data)]);
const create = (user = 'user_owner01', over = {}) => {
  const a = { subject: 'maths', focus: 1500, rest: 300, rounds: 4, ...over };
  return call('room_create', user, a.subject, a.focus, a.rest, a.rounds);
};
const ago = (seconds) => db.query(`update public.study_room_members set last_seen = now() - ($1 || ' seconds')::interval`, [String(seconds)]);

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.study_rooms cascade; truncate public.user_data');
});

describe('the study rooms migration', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('makes a room with a six character code, the owner as its first member and a timer that has not started', async () => {
    await put('user_owner01', 'profile', { name: 'Ada Lovelace', academic: { path: 'GCE_AL' } });
    await put('user_owner01', 'progress', { totalXp: 800 });
    const s = await create();
    assert.equal(s.ok, true);
    assert.match(s.room.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    assert.deepEqual([s.room.subject, s.room.focusSec, s.room.breakSec, s.room.rounds, s.room.startedAt, s.room.owner], ['maths', 1500, 300, 4, null, true]);
    assert.deepEqual(s.room.members, [{ name: 'Ada', totalXp: 800, here: true, you: true, owner: true, cheer: null, cheerAt: null }]);
    assert.ok(Date.parse(s.now) > 0, 'the server clock comes with the room');
  });

  it('never returns anybody\'s id', async () => {
    await create('user_owner01');
    const s = await create('user_other02');
    assert.ok(!JSON.stringify(s).includes('user_owner01'));
    assert.ok(!JSON.stringify(s).includes('user_other02'));
  });

  it('refuses lengths and subjects it does not allow', async () => {
    await assert.rejects(create('user_owner01', { focus: 10 }));
    await assert.rejects(create('user_owner01', { rounds: 99 }));
    await assert.rejects(create('user_owner01', { subject: 'Tell me a secret!' }));
  });

  it('lets others join with the code (any case, spaces round it), and shows everyone to everyone', async () => {
    const a = await create('user_owner01');
    const b = await call('room_join', 'user_friend02', `  ${a.room.code.toLowerCase()} `);
    assert.equal(b.ok, true);
    assert.equal(b.room.id, a.room.id);
    assert.equal(b.room.owner, false);
    assert.equal(b.room.members.length, 2);
    assert.deepEqual(b.room.members.map((m) => [m.you, m.owner]), [[false, true], [true, false]]);
    const again = await call('room_state', 'user_owner01', a.room.id);
    assert.equal(again.room.members.length, 2);
  });

  it('says not_found for a wrong code and not_member for a room you are not in', async () => {
    assert.deepEqual(await call('room_join', 'user_friend02', 'ZZZZZZ'), { ok: false, error: 'not_found' });
    const a = await create('user_owner01');
    assert.deepEqual(await call('room_state', 'user_stranger', a.room.id), { ok: false, error: 'not_member' });
    assert.deepEqual(await call('room_cheer', 'user_stranger', a.room.id, 'clap'), { ok: false, error: 'not_member' });
  });

  it('holds at most eight students', async () => {
    const a = await create('user_owner01');
    for (let i = 2; i <= 8; i += 1) assert.equal((await call('room_join', `user_member${i}`, a.room.code)).ok, true);
    assert.deepEqual(await call('room_join', 'user_ninth09', a.room.code), { ok: false, error: 'full' });
    // Someone already in can still read it.
    assert.equal((await call('room_join', 'user_member2', a.room.code)).ok, true);
  });

  it('keeps a student in one room: joining or creating another leaves the first', async () => {
    const a = await create('user_owner01');
    await call('room_join', 'user_friend02', a.room.code);
    const b = await create('user_other03');
    await call('room_join', 'user_friend02', b.room.code);
    assert.equal((await call('room_state', 'user_owner01', a.room.id)).room.members.length, 1);
    assert.equal((await call('room_mine', 'user_friend02')).id, b.room.id);
    const c = await create('user_friend02');
    assert.notEqual(c.room.id, b.room.id);
    assert.equal((await call('room_state', 'user_other03', b.room.id)).room.members.length, 1);
  });

  it('lets only the owner start and stop the timer', async () => {
    const a = await create('user_owner01');
    await call('room_join', 'user_friend02', a.room.code);
    assert.deepEqual(await call('room_start', 'user_friend02', a.room.id), { ok: false, error: 'forbidden' });
    assert.deepEqual(await call('room_start', 'user_stranger', a.room.id), { ok: false, error: 'not_member' });
    const started = await call('room_start', 'user_owner01', a.room.id);
    assert.ok(started.room.startedAt, 'started');
    const seen = await call('room_state', 'user_friend02', a.room.id);
    assert.equal(seen.room.startedAt, started.room.startedAt, 'everyone sees the same start');
    const stopped = await call('room_stop', 'user_owner01', a.room.id);
    assert.equal(stopped.room.startedAt, null);
  });

  it('passes the room to the member who has been there longest when the owner leaves, and removes an empty room', async () => {
    const a = await create('user_owner01');
    await call('room_join', 'user_friend02', a.room.code);
    await call('room_join', 'user_friend03', a.room.code);
    await call('room_leave', 'user_owner01', a.room.id);
    const s = await call('room_state', 'user_friend02', a.room.id);
    assert.equal(s.room.owner, true);
    assert.equal(s.room.members.length, 2);
    await call('room_leave', 'user_friend02', a.room.id);
    await call('room_leave', 'user_friend03', a.room.id);
    assert.deepEqual(await call('room_state', 'user_friend03', a.room.id), { ok: false, error: 'not_member' });
    assert.equal((await db.query('select count(*)::int as n from public.study_rooms')).rows[0].n, 0);
  });

  it('shows a quiet phone as away, and drops it after twenty minutes', async () => {
    const a = await create('user_owner01');
    await call('room_join', 'user_friend02', a.room.code);
    await db.query("update public.study_room_members set last_seen = now() - interval '2 minutes' where user_id = 'user_friend02'");
    const s = await call('room_state', 'user_owner01', a.room.id);
    assert.deepEqual(s.room.members.map((m) => [m.you, m.here]), [[true, true], [false, false]]);
    await db.query("update public.study_room_members set last_seen = now() - interval '25 minutes' where user_id = 'user_friend02'");
    const t = await call('room_state', 'user_owner01', a.room.id);
    assert.equal(t.room.members.length, 1);
  });

  it('reading the room marks the reader as here', async () => {
    const a = await create('user_owner01');
    await ago(300);
    const s = await call('room_state', 'user_owner01', a.room.id);
    assert.equal(s.room.members[0].here, true);
  });

  it('takes only the preset cheers, shows one for fifteen seconds, and slows a flood to one every three seconds', async () => {
    const a = await create('user_owner01');
    await call('room_join', 'user_friend02', a.room.code);
    assert.deepEqual(await call('room_cheer', 'user_friend02', a.room.id, 'hello there'), { ok: false, error: 'bad_request' });
    const s = await call('room_cheer', 'user_friend02', a.room.id, 'fire');
    assert.equal(s.room.members.find((m) => m.you).cheer, 'fire');
    const again = await call('room_cheer', 'user_friend02', a.room.id, 'clap');
    assert.equal(again.room.members.find((m) => m.you).cheer, 'fire', 'a second cheer within 3 seconds is ignored');
    await db.query("update public.study_room_members set cheer_at = now() - interval '20 seconds' where user_id = 'user_friend02'");
    const old = await call('room_state', 'user_owner01', a.room.id);
    assert.equal(old.room.members.find((m) => !m.you).cheer, null, 'an old cheer is no longer shown');
  });

  it('removes rooms nobody has used for twelve hours', async () => {
    const a = await create('user_owner01');
    await db.query("update public.study_rooms set active_at = now() - interval '13 hours'");
    await create('user_other02');
    assert.equal((await db.query('select count(*)::int as n from public.study_rooms where id = $1', [a.room.id])).rows[0].n, 0);
  });

  it('removes a student from their room when the account is deleted', async () => {
    const a = await create('user_owner01');
    await call('room_join', 'user_friend02', a.room.code);
    assert.equal(await call('room_delete_user', 'user_owner01'), 1);
    const s = await call('room_state', 'user_friend02', a.room.id);
    assert.equal(s.room.owner, true);
    assert.equal(s.room.members.length, 1);
    assert.equal(await call('room_delete_user', 'user_nobody99'), 0);
  });
});

describe('desks (0033): avatars and a cheer for one student', () => {
  const DESKS = read('0033_study_room_desks.sql');
  let old;
  before(async () => {
    // A room from before the migration, with somebody in it.
    old = new PGlite();
    await old.exec(read('0001_user_data.sql'));
    await old.exec(MIGRATION);
    await old.query("select public.room_create('user_owner01', 'maths', 1500, 300, 4)");
    await db.exec(DESKS);
  });
  after(async () => {
    await old.close();
  });

  it('can be run twice, and on a room that already has a student in it', async () => {
    await old.exec(DESKS);
    await old.exec(DESKS);
    const seat = (await old.query('select seat from public.study_room_members')).rows[0].seat;
    assert.match(seat, /^[0-9a-f-]{36}$/);
  });

  it('gives each student a seat of their own and the avatar they chose, and still no ids', async () => {
    await put('user_owner01', 'profile', { name: 'Ada Lovelace', avatar: 'scholar' });
    await put('user_friend02', 'profile', { name: 'Ben', avatar: '<script>' });
    const a = await create('user_owner01');
    const s = await call('room_join', 'user_friend02', a.room.code);
    assert.deepEqual(s.room.members.map((m) => m.avatar), ['scholar', null], 'only an id of a drawing gets through');
    assert.notEqual(s.room.members[0].seat, s.room.members[1].seat);
    assert.ok(!JSON.stringify(s).includes('user_'));
  });

  it('sends a cheer to one desk, or to everybody when no desk is named (a server from before)', async () => {
    const a = await create('user_owner01');
    const s = await call('room_join', 'user_friend02', a.room.code);
    const ada = s.room.members.find((m) => !m.you).seat;
    const sent = await call('room_cheer', 'user_friend02', a.room.id, 'fire', ada);
    assert.equal(sent.room.members.find((m) => m.you).cheerSeat, ada);
    await db.query("update public.study_room_members set cheer_at = now() - interval '4 seconds' where user_id = 'user_friend02'");
    const all = (await db.query("select public.room_cheer(p_user => 'user_friend02', p_room => $1, p_kind => 'star') as r", [a.room.id])).rows[0].r;
    assert.deepEqual([all.room.members.find((m) => m.you).cheer, all.room.members.find((m) => m.you).cheerSeat], ['star', null]);
  });

  it('sends nothing to a desk that is not in the room, or to yourself', async () => {
    const a = await create('user_owner01');
    const other = await create('user_other03');
    for (const seat of [other.room.members[0].seat, a.room.members[0].seat]) {
      const s = await call('room_cheer', 'user_owner01', a.room.id, 'clap', seat);
      assert.equal(s.ok, true);
      assert.equal(s.room.members[0].cheer, null);
    }
  });
});
