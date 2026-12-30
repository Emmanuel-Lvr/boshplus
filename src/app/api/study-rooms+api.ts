import { authConfigFromEnv, userIdOf } from '@/server/auth';
import { guard } from '@/server/guard';
import {
  db,
  failed,
  parseChat,
  parseCountry,
  parseFilters,
  parseHostAction,
  parseQuickMatch,
  parseReaction,
  parseReason,
  parseRematch,
  parseRoomId,
  parseSettings,
  questionsFor,
  rematchSettings,
  type Answer,
  type QuestionSet,
  type Refusal,
} from '@/server/study-rooms';
import { DbError, dbConfigFromEnv } from '@/server/supabase';
import { parseRoomCode } from '@/rooms/quiz/rules';
import type { NewRoomInput, RoomState } from '@/rooms/quiz/types';

/**
 * Quiz Battles. Every call needs `Authorization: Bearer <Clerk session token>`. The rules and the clock live in
 * Postgres (supabase/migrations/0016_quiz_rooms.sql): each call moves the room on to where it should be, so the app only
 * reads and asks; it never decides a time, a score or a rank.
 *
 *   GET  ?view=state&room=<id>&since=<cursor>   the room as this student sees it, with events after the cursor
 *   GET  ?view=explore&q=&level=&subject=&topic=&difficulty=&language=&status=&free=1&sort=   public rooms
 *   GET  ?view=peek&code=BOSH-7K9P              what the join screen needs to know first
 *   GET  ?view=mine                             the room the student is in now
 *   GET  ?view=live                             students in rooms now, open rooms, countries shown
 *   GET  ?view=history | ?view=game&session=<id> | ?view=rewards
 *   POST { action: 'create', settings, country? }                 -> state
 *   POST { action: 'quick', prefs, country? }                     -> state (an open room, or a new waiting one)
 *   POST { action: 'join', code | room, password?, spectate?, country? } -> state
 *   POST { action: 'answer', room, index, choice }                -> state (+ already)
 *   POST { action: 'ready', room, ready } | 'start' | 'leave'
 *   POST { action: 'host', room, op, target?, value? }            host only: lock, unlock, remove, promote, approve, deny,
 *                                                                 end, new_code, chat, approval, team
 *   POST { action: 'settings', room, settings }                   host only, while waiting
 *   POST { action: 'rematch', room, kind: new|same|harder|topic, topic? }   host only, after a game
 *   POST { action: 'team', room, team } | 'react' { kind } | 'chat' { body }
 *   POST { action: 'report', room, target, reason?, block? }
 *   POST { action: 'ack', ids }                                   rewards added on the phone
 *
 * Refusals come back as { error: <code>, message } with a status; the app shows its own words for each code.
 */

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const STATUS: Record<Refusal, number> = {
  not_found: 404, expired: 410, removed: 403, blocked: 403, locked: 423, password: 401, wrong_password: 401, full: 409, not_member: 404,
  forbidden: 403, not_open: 409, spectator: 403, pending: 409, no_questions: 422, chat_off: 409, slow_down: 429, bad_request: 400, busy: 503,
};
const MESSAGES: Record<Refusal, string> = {
  not_found: 'That room could not be found. Check the code.',
  expired: 'That room has ended.',
  removed: 'The host removed you from this room.',
  blocked: 'You cannot join this room.',
  locked: 'The host has locked this room.',
  password: 'This room needs a password.',
  wrong_password: 'That password is not right.',
  full: 'That room is full.',
  not_member: 'You are not in that room any more.',
  forbidden: 'Only the host can do that.',
  not_open: 'That cannot be done right now.',
  spectator: 'Spectators watch: they cannot answer.',
  pending: 'Wait for the host to let you in.',
  no_questions: 'There are no questions for that yet. Try another topic, or let Professor Ollie write them.',
  chat_off: 'Chat is off right now.',
  slow_down: 'Slow down a little.',
  bad_request: 'That did not work. Please try again.',
  busy: 'Please try again in a moment.',
};
const refuse = (r: Refusal) => json({ error: r, message: MESSAGES[r] }, STATUS[r]);
const bad = (message: string) => json({ error: 'bad_request', message }, 400);
const reply = (a: Answer) => ('refusal' in a ? refuse(a.refusal) : json(a.state));

async function caller(request: Request): Promise<{ userId: string } | { response: Response }> {
  if (!authConfigFromEnv() || !dbConfigFromEnv()) {
    return { response: json({ error: 'not_configured', message: 'Quiz battles are not set up on the server yet.' }, 503) };
  }
  const userId = await userIdOf(request);
  if (!userId) return { response: json({ error: 'unauthorized', message: 'Please sign in again.' }, 401) };
  const blocked = await guard(request, 'quizRoom');
  return blocked ? { response: blocked } : { userId };
}

function failure(error: unknown): Response {
  if (error instanceof DbError) return json({ error: error.code, message: error.message }, error.status);
  console.error('[study-rooms] unexpected', error instanceof Error ? error.message : error);
  return json({ error: 'server', message: 'Something went wrong. Please try again.' }, 500);
}

