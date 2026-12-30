// The quiz-rooms migration, run on a real (in-process) Postgres: this is the SQL that will run on Supabase.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
const MIGRATION = read('0016_quiz_rooms.sql');

let db;
const call = async (fn, ...args) => {
  const marks = args.map((a, i) => (a !== null && typeof a === 'object' ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',');
  const values = args.map((a) => (a !== null && typeof a === 'object' ? JSON.stringify(a) : a));
  return (await db.query(`select public.${fn}(${marks}) as r`, values)).rows[0].r;
};
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const put = (user, data) =>
  db.query("insert into public.user_data (user_id, key, data) values ($1, 'profile', $2::jsonb) on conflict (user_id, key) do update set data = excluded.data", [user, JSON.stringify(data)]);

const question = (i, correct = 1) => ({ ref: `q${i}`, prompt: `Question ${i}?`, options: ['A', 'B', 'C', 'D'], correct, explanation: `Because ${i}.` });
const QUESTIONS = (n, correct = 1) => Array.from({ length: n }, (_, i) => question(i, correct));
const settings = (over = {}) => ({
  name: 'Maths night', visibility: 'private', mode: 'classic', level: 'GCE_OL', subject: 'ol-math', topic: 'Algebra', difficulty: 'medium',
  language: 'en', questionCount: 3, timePerQuestion: 20, maxPlayers: 8, source: 'official', ...over,
});
const create = (user = 'user_host01', over = {}, questions = QUESTIONS(3), country = null) => call('qr_create', user, settings(over), questions, country);
const join = (user, code, over = {}) => call('qr_join', user, code, over.room ?? null, over.password ?? null, over.spectate ?? false, over.country ?? null);
const state = (user, room, since = null) => call('qr_state', user, room, since);
const answer = (user, room, idx, choice) => call('qr_answer', user, room, idx, choice);
// Makes the current phase due now: the next call moves the room on by exactly one step.
const due = (room) => db.query("update public.quiz_rooms set phase_ends_at = now() - interval '1 millisecond' where id = $1", [room]);
// Pretends the current question started `ms` ago (the server measures answers from its start).
const startedAgo = (room, ms) =>
  db.query(
    `update public.quiz_room_questions q set started_at = now() - ($2 || ' milliseconds')::interval, ends_at = now() - ($2 || ' milliseconds')::interval + interval '20 seconds'
       from public.quiz_rooms r where r.id = $1 and q.session_id = r.session_id and q.idx = r.current_index`,
    [room, String(ms)],
  );
const step = async (user, room) => {
  await due(room);
  return state(user, room);
};
/** Steps the room on until it reaches one of `statuses`. */
const stepTo = async (user, room, ...statuses) => {
  for (let i = 0; i < 10; i += 1) {
    const st = await state(user, room);
    if (statuses.includes(st.room.status)) return st;
    await due(room);
  }
  throw new Error(`room never reached ${statuses.join('/')}`);
};
/** From waiting to the first open question. */
const startGame = async (host, room) => {
  await call('qr_start', host, room);
  return step(host, room);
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
  await db.exec(`truncate public.quiz_rooms, public.quiz_room_sessions, public.quiz_room_results, public.quiz_room_rewards,
                 public.quiz_room_achievements, public.quiz_room_blocks, public.quiz_room_reports, public.quiz_room_hooks, public.user_data cascade`);
});

describe('making a room', () => {
  it('can be run twice without error (safe to re-apply)', async () => {
    await db.exec(MIGRATION);
  });

  it('gets a BOSH- code that is never digits only, a first session and its questions, with the creator as host', async () => {
    await put('user_host01', { name: 'Ada Lovelace', avatar: 'coder' });
    const s = await create('user_host01', {}, QUESTIONS(3), 'CM');
    assert.equal(s.ok, true);
    assert.match(s.room.code, /^BOSH-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);
    assert.match(s.room.code.slice(5), /[A-Z]/);
    assert.equal(s.room.status, 'waiting');
    assert.equal(s.room.questionCount, 3);
    assert.deepEqual(s.you, { pid: s.you.pid, role: 'host', status: 'active', ready: false, team: null, host: true });
    assert.equal(s.players.length, 1);
    assert.equal(s.players[0].name, 'Ada');
    assert.equal(s.players[0].avatar, 'coder');
    assert.equal(s.players[0].country, 'CM');
    assert.equal(s.question, null);
  });

  it('never returns an account id, a password or a correct answer before the reveal', async () => {
    const s = await create('user_host01', { password: 'sesame' });
    const ben = await join('user_ben002', s.room.code, { password: 'sesame' });
    const text = JSON.stringify(ben);
    assert.ok(!text.includes('user_host01') && !text.includes('user_ben002'));
    assert.ok(!text.includes('sesame'));
    assert.equal(ben.room.hasPassword, true);
    const q = await startGame('user_host01', s.room.id);
    assert.equal(q.room.status, 'question');
    assert.equal(q.question.prompt, 'Question 0?');
    assert.equal(q.reveal, null);
    assert.ok(!('correct' in q.question));
  });

  it('refuses a room with no questions', async () => {
    assert.deepEqual(await create('user_host01', {}, []), { ok: false, error: 'no_questions' });
  });

  it('gives the host a new code on request, and the old one stops working', async () => {
    const s = await create();
    const after = await call('qr_host', 'user_host01', s.room.id, 'new_code', null, null);
    assert.notEqual(after.room.code, s.room.code);
    assert.deepEqual(await join('user_ben002', s.room.code), { ok: false, error: 'not_found' });
    assert.equal((await join('user_ben002', after.room.code)).ok, true);
  });
});

