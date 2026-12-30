/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/room+api';
import { parseCheer, parseCode, parseNewRoom, parseRoomId, refusalOf, shapeState, subjectAllowed } from '@/server/room';

const ROOM = '3f8c9b0e-1b6a-4c52-9d0e-6a2f6f1c7a11';
const roomJson = (over: Record<string, unknown> = {}) => ({
  id: ROOM,
  code: 'K7M3QP',
  subject: 'general',
  focusSec: 1500,
  breakSec: 300,
  rounds: 4,
  startedAt: null,
  owner: true,
  members: [{ name: 'Ada', totalXp: 1250, here: true, you: true, owner: true, cheer: null, cheerAt: null }],
  ...over,
});
const answer = (over: Record<string, unknown> = {}) => ({ ok: true, now: '2026-10-12T09:00:00Z', room: roomJson(over) });

describe('what a student may ask for', () => {
  it('takes a room of a known subject and a length from the short lists', () => {
    expect(parseNewRoom({ subject: 'general', focusMin: 25, breakMin: 5, rounds: 4 })).toEqual({ subject: 'general', focusMin: 25, breakMin: 5, rounds: 4 });
    expect(parseNewRoom({ subject: 'general', focusMin: 37, breakMin: 5, rounds: 4 })).toHaveProperty('error');
    expect(parseNewRoom({ subject: 'general', focusMin: 25, breakMin: 7, rounds: 4 })).toHaveProperty('error');
    expect(parseNewRoom({ subject: 'general', focusMin: 25, breakMin: 5, rounds: 9 })).toHaveProperty('error');
    expect(parseNewRoom({ subject: 'general', focusMin: 25, breakMin: 5, rounds: 1.5 })).toHaveProperty('error');
    expect(parseNewRoom({ subject: 'meet me at the gate', focusMin: 25, breakMin: 5, rounds: 4 })).toHaveProperty('error');
    expect(parseNewRoom(null)).toHaveProperty('error');
  });

  it('only allows "general" or a subject of the app', () => {
    expect(subjectAllowed('general')).toBe(true);
    expect(subjectAllowed('ol-math')).toBe(true);
    expect(subjectAllowed('hello world')).toBe(false);
    expect(subjectAllowed(7)).toBe(false);
  });

  it('reads a code as typed, any case, with spaces or dashes in it, and nothing else', () => {
    expect(parseCode('k7m-3qp')).toBe('K7M3QP');
    expect(parseCode(' k7m 3qp ')).toBe('K7M3QP');
    expect(parseCode('K7M3Q')).toBeNull();
    expect(parseCode('K7M3QP!')).toBeNull();
    expect(parseCode(123456)).toBeNull();
  });

  it('only knows the preset cheers and real room ids', () => {
    expect(parseCheer('fire')).toBe('fire');
    expect(parseCheer('you are bad')).toBeNull();
    expect(parseRoomId(ROOM)).toBe(ROOM);
    expect(parseRoomId("1'; drop table study_rooms;--")).toBeNull();
  });
});