const seedOf = (userId: string) => `${userId}:${Date.now()}`;

/** AI questions cost a model request: they have their own, tighter limit. */
async function aiAllowed(request: Request, s: NewRoomInput): Promise<Response | null> {
  return s.source === 'ai' ? guard(request, 'quizRoomAi') : null;
}

/** The room's settings as they are now, as the create form would send them (for rematches and settings changes). */
const settingsOf = (st: RoomState): NewRoomInput => ({
  name: st.room.name,
  visibility: st.room.visibility,
  mode: st.room.mode,
  level: st.room.level,
  subject: st.room.subject,
  topic: st.room.topic,
  difficulty: st.room.difficulty,
  language: st.room.language,
  questionCount: st.room.questionCount,
  timePerQuestion: st.room.timePerQuestion,
  maxPlayers: st.room.maxPlayers,
  source: st.room.source,
});

async function read(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  const params = new URL(request.url).searchParams;
  try {
    switch (params.get('view')) {
      case 'state': {
        const room = parseRoomId(params.get('room'));
        if (!room) return bad('That room could not be found.');
        const since = params.get('since');
        const cursor = since !== null && /^\d{1,15}$/.test(since) ? Number(since) : null;
        return reply(await db.state(who.userId, room, cursor));
      }
      case 'explore':
        return json(await db.explore(who.userId, parseFilters(params)));
      case 'peek': {
        const code = parseRoomCode(params.get('code'));
        if (!code) return bad('A room code looks like BOSH-7K9P.');
        const peek = await db.peek(who.userId, code);
        return 'refusal' in peek ? refuse(peek.refusal) : json({ room: peek });
      }
      case 'mine':
        return json({ room: await db.mine(who.userId) });
      case 'live':
        return json(await db.live());
      case 'history':
        return json({ games: await db.history(who.userId) });
      case 'game': {
        const session = parseRoomId(params.get('session'));
        if (!session) return bad('That game could not be found.');
        const game = await db.game(who.userId, session);
        return game ? json({ game }) : refuse('not_found');
      }
      case 'rewards':
        return json(await db.rewards(who.userId));
      default:
        return bad('Unknown request.');
    }
  } catch (error) {
    return failure(error);
  }
}