describe('joining with a code', () => {
  it('reads the code in any case and tells a wrong one apart', async () => {
    const s = await create();
    assert.equal((await join('user_ben002', ` ${s.room.code.toLowerCase()} `)).ok, true);
    assert.deepEqual(await join('user_cy0003', 'BOSH-ZZZZ'), { ok: false, error: 'not_found' });
  });

  it('asks for the password, refuses a wrong one, and lets the right one in', async () => {
    const s = await create('user_host01', { password: 'sesame' });
    const peek = await call('qr_peek', 'user_ben002', s.room.code);
    assert.equal(peek.room.hasPassword, true);
    assert.deepEqual(await join('user_ben002', s.room.code), { ok: false, error: 'password' });
    assert.deepEqual(await join('user_ben002', s.room.code, { password: 'nope' }), { ok: false, error: 'wrong_password' });
    assert.equal((await join('user_ben002', s.room.code, { password: 'sesame' })).ok, true);
  });

  it('keeps a locked room shut', async () => {
    const s = await create();
    await call('qr_host', 'user_host01', s.room.id, 'lock', null, null);
    assert.deepEqual(await join('user_ben002', s.room.code), { ok: false, error: 'locked' });
    await call('qr_host', 'user_host01', s.room.id, 'unlock', null, null);
    assert.equal((await join('user_ben002', s.room.code)).ok, true);
  });

  it('gives the last place to one student only', async () => {
    const s = await create('user_host01', { maxPlayers: 2 });
    const [a, b] = await Promise.all([join('user_ben002', s.room.code), join('user_cy0003', s.room.code)]);
    const outcomes = [a.ok ? 'in' : a.error, b.ok ? 'in' : b.error].sort();
    assert.deepEqual(outcomes, ['full', 'in']);
    const n = await one("select count(*)::int as n from public.quiz_room_players where status = 'active' and role <> 'spectator'");
    assert.equal(n.n, 2);
    // A spectator still fits.
    assert.equal((await join('user_cy0003', s.room.code, { spectate: true })).you.role, 'spectator');
  });

  it('holds a student at the door until the host lets them in', async () => {
    const s = await create('user_host01', { approval: true });
    const wait = await join('user_ben002', s.room.code);
    assert.equal(wait.you.status, 'pending');
    const host = await state('user_host01', s.room.id);
    assert.equal(host.pending.length, 1);
    assert.equal(host.players.length, 1);
    const ok = await call('qr_host', 'user_host01', s.room.id, 'approve', host.pending[0].pid, null);
    assert.equal(ok.players.length, 2);
    assert.equal((await state('user_ben002', s.room.id)).you.status, 'active');
  });

  it('says a closed room has expired, and keeps a removed student out', async () => {
    const s = await create();
    const ben = await join('user_ben002', s.room.code);
    await call('qr_host', 'user_host01', s.room.id, 'remove', ben.you.pid, null);
    assert.deepEqual(await join('user_ben002', s.room.code), { ok: false, error: 'removed' });
    assert.deepEqual(await state('user_ben002', s.room.id), { ok: false, error: 'removed' });
    await call('qr_host', 'user_host01', s.room.id, 'end', null, null);
    assert.deepEqual(await join('user_cy0003', s.room.code), { ok: false, error: 'expired' });
  });

  it('only lets the host do host things', async () => {
    const s = await create();
    const ben = await join('user_ben002', s.room.code);
    assert.deepEqual(await call('qr_start', 'user_ben002', s.room.id), { ok: false, error: 'forbidden' });
    assert.deepEqual(await call('qr_host', 'user_ben002', s.room.id, 'lock', null, null), { ok: false, error: 'forbidden' });
    assert.deepEqual(await call('qr_host', 'user_ben002', s.room.id, 'remove', s.you.pid, null), { ok: false, error: 'forbidden' });
    assert.deepEqual(await call('qr_settings', 'user_ben002', s.room.id, settings(), QUESTIONS(3)), { ok: false, error: 'forbidden' });
    assert.deepEqual(await state('user_stranger', s.room.id), { ok: false, error: 'not_member' });
    assert.ok(ben.ok);
  });
});