describe('what Postgres really returns', () => {
  // Captured from supabase/migrations/0007_study_rooms.sql run on a real Postgres (timestamps keep Postgres's own format).
  const REAL = {
    ok: true,
    now: '2026-10-11T15:24:27.97+01:00',
    room: {
      id: '2c996bac-7c93-4680-9680-aa630adf89d8',
      code: '8YCPCE',
      owner: true,
      rounds: 4,
      members: [
        { you: true, here: true, name: 'Ada', cheer: null, owner: true, cheerAt: null, totalXp: 1250 },
        { you: false, here: true, name: 'Student', cheer: 'fire', owner: false, cheerAt: '2026-10-11T15:24:27.961123+01:00', totalXp: 0 },
      ],
      subject: 'ol-math',
      breakSec: 300,
      focusSec: 1500,
      startedAt: '2026-10-11T15:24:27.953+01:00',
    },
  };

  it('is read into a room the phone can use, with strict ISO times it can parse anywhere', () => {
    const s = shapeState(REAL)!;
    expect(s).not.toBeNull();
    expect(s.now).toBe('2026-10-11T14:24:27.970Z');
    expect(s.room).toMatchObject({ code: '8YCPCE', subject: 'ol-math', focusSec: 1500, breakSec: 300, rounds: 4, owner: true, startedAt: '2026-10-11T14:24:27.953Z' });
    expect(s.room.members[0]).toMatchObject({ name: 'Ada', level: 6, here: true, you: true, owner: true, cheer: null });
    expect(s.room.members[1]).toMatchObject({ name: 'Student', cheer: 'fire', cheerAt: '2026-10-11T14:24:27.961Z' });
    // Every time is the exact form every JavaScript engine reads.
    for (const t of [s.now, s.room.startedAt, s.room.members[1].cheerAt]) expect(t).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

describe('the room the app receives', () => {
  it('turns XP into a level, cleans names, and passes on the server clock', () => {
    const s = shapeState(answer({ members: [{ name: 'ada@mail.com', totalXp: 1250, here: true, you: true, owner: true }, { name: 'Ben', totalXp: 0, here: false, you: false, owner: false, cheer: 'fire', cheerAt: '2026-10-12T08:59:55Z' }] }))!;
    expect(s.now).toBe('2026-10-12T09:00:00.000Z');
    expect(s.room.members.map((m) => [m.name, m.level, m.here, m.cheer])).toEqual([
      ['Student', 6, true, null],
      ['Ben', 1, false, 'fire'],
    ]);
    expect(JSON.stringify(s)).not.toContain('totalXp');
  });

  it('keeps only known cheers, a valid code, and lengths inside what a room can have', () => {
    const s = shapeState(answer({ code: 'bad', focusSec: 99999, breakSec: 1, rounds: 50, members: [{ name: 'Ada', totalXp: 0, here: true, you: true, owner: true, cheer: 'free text!' }] }))!;
    expect(s.room.code).toBe('------');
    expect([s.room.focusSec, s.room.breakSec, s.room.rounds]).toEqual([7200, 60, 6]);
    expect(s.room.members[0].cheer).toBeNull();
  });

  it('is nothing when the answer is not a room', () => {
    expect(shapeState(null)).toBeNull();
    expect(shapeState({ ok: false, error: 'not_found' })).toBeNull();
    expect(shapeState({ ok: true, now: 'yesterday', room: roomJson() })).toBeNull();
    expect(shapeState({ ok: true, now: '2026-10-12T09:00:00Z', room: { ...roomJson(), id: 'x' } })).toBeNull();
  });

  it('knows a refusal from an answer', () => {
    expect(refusalOf({ ok: false, error: 'full' })).toBe('full');
    expect(refusalOf({ ok: false, error: 'something odd' })).toBe('bad_request');
    expect(refusalOf(answer())).toBeNull();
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
let dbAnswer: (fn: string) => unknown;

beforeEach(() => {
  dbCalls = [];
  dbAnswer = (fn) => (fn === 'room_mine' ? { id: ROOM } : fn === 'room_leave' ? { ok: true } : answer());
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    dbCalls.push({ fn, args: JSON.parse(String(init?.body ?? '{}')) });
    return Response.json(dbAnswer(fn) as never);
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
const newUser = () => `user_room${String(++n).padStart(4, '0')}`;
async function get(who: string | null, query: string) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.3.3.3' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request(`http://localhost/api/room?${query}`, { headers }));
  return { status: r.status, body: (await r.json()) as any };
}
async function post(who: string | null, body: unknown) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.3.3.3', 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await POST(new Request('http://localhost/api/room', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
}

describe('GET /api/room', () => {
  it('answers 401 without a login and 503 when the server is not set up', async () => {
    expect((await get(null, `room=${ROOM}`)).status).toBe(401);
    delete process.env.SUPABASE_URL;
    expect((await get(newUser(), `room=${ROOM}`)).status).toBe(503);
  });

  it('reads the room as the token\'s student, never as one named in the request', async () => {
    const who = newUser();
    const r = await get(who, `room=${ROOM}&p_user=user_someone_else`);
    expect(r.status).toBe(200);
    expect(r.body.room.code).toBe('K7M3QP');
    expect(r.body.now).toBe('2026-10-12T09:00:00.000Z');
    expect(dbCalls).toEqual([{ fn: 'room_state', args: { p_user: who, p_room: ROOM } }]);
  });

  it('refuses a room id that is not an id before touching the database', async () => {
    const r = await get(newUser(), 'room=%27%3B%20drop%20table');
    expect(r.status).toBe(400);
    expect(dbCalls).toHaveLength(0);
  });

  it('says which room the student is in', async () => {
    const r = await get(newUser(), 'mine=1');
    expect(r.body).toEqual({ room: ROOM });
    dbAnswer = () => null;
    expect((await get(newUser(), 'mine=1')).body).toEqual({ room: null });
  });

  it('tells a student who is not in the room', async () => {
    dbAnswer = () => ({ ok: false, error: 'not_member' });
    const r = await get(newUser(), `room=${ROOM}`);
    expect(r.status).toBe(404);
    expect(r.body.error).toBe('not_member');
  });
});

describe('POST /api/room', () => {
  it('creates a room in seconds, for the token\'s student', async () => {
    const who = newUser();
    const r = await post(who, { action: 'create', subject: 'general', focusMin: 25, breakMin: 5, rounds: 4, p_user: 'someone_else' });
    expect(r.status).toBe(200);
    expect(dbCalls[0]).toEqual({ fn: 'room_create', args: { p_user: who, p_subject: 'general', p_focus: 1500, p_break: 300, p_rounds: 4 } });
  });

  it('joins with a typed code, and says so plainly when it is wrong or the room is full', async () => {
    const who = newUser();
    expect((await post(who, { action: 'join', code: 'k7m-3qp' })).status).toBe(200);
    expect(dbCalls[0].args).toEqual({ p_user: who, p_code: 'K7M3QP' });
    dbAnswer = () => ({ ok: false, error: 'not_found' });
    expect((await post(who, { action: 'join', code: 'ZZZZZZ' })).body.message).toMatch(/not there any more/);
    dbAnswer = () => ({ ok: false, error: 'full' });
    expect((await post(who, { action: 'join', code: 'ZZZZZZ' })).status).toBe(409);
    expect((await post(who, { action: 'join', code: 'hi' })).status).toBe(400);
  });

  it('starts, stops, cheers and leaves, and refuses a cheer that is not one of the presets', async () => {
    const who = newUser();
    expect((await post(who, { action: 'start', room: ROOM })).status).toBe(200);
    expect((await post(who, { action: 'stop', room: ROOM })).status).toBe(200);
    expect((await post(who, { action: 'cheer', room: ROOM, kind: 'fire' })).status).toBe(200);
    expect((await post(who, { action: 'leave', room: ROOM })).body).toEqual({ ok: true });
    expect(dbCalls.map((c) => c.fn)).toEqual(['room_start', 'room_stop', 'room_cheer', 'room_leave']);
    dbCalls.length = 0;
    expect((await post(who, { action: 'cheer', room: ROOM, kind: 'click here for free robux' })).status).toBe(400);
    expect(dbCalls).toHaveLength(0);
    // One desk: only a seat id, never anything typed.
    dbCalls.length = 0;
    expect((await post(who, { action: 'cheer', room: ROOM, kind: 'fire', seat: ROOM })).status).toBe(200);
    expect((await post(who, { action: 'cheer', room: ROOM, kind: 'fire', seat: 'Ben' })).status).toBe(400);
    expect(dbCalls.map((c) => c.args.p_seat)).toEqual([ROOM]);
  });

  it('says only the owner can start the timer', async () => {
    dbAnswer = () => ({ ok: false, error: 'forbidden' });
    const r = await post(newUser(), { action: 'start', room: ROOM });
    expect(r.status).toBe(403);
    expect(r.body.message).toMatch(/Only the student who started/);
  });

  it('refuses bad input before touching the database, and says 503 without details when the database is down', async () => {
    const who = newUser();
    expect((await post(who, { action: 'create', subject: 'general', focusMin: 1, breakMin: 5, rounds: 4 })).status).toBe(400);
    expect((await post(who, { action: 'dance' })).status).toBe(400);
    expect((await post(who, { action: 'start', room: 'nope' })).status).toBe(400);
    expect(dbCalls).toHaveLength(0);
    mockFetch.mockImplementation(async () => {
      throw new Error('connect ECONNREFUSED 10.0.0.5:5432');
    });
    const down = await post(who, { action: 'join', code: 'K7M3QP' });
    expect(down.status).toBe(503);
    expect(JSON.stringify(down.body)).not.toContain('10.0.0.5');
  });
});