async function write(request: Request) {
  const who = await caller(request);
  if ('response' in who) return who.response;
  let body: Record<string, any>;
  try {
    body = (await request.json()) as Record<string, any>;
  } catch {
    return bad('Invalid request.');
  }
  const { userId } = who;
  const country = parseCountry(body.country);
  try {
    if (body.action === 'create') {
      const s = parseSettings(body.settings);
      if (failed(s)) return bad(s.error);
      const limited = await aiAllowed(request, s);
      if (limited) return limited;
      const set = await questionsFor(s, seedOf(userId));
      if (set.questions.length === 0) return refuse('no_questions');
      return reply(await db.create(userId, s, set, country, false));
    }

    if (body.action === 'quick') {
      const prefs = parseQuickMatch(body.prefs);
      if (failed(prefs)) return bad(prefs.error);
      // An open room first. Taking its last place can fail when someone else was quicker: then look again.
      for (let tries = 0; tries < 3; tries += 1) {
        const match = await db.quickMatch(userId, prefs);
        if (!match.room) break;
        const joined = await db.join(userId, { room: match.room }, null, false, country);
        if (!('refusal' in joined)) return json({ ...joined.state, match: { tier: match.tier, created: false } });
        if (joined.refusal !== 'full') break;
      }
      // Nothing fits: a public waiting room of our own (the database looks once more, under a lock, before making it).
      const s = parseSettings({ name: prefs.language === 'fr' ? 'Match rapide' : 'Quick Match', visibility: 'public', mode: 'classic', ...prefs, questionCount: 10, timePerQuestion: 20, maxPlayers: 8, source: 'official' }, { quick: true });
      if (failed(s)) return bad(s.error);
      const set = await questionsFor(s, seedOf(userId));
      if (set.questions.length === 0) return refuse('no_questions');
      const made = await db.create(userId, s, set, country, true);
      if ('refusal' in made) return refuse(made.refusal);
      return json({ ...made.state, match: { tier: null, created: made.state.you?.host === true } });
    }

    if (body.action === 'join') {
      const code = body.code !== undefined ? parseRoomCode(body.code) : null;
      const room = body.room !== undefined ? parseRoomId(body.room) : null;
      if (!code && !room) return bad('A room code looks like BOSH-7K9P.');
      const password = typeof body.password === 'string' ? body.password.slice(0, 64) : null;
      return reply(await db.join(userId, code ? { code } : { room: room! }, password, body.spectate === true, country));
    }

    if (body.action === 'ack') {
      const ids = Array.isArray(body.ids) ? body.ids.filter((id: unknown) => parseRoomId(id)).slice(0, 50) : [];
      return json({ claimed: await db.ack(userId, ids) });
    }

    const room = parseRoomId(body.room);
    if (!room) return bad('That room could not be found.');

    switch (body.action) {
      case 'answer': {
        const { index, choice } = body;
        if (!Number.isInteger(index) || !Number.isInteger(choice) || index < 0 || index > 29 || choice < 0 || choice > 5) return bad('Choose an answer.');
        return reply(await db.answer(userId, room, index, choice));
      }
      case 'ready':
        return reply(await db.ready(userId, room, body.ready === true));
      case 'start':
        return reply(await db.start(userId, room));
      case 'leave':
        await db.leave(userId, room);
        return json({ ok: true });
      case 'host': {
        const op = parseHostAction(body.op);
        if (!op) return bad('Unknown request.');
        const target = body.target === undefined || body.target === null ? null : parseRoomId(body.target);
        if (body.target && !target) return bad('That player could not be found.');
        const value = typeof body.value === 'string' ? body.value.slice(0, 10) : null;
        return reply(await db.host(userId, room, op, target, value));
      }
      case 'settings': {
        const s = parseSettings(body.settings);
        if (failed(s)) return bad(s.error);
        const now = await db.state(userId, room, null);
        if ('refusal' in now) return refuse(now.refusal);
        if (!now.state.you?.host) return refuse('forbidden');
        const before = settingsOf(now.state);
        // New questions only when what they are about changed (or the host wrote new ones).
        const sameQuestions = s.source !== 'custom' && (['level', 'subject', 'topic', 'difficulty', 'language', 'questionCount', 'source'] as const).every((k) => s[k] === before[k]);
        let set: QuestionSet | null = null;
        if (!sameQuestions) {
          const limited = await aiAllowed(request, s);
          if (limited) return limited;
          set = await questionsFor(s, seedOf(userId));
          if (set.questions.length === 0) return refuse('no_questions');
        }
        return reply(await db.settings(userId, room, s, set));
      }
      case 'rematch': {
        const kind = parseRematch(body.kind);
        if (!kind) return bad('Choose how to play again.');
        const now = await db.state(userId, room, null);
        if ('refusal' in now) return refuse(now.refusal);
        if (!now.state.you?.host) return refuse('forbidden');
        if (now.state.room.status !== 'finished' || !now.state.final) return refuse('not_open');
        const before = settingsOf(now.state);
        const topic = kind === 'topic' ? (typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim().slice(0, 120) : null) : before.topic;
        const next = rematchSettings(before, kind, topic);
        const last = await db.game(userId, now.state.final.sessionId);
        const lastQuestions = (last?.questions ?? []).map((q, i) => ({ ref: `again:${i}`, kind: 'mcq' as const, prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation }));
        let set: QuestionSet;
        // The same questions again, or a room of the host's own questions (there are no others to draw from).
        if (kind === 'same' || before.source === 'custom') {
          set = { questions: lastQuestions, note: null };
        } else {
          const limited = await aiAllowed(request, next);
          if (limited) return limited;
          set = await questionsFor(next, seedOf(userId), {}, lastQuestions.map((q) => q.prompt));
        }
        if (set.questions.length === 0) return refuse('no_questions');
        const changes: Record<string, unknown> = { difficulty: next.difficulty };
        if (kind === 'topic') changes.topic = next.topic ?? '';
        return reply(await db.rematch(userId, room, changes, set));
      }
      case 'team': {
        if (body.team !== 'red' && body.team !== 'blue') return bad('Choose a team.');
        return reply(await db.team(userId, room, body.team));
      }
      case 'react': {
        const kind = parseReaction(body.kind);
        if (!kind) return bad('Choose a reaction.');
        return reply(await db.react(userId, room, kind));
      }
      case 'chat': {
        const text = parseChat(body.body);
        if (failed(text)) return json({ error: 'chat_blocked', message: text.error }, 422);
        return reply(await db.chat(userId, room, text));
      }
      case 'report': {
        const target = parseRoomId(body.target);
        if (!target) return bad('That player could not be found.');
        const reason = body.reason === undefined || body.reason === null ? null : parseReason(body.reason);
        if (body.reason && !reason) return bad('Choose a reason.');
        const refusal = await db.report(userId, room, target, reason, body.block === true);
        return refusal ? refuse(refusal) : json({ ok: true });
      }
      default:
        return bad('Unknown request.');
    }
  } catch (error) {
    return failure(error);
  }
}

/**
 * An app from before the Most improved award cannot draw a medal it does not know. Newer apps say so with a header; everyone
 * else gets their results without that one (its coins are still theirs).
 */
async function forThisApp(request: Request, answer: Response): Promise<Response> {
  if (request.headers.get('x-quiz-awards')) return answer;
  const text = await answer.text();
  const body = text.includes('"most_improved"') ? JSON.stringify(JSON.parse(text, (key, v) => (key === 'awards' && Array.isArray(v) ? v.filter((a) => a !== 'most_improved') : v))) : text;
  return new Response(body, { status: answer.status, headers: answer.headers });
}

export const GET = async (request: Request) => forThisApp(request, await read(request));
export const POST = async (request: Request) => forThisApp(request, await write(request));