describe('the state machine', () => {
  it('goes waiting -> countdown -> question -> locked -> results -> next -> question ... -> finished, on the server clock', async () => {
    const s = await create('user_host01', {}, QUESTIONS(2));
    const id = s.room.id;
    await join('user_ben002', s.room.code);
    const c = await call('qr_start', 'user_host01', id);
    assert.equal(c.room.status, 'countdown');
    const cd = Date.parse(c.room.phaseEndsAt) - Date.parse(c.now);
    assert.ok(cd > 3500 && cd <= 4000, `countdown of 4 s, got ${cd}`);
    // Polling early changes nothing.
    assert.equal((await state('user_ben002', id)).room.status, 'countdown');

    const q0 = await step('user_host01', id);
    assert.equal(q0.room.status, 'question');
    assert.equal(q0.question.index, 0);
    assert.equal(Date.parse(q0.question.endsAt) - Date.parse(q0.question.startedAt), 20_000);
    assert.equal(Date.parse(q0.room.phaseEndsAt) - Date.parse(q0.question.endsAt), 500, 'the network grace');

    const locked = await step('user_host01', id);
    assert.equal(locked.room.status, 'locked');
    assert.equal(locked.reveal, null);
    const results = await step('user_host01', id);
    assert.equal(results.room.status, 'results');
    assert.equal(results.reveal.correct, 1);
    assert.equal(results.reveal.explanation, 'Because 0.');
    const next = await step('user_host01', id);
    assert.equal(next.room.status, 'next');
    assert.deepEqual(next.question, { index: 1, total: 2 });
    const q1 = await step('user_host01', id);
    assert.equal(q1.room.status, 'question');
    assert.equal(q1.question.index, 1);
    await step('user_host01', id);
    await step('user_host01', id);
    const done = await step('user_host01', id);
    assert.equal(done.room.status, 'finished');
    assert.equal(done.final.standings.length, 2);
  });

  it('catches up exactly after a gap in polling: the phases chain from their own times', async () => {
    const s = await create('user_host01', {}, QUESTIONS(3));
    await call('qr_start', 'user_host01', s.room.id);
    // Nobody polled for 30 seconds: countdown (4 s) + question 0 (20.5 s) + lock (1.5 s) = 26 s, so we are in results.
    await db.query("update public.quiz_rooms set phase_ends_at = now() - interval '26 seconds' where id = $1", [s.room.id]);
    const st = await state('user_host01', s.room.id);
    assert.equal(st.room.status, 'results');
    assert.equal(st.room.index, 0);
    assert.equal(st.reveal.you.choice, null, 'not answered');
  });

  it('records one answer per student per question and never changes it', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    const first = await answer('user_ben002', s.room.id, 0, 2);
    assert.equal(first.already, false);
    assert.equal(first.question.yourChoice, 2);
    const again = await answer('user_ben002', s.room.id, 0, 1);
    assert.equal(again.already, true);
    assert.equal(again.question.yourChoice, 2);
    const rows = await one('select count(*)::int as n, min(choice) as c from public.quiz_room_answers where user_id = $1', ['user_ben002']);
    assert.deepEqual([rows.n, rows.c], [1, 2]);
  });

  it('refuses answers to a question that is not open, from spectators, and out of range', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await join('user_cy0003', s.room.code, { spectate: true });
    assert.deepEqual(await answer('user_ben002', s.room.id, 0, 1), { ok: false, error: 'not_open' });
    await startGame('user_host01', s.room.id);
    assert.deepEqual(await answer('user_ben002', s.room.id, 1, 1), { ok: false, error: 'not_open' });
    assert.deepEqual(await answer('user_cy0003', s.room.id, 0, 1), { ok: false, error: 'spectator' });
    assert.deepEqual(await answer('user_ben002', s.room.id, 0, 7), { ok: false, error: 'bad_request' });
  });

  it('closes the question as soon as everyone here has answered', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    assert.equal((await answer('user_host01', s.room.id, 0, 1)).room.status, 'question');
    const last = await answer('user_ben002', s.room.id, 0, 0);
    assert.equal(last.room.status, 'locked');
  });

  it('changes no score or rank while answers are locked: they move only at the reveal', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    await answer('user_host01', s.room.id, 0, 1);
    const locked = await answer('user_ben002', s.room.id, 0, 0);
    assert.equal(locked.room.status, 'locked');
    assert.deepEqual(locked.players.map((p) => [p.score, p.rank]), [[0, null], [0, null]]);
    assert.equal(locked.reveal, null);
    const shown = await stepTo('user_host01', s.room.id, 'results');
    assert.ok(shown.players.find((p) => p.you).score >= 100);
  });

  it('takes an answer in the grace after the end, and not after it', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    // 20.2 s after the start: past the 20 s on screen, inside the half-second for the network.
    await db.query(
      `update public.quiz_room_questions q set started_at = now() - interval '20200 milliseconds', ends_at = now() - interval '200 milliseconds'
         from public.quiz_rooms r where r.id = $1 and q.session_id = r.session_id and q.idx = 0`, [s.room.id]);
    await db.query("update public.quiz_rooms set phase_ends_at = now() + interval '300 milliseconds' where id = $1", [s.room.id]);
    const late = await answer('user_ben002', s.room.id, 0, 1);
    assert.equal(late.already, false);
    const row = await one('select response_ms from public.quiz_room_answers where user_id = $1', ['user_ben002']);
    assert.equal(row.response_ms, 20_000, 'capped at the time allowed');
    // Past the grace: closed.
    await due(s.room.id);
    assert.deepEqual(await answer('user_host01', s.room.id, 0, 1), { ok: false, error: 'not_open' });
  });

  it('counts a missed question as not answered, with all its time', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    await answer('user_host01', s.room.id, 0, 1);
    await stepTo('user_host01', s.room.id, 'results');
    const r = await one("select choice, response_ms, points from public.quiz_room_answers where user_id = 'user_ben002'");
    assert.deepEqual(r, { choice: null, response_ms: 20_000, points: 0 });
    const p = await one("select unanswered_count, wrong_count from public.quiz_room_players where user_id = 'user_ben002'");
    assert.deepEqual(p, { unanswered_count: 1, wrong_count: 0 });
  });

  it('lets a late student play while fewer than half the questions are asked, then only watch', async () => {
    const s = await create('user_host01', {}, QUESTIONS(4));
    await startGame('user_host01', s.room.id);
    assert.equal((await join('user_ben002', s.room.code)).you.role, 'player');
    await db.query('update public.quiz_rooms set current_index = 2 where id = $1', [s.room.id]);
    assert.equal((await join('user_cy0003', s.room.code)).you.role, 'spectator');
  });
});

