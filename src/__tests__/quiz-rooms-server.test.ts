/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/study-rooms+api';
import { failed, parseCustomQuestions, parseSettings, questionsFor, refusalOf, shapeState, textProblem } from '@/server/study-rooms';
import type { NewRoomInput } from '@/rooms/quiz/types';

const ROOM = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const PID = '9a1d2c3b-4e5f-4a6b-8c7d-0e1f2a3b4c5d';
const SESSION = '5b2c7d8e-1f2a-4b3c-9d4e-5f6a7b8c9d0e';
const settings = (over: Record<string, unknown> = {}) => ({
  name: 'Maths night', visibility: 'public', mode: 'classic', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'medium', language: 'en',
  questionCount: 10, timePerQuestion: 20, maxPlayers: 8, source: 'official', ...over,
});
const snapshot = (over: Record<string, unknown> = {}) => ({
  ok: true,
  now: '2026-11-02T09:00:00.123+01:00',
  cursor: 7,
  room: { id: ROOM, code: 'BOSH-7K9P', name: 'Maths night', visibility: 'public', mode: 'classic', level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'medium', language: 'en', questionCount: 10, timePerQuestion: 20, maxPlayers: 8, source: 'official', status: 'waiting', index: 0, sessionId: SESSION, sessionNumber: 1 },
  you: { pid: PID, role: 'host', status: 'active', ready: false, team: null, host: true },
  players: [{ pid: PID, name: 'Ada Lovelace', avatar: 'coder', country: 'CM', role: 'host', you: true, here: true, score: 0 }],
  ...over,
});

describe('what a student may send', () => {
  it('takes a room from the lists the app offers, and refuses anything else', () => {
    expect(failed(parseSettings(settings()))).toBe(false);
    expect(parseSettings(settings({ name: '' }))).toEqual({ error: expect.any(String) });
    expect(parseSettings(settings({ subject: 'al-math' }))).toEqual({ error: expect.any(String) });
    expect(parseSettings(settings({ timePerQuestion: 17 }))).toEqual({ error: expect.any(String) });
    expect(parseSettings(settings({ maxPlayers: 500 }))).toEqual({ error: expect.any(String) });
    expect(parseSettings(settings({ name: 'call me 0677 123 456' }))).toEqual({ error: expect.any(String) });
    expect(parseSettings(settings({ name: 'shit room' }))).toEqual({ error: expect.any(String) });
  });

  it('keeps a password and host approval for private rooms only, and caps AI rooms at 10 questions', () => {
    const pub = parseSettings(settings({ password: 'sesame', approval: true })) as NewRoomInput;
    expect(pub.password).toBeUndefined();
    expect(pub.approval).toBe(false);
    const priv = parseSettings(settings({ visibility: 'private', password: 'sesame', approval: true })) as NewRoomInput;
    expect([priv.password, priv.approval]).toEqual(['sesame', true]);
    expect(parseSettings(settings({ visibility: 'private', password: 'abc' }))).toEqual({ error: expect.any(String) });
    expect((parseSettings(settings({ source: 'ai', questionCount: 20 })) as NewRoomInput).questionCount).toBe(10);
  });

  it('checks the host\'s own questions: shape, a right answer, and no rude words', () => {
    const q = { prompt: 'What is 2 + 2?', options: ['3', '4'], correct: 1 };
    expect(parseCustomQuestions([q, q, q])).toHaveLength(3);
    expect(parseCustomQuestions([q, q])).toEqual({ error: expect.any(String) });
    expect(parseCustomQuestions([q, q, { ...q, correct: 5 }])).toEqual({ error: expect.any(String) });
    expect(parseCustomQuestions([q, q, { ...q, options: ['4', '4'] }])).toEqual({ error: expect.any(String) });
    expect(parseCustomQuestions([q, q, { ...q, prompt: 'putain what is 2 + 2?' }])).toEqual({ error: expect.any(String) });
    expect(parseSettings(settings({ source: 'custom', questions: [q, q, q] }))).toEqual({ error: expect.any(String) });
  });

  it('refuses contact details and swearing in text others will read', () => {
    expect(textProblem('see you at www.example.com')).not.toBeNull();
    expect(textProblem('merde')).not.toBeNull();
    expect(textProblem('Good luck everyone')).toBeNull();
  });
});

