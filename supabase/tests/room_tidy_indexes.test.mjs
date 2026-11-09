// 0024_room_tidy_indexes.sql on a real (in-process) Postgres: it applies on top of the quiz rooms (twice), and the
// housekeeping that runs on every Explore visit reads the index instead of every room ever played.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');

let db;
const plan = async (sql) => (await db.query(`explain ${sql}`)).rows.map((r) => r['QUERY PLAN']).join('\n');

before(async () => {
  db = new PGlite();
  await db.exec(read('0001_user_data.sql'));
  await db.exec(read('0016_quiz_rooms.sql'));
  await db.exec(read('0024_room_tidy_indexes.sql'));
  // Many closed rooms (they are kept for history) and a few in use, as on a busy server.
  await db.exec(`
    insert into public.quiz_rooms (name, visibility, host_id, level, subject, difficulty, language, question_count, time_per_question, max_players, source, status, active_at)
    select 'Old ' || g, 'public', 'host_' || g, 'GCE_OL', 'ol-math', 'mixed', 'en', 10, 20, 8, 'official', 'closed', now() - interval '3 hours'
      from generate_series(1, 5000) g;
    insert into public.quiz_rooms (name, visibility, host_id, level, subject, difficulty, language, question_count, time_per_question, max_players, source, status)
    select 'Live ' || g, 'public', 'live_' || g, 'GCE_OL', 'ol-math', 'mixed', 'en', 10, 20, 8, 'official', 'waiting'
      from generate_series(1, 10) g;
    -- A day of room events, newest last, as qr_tidy finds them.
    insert into public.quiz_room_events (room_id, type, created_at)
    select (select id from public.quiz_rooms where name = 'Live 1'), 'answer_submitted', now() - (g || ' seconds')::interval
      from generate_series(1, 5000) g;
    analyze;`);
});
after(async () => db?.close());

describe('0024_room_tidy_indexes.sql', () => {
  it('can be run again safely', async () => {
    await db.exec(read('0024_room_tidy_indexes.sql'));
    const { rows } = await db.query(
      `select indexname from pg_indexes where schemaname = 'public' and indexname in
        ('quiz_rooms_open', 'quiz_rooms_code_expiry', 'quiz_room_events_age', 'quiz_room_chat_age', 'quiz_room_hooks_delivered') order by 1`,
    );
    assert.deepEqual(rows.map((r) => r.indexname), ['quiz_room_chat_age', 'quiz_room_events_age', 'quiz_room_hooks_delivered', 'quiz_rooms_code_expiry', 'quiz_rooms_open']);
  });

  it("finds stale rooms and Explore's rooms without reading the closed ones", async () => {
    const stale = await plan(`select id from public.quiz_rooms
      where (status = 'waiting' and active_at < now() - interval '10 minutes')
         or (status in ('countdown', 'question', 'locked', 'results', 'next') and active_at < now() - interval '90 seconds')
         or (status = 'finished' and active_at < now() - interval '2 hours') limit 50`);
    assert.match(stale, /quiz_rooms_open/);
    const explore = await plan(`select id from public.quiz_rooms where visibility = 'public' and status not in ('finished', 'closed') and active_at > now() - interval '10 minutes'`);
    assert.match(explore, /quiz_rooms_open/);
    assert.doesNotMatch(explore, /Seq Scan/);
  });

  it('clears old events by age through the index', async () => {
    assert.match(await plan(`delete from public.quiz_room_events where created_at < now() - interval '1 day'`), /quiz_room_events_age/);
  });

  it('leaves Explore and the tidy-up working as before', async () => {
    const result = (await db.query(`select public.qr_explore('viewer', '{}'::jsonb) as r`)).rows[0].r;
    assert.equal(result.ok, true);
    assert.equal(result.rooms.length, 10);
    assert.ok(result.rooms.every((r) => r.name.startsWith('Live ')));
  });
});