describe('scoring and ranking', () => {
  it('pays 100 for a right answer plus up to 50 for speed, measured by the server', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    await startedAgo(s.room.id, 5000);
    await answer('user_host01', s.room.id, 0, 1); // 5 s (and a few ms) of 20: speed 50 * 0.75 = 37.5, so 37 or 38
    await answer('user_ben002', s.room.id, 0, 0); // wrong: everyone answered, so it locks at once
    const res = await stepTo('user_host01', s.room.id, 'results');
    assert.ok([37, 38].includes(res.reveal.you.speedBonus), `speed bonus ${res.reveal.you.speedBonus}`);
    assert.equal(res.reveal.you.points, 100 + res.reveal.you.speedBonus);
    assert.ok(res.reveal.you.responseMs >= 5000 && res.reveal.you.responseMs < 5500);
    assert.deepEqual(res.reveal.distribution, [1, 1, 0, 0]);
    const ben = await state('user_ben002', s.room.id);
    assert.deepEqual([ben.reveal.you.points, ben.reveal.you.correct], [0, false]);
  });

  it('adds 25 while on a streak of 3 or 4 and 50 from 5 on; a wrong answer starts again', async () => {
    const s = await create('user_host01', { questionCount: 7, timePerQuestion: 20 }, QUESTIONS(7));
    const id = s.room.id;
    await call('qr_start', 'user_host01', id);
    await step('user_host01', id);
    const plan = [1, 1, 1, 1, 1, 1, 0];
    const bonuses = [];
    for (let i = 0; i < plan.length; i += 1) {
      await db.query(
        `update public.quiz_room_questions q set started_at = now() - interval '20000 milliseconds' from public.quiz_rooms r where r.id = $1 and q.session_id = r.session_id and q.idx = r.current_index`, [id]);
      await answer('user_host01', id, i, plan[i]); // all at the very end: no speed bonus
      const r = await step('user_host01', id); // locked -> results
      bonuses.push([r.reveal.you.streak, r.reveal.you.streakBonus, r.reveal.you.points]);
      await step('user_host01', id); // next (or finished)
      if (i < plan.length - 1) await step('user_host01', id); // question
    }
    assert.deepEqual(bonuses, [[1, 0, 100], [2, 0, 100], [3, 25, 125], [4, 25, 125], [5, 50, 150], [6, 50, 150], [0, 0, 0]]);
    const me = await one("select longest_streak, current_streak, score from public.quiz_room_players where user_id = 'user_host01'");
    assert.deepEqual(me, { longest_streak: 6, current_streak: 0, score: 750 });
  });

  it('ranks by score, then correct answers, then the lower total time, and shares a rank on a full tie', async () => {
    const s = await create('user_host01', {}, QUESTIONS(1));
    for (const u of ['user_ben002', 'user_cy0003', 'user_dee004']) await join(u, s.room.code);
    await startGame('user_host01', s.room.id);
    await db.query(`update public.quiz_room_players set score = v.score, correct_count = v.c, total_response_ms = v.t
                      from (values ('user_host01', 300, 3, 9000), ('user_ben002', 300, 3, 7000), ('user_cy0003', 300, 2, 1000), ('user_dee004', 300, 3, 7000)) as v(u, score, c, t)
                     where user_id = v.u`);
    await stepTo('user_host01', s.room.id, 'results'); // scored: nobody answered, so totals grow by 20 s each, ties stay ties
    const ranks = Object.fromEntries((await db.query("select user_id, rank from public.quiz_room_players")).rows.map((r) => [r.user_id, r.rank]));
    assert.deepEqual(ranks, { user_ben002: 1, user_dee004: 1, user_host01: 3, user_cy0003: 4 });
  });

  it('shows rank movement after each question', async () => {
    const s = await create('user_host01', {}, QUESTIONS(2));
    await join('user_ben002', s.room.code);
    await startGame('user_host01', s.room.id);
    await answer('user_host01', s.room.id, 0, 1);
    await answer('user_ben002', s.room.id, 0, 0);
    await step('user_host01', s.room.id);
    await step('user_host01', s.room.id);
    await step('user_host01', s.room.id);
    await answer('user_host01', s.room.id, 1, 0);
    await startedAgo(s.room.id, 1000);
    await answer('user_ben002', s.room.id, 1, 1);
    await step('user_host01', s.room.id);
    const r = await step('user_ben002', s.room.id);
    const ben = r.players.find((p) => p.you);
    assert.deepEqual([ben.prevRank, ben.rank], [2, 2]);
    assert.equal(r.players.find((p) => !p.you).rank, 1);
  });
});