describe('where the questions come from', () => {
  const base = parseSettings(settings()) as NewRoomInput;

  it('takes official questions from our own bank, with the right answer kept on the server', async () => {
    const set = await questionsFor(base, 'seed');
    expect(set.questions).toHaveLength(10);
    expect(set.questions[0]).toMatchObject({ kind: 'mcq', prompt: expect.any(String), correct: expect.any(Number) });
  });

  it('lets Professor Ollie write them, and uses official ones (and says so) when the AI fails', async () => {
    const ai = { ...base, source: 'ai' as const, questionCount: 5 };
    const writeAi = jest.fn(async () => [{ prompt: 'Q?', options: ['a', 'b', 'c', 'd'], correct: 2, explanation: 'Because.', verified: true }]);
    const written = await questionsFor(ai, 'seed', { writeAi: writeAi as never, aiAvailable: () => true });
    expect(written.questions[0]).toMatchObject({ ref: 'ai:0', prompt: 'Q?', correct: 2 });
    expect(written.questions).toHaveLength(5);
    const broken = await questionsFor(ai, 'seed', { writeAi: (async () => { throw new Error('down'); }) as never, aiAvailable: () => true });
    expect(broken.note).toBe('fallback');
    expect(broken.questions).toHaveLength(5);
  });

  it('has nothing to offer when a subject has no bank and the AI is down', async () => {
    const hnd = { ...base, level: 'HND' as const, subject: 'hnd-acc', source: 'ai' as const };
    expect((await questionsFor(hnd, 'seed', { aiAvailable: () => false })).questions).toEqual([]);
  });
});

describe('what the app receives', () => {
  it('cleans names, keeps only known values, never an account id, and reads Postgres times as strict ISO', () => {
    const s = shapeState(snapshot({ players: [{ pid: PID, name: 'ada@mail.com', avatar: '../x', country: 'XX', role: 'boss', you: true, here: true, score: 12, user_id: 'user_secret' }] }))!;
    expect(s.now).toBe('2026-11-02T08:00:00.123Z');
    expect(s.players[0]).toMatchObject({ name: 'Student', avatar: null, country: null, role: 'player', score: 12 });
    expect(JSON.stringify(s)).not.toContain('user_secret');
  });

  it('passes on only harmless fields of an event', () => {
    const s = shapeState(snapshot({ events: [{ id: 3, type: 'player_joined', at: '2026-11-02T08:00:00Z', data: { pid: PID, name: 'Ben', userId: 'user_secret', role: 'player' } }] }))!;
    expect(s.events[0].data).toEqual({ pid: PID, name: 'Ben', role: 'player' });
  });

  it('hides old chat that the word list now catches', () => {
    const s = shapeState(snapshot({ chat: [{ id: 1, pid: PID, name: 'Ben', body: 'hello', at: '2026-11-02T08:00:00Z' }, { id: 2, pid: PID, name: 'Ben', body: 'you shit', at: '2026-11-02T08:00:00Z' }] }))!;
    expect(s.chat.map((c) => c.body)).toEqual(['hello']);
  });

  it('knows a refusal from an answer', () => {
    expect(refusalOf({ ok: false, error: 'full' })).toBe('full');
    expect(refusalOf({ ok: false, error: 'weird' })).toBe('bad_request');
    expect(refusalOf(snapshot())).toBeNull();
  });
});

/* ------------------------------------------------------------------ the route, with a fake login and a fake database */

const ISSUER = 'https://clerk.example.com';
const enc = new TextEncoder();
const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
let privateKey: CryptoKey;
let pem: string;
beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  privateKey = pair.privateKey;
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  let bin = '';
  for (const b of spki) bin += String.fromCharCode(b);
  pem = `-----BEGIN PUBLIC KEY-----\n${btoa(bin)}\n-----END PUBLIC KEY-----`;
});
async function tokenFor(userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'k1' }));
  const body = b64url(JSON.stringify({ sub: userId, iss: ISSUER, exp: now + 60, nbf: now - 5 }));
  const sig = await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, privateKey, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const saved: Record<string, string | undefined> = {};
let dbCalls: { fn: string; args: Record<string, any> }[];
let dbAnswer: (fn: string, args: Record<string, any>) => unknown;

beforeEach(() => {
  dbCalls = [];
  dbAnswer = () => snapshot();
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn, args });
    return Response.json(dbAnswer(fn, args) as never);
  });
  global.fetch = mockFetch as never;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

let n = 0;
const newUser = () => `user_qroom${String(++n).padStart(4, '0')}`;
async function get(who: string | null, query: string, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.4.4.4', ...extra };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request(`http://localhost/api/study-rooms?${query}`, { headers }));
  return { status: r.status, body: (await r.json()) as any };
}
async function post(who: string | null, body: unknown) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.4.4.4', 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await POST(new Request('http://localhost/api/study-rooms', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}