describe('the end of a game', () => {
  const playAll = async (id, players, choices) => {
    await call('qr_start', players[0], id);
    await stepTo(players[0], id, 'question');
    for (let i = 0; i < choices.length; i += 1) {
      for (let k = 0; k < players.length; k += 1) {
        if (choices[i][k] !== null) await answer(players[k], id, i, choices[i][k]);
      }
      await stepTo(players[0], id, 'results');
      await due(id);
      await stepTo(players[0], id, 'question', 'finished');
    }
    return state(players[0], id);
  };

  it('gives a final leaderboard, earned awards only, and rewards that can be claimed once', async () => {
    const s = await create('user_host01', {}, QUESTIONS(5));
    await join('user_ben002', s.room.code);
    const done = await playAll(s.room.id, ['user_host01', 'user_ben002'], [[1, 0], [1, 0], [1, 1], [1, null], [1, 0]]);
    assert.equal(done.room.status, 'finished');
    const [first, second] = done.final.standings;
    assert.equal(first.you, true);
    assert.deepEqual([first.rank, first.correct, first.accuracy, first.longestStreak], [1, 5, 100, 5]);
    assert.deepEqual([...first.awards].sort(), ['brain_master', 'sharp_shooter', 'speed_demon', 'unstoppable']);
    assert.deepEqual([second.rank, second.correct, second.wrong, second.unanswered, second.awards], [2, 1, 3, 1, []]);

    const mine = await call('qr_rewards', 'user_host01');
    const game = mine.unclaimed.find((r) => r.kind === 'game');
    assert.equal(game.xp, 10 + 2 * 5 + 15);
    assert.equal(game.coins, 5 + 25 + 40);
    assert.ok(mine.unclaimed.some((r) => r.kind === 'achievement:champion'));
    const ids = mine.unclaimed.map((r) => r.id);
    assert.equal((await call('qr_rewards_ack', 'user_host01', ids)).claimed, ids.length);
    assert.equal((await call('qr_rewards_ack', 'user_host01', ids)).claimed, 0, 'never twice');
    assert.equal((await call('qr_rewards', 'user_host01')).unclaimed.length, 0);
    // Finishing again (a retried call) pays nothing more.
    await call('qr_finish', s.room.id);
    assert.equal((await one("select count(*)::int as n from public.quiz_room_rewards where user_id = 'user_host01' and kind = 'game'")).n, 1);
  });

  it('gives Most improved to the one who climbed the most places, and to nobody in a game of two or without a real climb', async () => {
    await db.exec(read('0034_quiz_most_improved.sql'));
    const trio = ['user_host01', 'user_ben002', 'user_cy0003'];
    const given = (s) => s.final.standings.filter((x) => x.awards.includes('most_improved')).length;
    // Cy is last after the first question and wins in the end.
    const s = await create('user_host01', {}, QUESTIONS(4));
    await join('user_ben002', s.room.code);
    await join('user_cy0003', s.room.code);
    const done = await playAll(s.room.id, trio, [[1, 1, 0], [0, 0, 1], [0, 0, 1], [0, 0, 1]]);
    const cy = done.final.standings.find((x) => x.awards.includes('most_improved'));
    assert.equal(cy.rank, 1);
    assert.equal(cy.correct, 3);
    assert.equal(given(done), 1, 'one student only');
    const game = (await call('qr_rewards', 'user_cy0003')).unclaimed.find((r) => r.kind === 'game');
    assert.equal(game.coins, 5 + 25 + 10 * cy.awards.length, 'ten coins, like the other awards');
    // Nobody moves two places: no award.
    const flat = await create('user_host01', {}, QUESTIONS(2));
    await join('user_ben002', flat.room.code);
    await join('user_cy0003', flat.room.code);
    const still = await playAll(flat.room.id, trio, [[1, 0, 0], [1, 0, 0]]);
    assert.equal(given(still), 0);
    // Two players can only swap: no award either.
    const duo = await create('user_host01', {}, QUESTIONS(3));
    await join('user_ben002', duo.room.code);
    const pair = await playAll(duo.room.id, trio.slice(0, 2), [[1, 0], [0, 1], [0, 1]]);
    assert.equal(given(pair), 0);
  });

  it('keeps a history with every question, my answer, the right one, points, time and rank', async () => {
    const s = await create('user_host01', { name: 'Friday quiz' }, QUESTIONS(2));
    await join('user_ben002', s.room.code);
    await playAll(s.room.id, ['user_host01', 'user_ben002'], [[1, 0], [0, 1]]);
    const h = await call('qr_history', 'user_ben002', 10);
    assert.equal(h.games.length, 1);
    assert.equal(h.games[0].name, 'Friday quiz');
    assert.equal(h.games[0].players, 2);
    const g = await call('qr_game', 'user_ben002', h.games[0].sessionId);
    assert.equal(g.game.questions.length, 2);
    assert.deepEqual(g.game.questions.map((q) => [q.choice, q.correct, q.isCorrect]), [[0, 1, false], [1, 1, true]]);
    assert.ok(g.game.questions.every((q) => typeof q.rank === 'number' && q.explanation));
    assert.deepEqual(await call('qr_game', 'user_stranger', h.games[0].sessionId), { ok: false, error: 'not_found' });
  });

  it('adds up team scores and names the winning team', async () => {
    const s = await create('user_host01', { mode: 'teams' }, QUESTIONS(1));
    const ben = await join('user_ben002', s.room.code);
    assert.equal(ben.you.team, 'blue');
    const cy = await join('user_cy0003', s.room.code);
    assert.equal(cy.you.team, 'red');
    const done = await playAll(s.room.id, ['user_host01', 'user_ben002', 'user_cy0003'], [[1, 1, 1]]);
    assert.equal(done.final.winnerTeam, 'red');
    assert.equal(done.teams.red.players, 2);
  });

  it('plays again with the same group in a new session, and invites back who left', async () => {
    const s = await create('user_host01', {}, QUESTIONS(1));
    await join('user_ben002', s.room.code);
    await join('user_cy0003', s.room.code);
    await playAll(s.room.id, ['user_host01', 'user_ben002', 'user_cy0003'], [[1, 1, 1]]);
    await call('qr_leave', 'user_cy0003', s.room.id);
    const again = await call('qr_rematch', 'user_host01', s.room.id, { difficulty: 'hard' }, QUESTIONS(2));
    assert.equal(again.room.status, 'waiting');
    assert.equal(again.room.sessionNumber, 2);
    assert.equal(again.room.difficulty, 'hard');
    assert.equal(again.room.questionCount, 2);
    const hook = await one("select kind from public.quiz_room_hooks where user_id = 'user_cy0003' and kind = 'room_invited'");
    assert.equal(hook.kind, 'room_invited');
  });

  it('pays each achievement once ever', async () => {
    for (let game = 0; game < 2; game += 1) {
      const s = await create('user_host01', {}, QUESTIONS(1));
      await join('user_ben002', s.room.code);
      await playAll(s.room.id, ['user_host01', 'user_ben002'], [[1, 0]]);
    }
    const n = await one("select count(*)::int as n from public.quiz_room_rewards where user_id = 'user_host01' and kind = 'achievement:champion'");
    assert.equal(n.n, 1);
  });
});

describe('people coming and going', () => {
  it('hands the room to the player who has been there longest when the host leaves', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await join('user_cy0003', s.room.code);
    await join('user_dee004', s.room.code, { spectate: true });
    await call('qr_leave', 'user_host01', s.room.id);
    const ben = await state('user_ben002', s.room.id);
    assert.equal(ben.you.host, true);
    assert.equal(ben.room.status, 'waiting');
  });

  it('closes the room when the host leaves and only spectators are left', async () => {
    const s = await create();
    await join('user_dee004', s.room.code, { spectate: true });
    await call('qr_leave', 'user_host01', s.room.id);
    const st = await state('user_dee004', s.room.id);
    assert.deepEqual([st.room.status, st.room.closedReason], ['closed', 'host_left']);
  });

  it('lets the host promote someone else', async () => {
    const s = await create();
    const ben = await join('user_ben002', s.room.code);
    const after = await call('qr_host', 'user_host01', s.room.id, 'promote', ben.you.pid, null);
    assert.equal(after.you.host, false);
    assert.equal((await state('user_ben002', s.room.id)).you.host, true);
  });

  it('announces a phone that comes back after going quiet, and a reconnecting student sees the game where it is', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    const before = await state('user_host01', s.room.id);
    await db.query("update public.quiz_room_players set last_seen = now() - interval '45 seconds' where user_id = 'user_ben002'");
    await state('user_ben002', s.room.id);
    const host = await state('user_host01', s.room.id, before.cursor);
    assert.ok(host.events.some((e) => e.type === 'player_reconnected'));
  });

  it('closes a game that nobody is looking at any more', async () => {
    const s = await create();
    await startGame('user_host01', s.room.id);
    await db.query("update public.quiz_room_players set last_seen = now() - interval '5 minutes'");
    // A spectator looks in: the players are all gone.
    await join('user_dee004', s.room.code, { spectate: true });
    const st = await one('select status, closed_reason from public.quiz_rooms where id = $1', [s.room.id]);
    assert.deepEqual(st, { status: 'closed', closed_reason: 'abandoned' });
  });

  it('keeps a student in one room at a time', async () => {
    const a = await create('user_host01');
    const b = await create('user_host02');
    await join('user_ben002', a.room.code);
    await join('user_ben002', b.room.code);
    assert.deepEqual(await state('user_ben002', a.room.id), { ok: false, error: 'not_member' });
    assert.equal((await call('qr_mine', 'user_ben002')).id, b.room.id);
  });

  it('gives events after a cursor, never on the first read', async () => {
    const s = await create();
    const first = await state('user_host01', s.room.id);
    assert.deepEqual(first.events, []);
    await join('user_ben002', s.room.code);
    const next = await state('user_host01', s.room.id, first.cursor);
    assert.deepEqual(next.events.map((e) => e.type), ['player_joined']);
    assert.ok(!JSON.stringify(next.events).includes('user_ben002'));
  });
});