describe('/api/study-rooms', () => {
  it('needs a login, and says so when the server is not set up', async () => {
    expect((await get(null, `view=state&room=${ROOM}`)).status).toBe(401);
    delete process.env.SUPABASE_URL;
    expect((await get(newUser(), `view=state&room=${ROOM}`)).status).toBe(503);
  });

  it('reads the room as the token\'s student, never as one named in the request, and passes the event cursor', async () => {
    const who = newUser();
    const r = await get(who, `view=state&room=${ROOM}&since=7&p_user=user_other`);
    expect(r.status).toBe(200);
    expect(dbCalls).toEqual([{ fn: 'qr_state', args: { p_user: who, p_room: ROOM, p_since: 7 } }]);
    expect(r.body.room.code).toBe('BOSH-7K9P');
  });

  it('keeps the new award from an older app, which has no picture or name for it', async () => {
    const standing = { pid: PID, name: 'Ada', you: true, rank: 1, score: 273, correct: 2, wrong: 1, unanswered: 0, accuracy: 67, avgMs: 6400, longestStreak: 2, awards: ['most_improved', 'speed_demon'] };
    dbAnswer = () => snapshot({ final: { sessionId: SESSION, winnerTeam: null, standings: [standing], rewards: [] } });
    const older = await get(newUser(), `view=state&room=${ROOM}`);
    expect(older.body.final.standings[0]).toMatchObject({ score: 273, awards: ['speed_demon'] });
    const now = await get(newUser(), `view=state&room=${ROOM}`, { 'x-quiz-awards': '2' });
    expect(now.body.final.standings[0].awards).toEqual(['most_improved', 'speed_demon']);
  });

  it('sends an answer to the database, which decides; a second answer comes back as already answered', async () => {
    const who = newUser();
    dbAnswer = (fn) => ({ ...snapshot(), already: true });
    const r = await post(who, { action: 'answer', room: ROOM, index: 2, choice: 1, user: 'user_other', correct: true, points: 999 });
    expect(r.body.already).toBe(true);
    expect(dbCalls).toEqual([{ fn: 'qr_answer', args: { p_user: who, p_room: ROOM, p_index: 2, p_choice: 1 } }]);
    expect((await post(who, { action: 'answer', room: ROOM, index: 2, choice: 9 })).status).toBe(400);
  });

  it('turns refusals into statuses the app understands', async () => {
    dbAnswer = () => ({ ok: false, error: 'wrong_password' });
    const r = await post(newUser(), { action: 'join', code: 'bosh 7k9p', password: 'x' });
    expect([r.status, r.body.error]).toEqual([401, 'wrong_password']);
    expect(dbCalls[0].args).toMatchObject({ p_code: 'BOSH-7K9P', p_password: 'x' });
    expect((await post(newUser(), { action: 'join', code: 'nonsense' })).status).toBe(400);
  });

  it('makes a room with questions picked on the server, never sent by the app', async () => {
    const who = newUser();
    const r = await post(who, { action: 'create', settings: settings(), country: 'CM' });
    expect(r.status).toBe(200);
    const call = dbCalls.find((c) => c.fn === 'qr_create')!;
    expect(call.args.p_user).toBe(who);
    expect(call.args.p_questions).toHaveLength(10);
    expect(call.args.p_country).toBe('CM');
    expect(call.args.p_settings).not.toHaveProperty('questions');
  });

  it('quick match: tries the next room when the last place was just taken, then makes a room', async () => {
    const who = newUser();
    let tries = 0;
    dbAnswer = (fn) => {
      if (fn === 'qr_quick_match') return { ok: true, room: tries++ < 2 ? ROOM : null };
      if (fn === 'qr_join') return { ok: false, error: 'full' };
      return snapshot();
    };
    const r = await post(who, { action: 'quick', prefs: { level: 'GCE_OL', subject: 'ol-math', topic: null, difficulty: 'mixed', language: 'en' } });
    expect(r.status).toBe(200);
    expect(dbCalls.map((c) => c.fn)).toEqual(['qr_quick_match', 'qr_join', 'qr_quick_match', 'qr_join', 'qr_quick_match', 'qr_create']);
    expect(dbCalls.at(-1)!.args.p_settings).toMatchObject({ quick: true, visibility: 'public' });
    expect(r.body.match).toEqual({ tier: null, created: true });
  });

  it('lets only the host play again, and only after a game', async () => {
    dbAnswer = () => snapshot({ you: { pid: PID, role: 'player', status: 'active', host: false } });
    expect((await post(newUser(), { action: 'rematch', room: ROOM, kind: 'new' })).status).toBe(403);
    dbAnswer = () => snapshot();
    expect((await post(newUser(), { action: 'rematch', room: ROOM, kind: 'new' })).status).toBe(409);
  });

  it('refuses rude or contact-sharing chat before it reaches the database', async () => {
    const r = await post(newUser(), { action: 'chat', room: ROOM, body: 'add me on whatsapp' });
    expect([r.status, r.body.error]).toEqual([422, 'chat_blocked']);
    expect(dbCalls).toEqual([]);
  });

  it('acknowledges only reward ids that look like ids', async () => {
    dbAnswer = () => ({ ok: true, claimed: 1 });
    const who = newUser();
    await post(who, { action: 'ack', ids: [SESSION, 'drop table'] });
    expect(dbCalls).toEqual([{ fn: 'qr_rewards_ack', args: { p_user: who, p_ids: [SESSION] } }]);
  });
});