describe('quick match and explore', () => {
  const prefs = (over = {}) => ({ level: 'GCE_OL', subject: 'ol-math', topic: '', difficulty: 'medium', language: 'en', ...over });

  it('prefers an exact match, then the same subject at the same difficulty, then near matches', async () => {
    const near = await create('user_host01', { visibility: 'public', difficulty: 'hard', topic: 'Sets' });
    const same = await create('user_host02', { visibility: 'public', topic: 'Sets' });
    const exact = await create('user_host03', { visibility: 'public', topic: 'Algebra' });
    await create('user_host04', { visibility: 'private', topic: 'Algebra' });
    await create('user_host05', { visibility: 'public', language: 'fr', topic: 'Algebra' });
    assert.deepEqual(await call('qr_quick_match', 'user_me0001', prefs({ topic: 'Algebra' })), { ok: true, room: exact.room.id, tier: 1 });
    assert.deepEqual(await call('qr_quick_match', 'user_me0001', prefs({ topic: 'Geometry' })), { ok: true, room: same.room.id, tier: 2 });
    assert.deepEqual(await call('qr_quick_match', 'user_me0001', prefs({ topic: 'Geometry', difficulty: 'easy' })), { ok: true, room: near.room.id, tier: 3 });
    assert.deepEqual(await call('qr_quick_match', 'user_me0001', prefs({ level: 'HND' })), { ok: true, room: null });
  });

  it('never offers a full room, a locked one, or one hosted by someone blocked', async () => {
    const s = await create('user_host01', { visibility: 'public', maxPlayers: 2 });
    await join('user_ben002', s.room.code);
    assert.equal((await call('qr_quick_match', 'user_me0001', prefs())).room, null);
    const t = await create('user_host02', { visibility: 'public' });
    await call('qr_report', 'user_me0001', t.room.id, t.you.pid, null, true).catch(() => null);
    await db.query("insert into public.quiz_room_blocks (blocker, blocked) values ('user_me0001', 'user_host02')");
    assert.equal((await call('qr_quick_match', 'user_me0001', prefs())).room, null);
  });

  it('makes a waiting room when nothing fits, and joins a room that appeared meanwhile instead', async () => {
    const made = await create('user_me0001', { visibility: 'public', quick: true });
    assert.equal(made.you.host, true);
    const other = await create('user_ben002', { visibility: 'public', quick: true });
    assert.equal(other.room.id, made.room.id, 'the second student lands in the first one\'s room');
    assert.ok(other.room.autoStartAt, 'starts by itself soon');
  });

  it('starts a Quick Match room by itself once everyone is ready', async () => {
    const made = await create('user_me0001', { visibility: 'public', quick: true });
    await create('user_ben002', { visibility: 'public', quick: true });
    await call('qr_ready', 'user_me0001', made.room.id, true);
    const go = await call('qr_ready', 'user_ben002', made.room.id, true);
    assert.equal(go.room.status, 'countdown');
  });

  it('counts students here now, open rooms and the countries students chose to show', async () => {
    const a = await create('user_host01', { visibility: 'public' }, QUESTIONS(3), 'CM');
    await join('user_ben002', a.room.code, { country: 'NG' });
    await join('user_cy0003', a.room.code);
    await create('user_host02', { visibility: 'private' });
    await db.query("update public.quiz_room_players set last_seen = now() - interval '5 minutes' where user_id = 'user_host02'");
    assert.deepEqual(await call('qr_live_stats'), { ok: true, students: 3, rooms: 2, countries: 2 });
  });

  it('lists public rooms with filters and sorts, and flags only from students who share them', async () => {
    const a = await create('user_host01', { visibility: 'public', name: 'Algebra sprint' }, QUESTIONS(3), 'CM');
    await join('user_ben002', a.room.code, { country: 'NG' });
    await join('user_cy0003', a.room.code);
    await create('user_host02', { visibility: 'public', name: 'Chemistry', subject: 'ol-chemistry', difficulty: 'hard' });
    await create('user_host03', { visibility: 'private', name: 'Secret' });
    const all = await call('qr_explore', 'user_me0001', { sort: 'players' });
    assert.deepEqual(all.rooms.map((r) => r.name), ['Algebra sprint', 'Chemistry']);
    assert.deepEqual([...all.rooms[0].flags].sort(), ['CM', 'NG']);
    assert.equal(all.rooms[0].players, 3);
    assert.deepEqual((await call('qr_explore', 'user_me0001', { difficulty: 'hard' })).rooms.map((r) => r.name), ['Chemistry']);
    assert.deepEqual((await call('qr_explore', 'user_me0001', { q: 'sprint' })).rooms.map((r) => r.name), ['Algebra sprint']);
    assert.deepEqual((await call('qr_explore', 'user_me0001', { sort: 'newest' })).rooms.map((r) => r.name), ['Chemistry', 'Algebra sprint']);
    assert.ok(!JSON.stringify(all).includes('user_host01'));
  });
});

describe('chat, reactions and safety', () => {
  it('lets the lobby chat, slowly, and turns chat off during the quiz', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    assert.equal((await call('qr_chat', 'user_ben002', s.room.id, 'hello all')).chat.length, 1);
    assert.deepEqual(await call('qr_chat', 'user_ben002', s.room.id, 'again'), { ok: false, error: 'slow_down' });
    await startGame('user_host01', s.room.id);
    assert.deepEqual(await call('qr_chat', 'user_host01', s.room.id, 'hi'), { ok: false, error: 'chat_off' });
    assert.deepEqual((await state('user_host01', s.room.id)).chat, []);
  });

  it('hides chat from a student who blocked its writer', async () => {
    const s = await create();
    const ben = await join('user_ben002', s.room.code);
    await call('qr_chat', 'user_ben002', s.room.id, 'hello');
    await call('qr_report', 'user_host01', s.room.id, ben.you.pid, 'abuse', true);
    assert.deepEqual((await state('user_host01', s.room.id)).chat, []);
    const report = await one('select reason from public.quiz_room_reports');
    assert.equal(report.reason, 'abuse');
  });

  it('gives spectators only two reactions', async () => {
    const s = await create();
    await join('user_dee004', s.room.code, { spectate: true });
    assert.deepEqual(await call('qr_react', 'user_dee004', s.room.id, 'fire'), { ok: false, error: 'bad_request' });
    assert.equal((await call('qr_react', 'user_dee004', s.room.id, 'clap')).reactions.length, 1);
    assert.equal((await call('qr_react', 'user_host01', s.room.id, 'fire')).reactions.length, 2);
  });

  it('forgets a student who deletes their account, and passes their rooms on', async () => {
    const s = await create();
    await join('user_ben002', s.room.code);
    await call('qr_delete_user', 'user_host01');
    assert.equal((await one("select count(*)::int as n from public.quiz_room_players where user_id = 'user_host01'")).n, 0);
    assert.equal((await state('user_ben002', s.room.id)).you.host, true);
  });
});
