/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET } from '@/app/api/league+api';
import { boardName, mergeBoards, parseLeagueQuery, shapeBoard, weekWindow, type LeagueBoard } from '@/server/league';

const wat = (iso: string) => Date.parse(`${iso}+01:00`); // a moment in Cameroon time

describe('weekWindow (Monday 00:00 to Sunday 23:59 in Cameroon)', () => {
  it('names the Monday and the Sunday of the week', () => {
    const w = weekWindow(wat('2026-10-09T15:30:00'));
    expect(w).toMatchObject({ from: '2026-10-05', to: '2026-10-11', number: 41 });
    expect(w.endsAt).toBe('2026-10-11T23:00:00.000Z'); // Monday 00:00 WAT
  });
  it('starts a new week exactly at Monday 00:00 in Cameroon, not UTC', () => {
    expect(weekWindow(wat('2026-10-11T23:59:59')).from).toBe('2026-10-05');
    expect(weekWindow(wat('2026-10-12T00:00:00')).from).toBe('2026-10-12');
    // 23:30 UTC on Sunday is already Monday 00:30 in Cameroon.
    expect(weekWindow(Date.parse('2026-10-11T23:30:00Z')).from).toBe('2026-10-12');
    expect(weekWindow(Date.parse('2026-10-11T22:59:00Z')).from).toBe('2026-10-05');
  });
  it('counts the end of the week from the same moment', () => {
    const now = wat('2026-10-12T00:00:00');
    expect(Date.parse(weekWindow(now).endsAt) - now).toBe(7 * 86400_000);
  });
  it('numbers weeks the ISO way across the new year', () => {
    expect(weekWindow(wat('2026-01-01T12:00:00')).number).toBe(1);
    expect(weekWindow(wat('2027-01-01T12:00:00'))).toMatchObject({ number: 53, from: '2026-12-28', to: '2027-01-03' });
    expect(weekWindow(wat('2024-12-30T12:00:00')).number).toBe(1);
  });
});

describe('the board the app receives', () => {
  const week = weekWindow(wat('2026-10-09T12:00:00'));

  it('turns total XP into a level, cleans names and never passes the raw total on', () => {
    const board = shapeBoard(
      {
        total: 2,
        rows: [
          { rank: 1, name: 'Ben', xp: 400, totalXp: 1250, mine: false },
          { rank: 2, name: 'ada@mail.com', xp: 150, totalXp: 0, mine: true },
        ],
        you: { name: 'Ada', xp: 150, totalXp: 100, rank: 2, above: { rank: 1, name: 'Ben', xp: 400 } },
      },
      week,
    );
    expect(board.rows).toEqual([
      { rank: 1, name: 'Ben', avatar: null, level: 6, xp: 400, mine: false },
      { rank: 2, name: 'Student', avatar: null, level: 1, xp: 150, mine: true },
    ]);
    expect(board.you).toEqual({ name: 'Ada', avatar: null, level: 2, xp: 150, rank: 2, above: { rank: 1, name: 'Ben', avatar: null, xp: 400 } });
    expect(board.week).toBe(week);
    expect(JSON.stringify(board)).not.toContain('totalXp');
  });

  it('keeps "not ranked yet" and "not joined" apart', () => {
    expect(shapeBoard({ total: 0, rows: [], you: { name: 'Vee', xp: 0, totalXp: 0, rank: null, above: null } }, week).you).toMatchObject({ rank: null, xp: 0 });
    // Migration 0030: the avatar id a student chose passes through; anything that is not an id is dropped.
    const withAvatars = shapeBoard({ total: 1, rows: [{ rank: 1, name: 'Ben', avatar: 'avatar-coder', xp: 5, totalXp: 5, mine: false }, { rank: 2, name: 'Eve', avatar: '<img src=x>', xp: 4, totalXp: 4, mine: false }], you: null }, week);
    expect(withAvatars.rows.map((r) => r.avatar)).toEqual(['avatar-coder', null]);
    expect(shapeBoard({ total: 0, rows: [], you: null }, week).you).toBeNull();
  });

  it('survives an answer that is not what was expected', () => {
    for (const raw of [null, undefined, 'x', {}, { rows: 'no', total: 'many', you: 3 }]) {
      const board = shapeBoard(raw, week);
      expect(board.rows).toEqual([]);
      expect(board.total).toBe(0);
    }
  });

  it('shows a plain first name, and hides one that looks like contact details', () => {
    expect(boardName('Ada Lovelace')).toBe('Ada');
    expect(boardName('call677123456')).toBe('Student');
    expect(boardName('')).toBe('Student');
  });

  it('only accepts a real course', () => {
    expect(parseLeagueQuery(new URLSearchParams('path=HND'))).toEqual({ path: 'HND', last: false });
    expect(parseLeagueQuery(new URLSearchParams('path=HND&week=last'))).toEqual({ path: 'HND', last: true });
    expect(parseLeagueQuery(new URLSearchParams('path=HND&week=next'))).toHaveProperty('error');
    expect(parseLeagueQuery(new URLSearchParams('path=MBA'))).toHaveProperty('error');
    expect(parseLeagueQuery(new URLSearchParams('path=ALL'))).toEqual({ path: 'ALL', last: false });
    expect(parseLeagueQuery(new URLSearchParams(''))).toHaveProperty('error');
  });
});

/* ------------------------------------------------------------------ the route */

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
let dbAnswer: () => unknown;

beforeEach(() => {
  dbCalls = [];
  dbAnswer = () => ({ total: 1, rows: [{ rank: 1, name: 'Ben', xp: 400, totalXp: 1250, mine: false }], you: null });
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    dbCalls.push({ fn: url.split('/rpc/')[1], args: JSON.parse(String(init?.body ?? '{}')) });
    return Response.json(dbAnswer() as never);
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
const newUser = () => `user_league${String(++n).padStart(4, '0')}`;
async function get(who: string | null, query = 'path=GCE_AL') {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.2.2.2' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request(`http://localhost/api/league?${query}`, { headers }));
  return { status: r.status, body: (await r.json()) as any };
}

describe('the all-courses board', () => {
  const week = weekWindow(Date.UTC(2026, 11, 10, 12));
  const row = (name: string, xp: number, mine = false) => ({ rank: 1, name, avatar: null, level: 2, xp, mine });
  const board = (rows: ReturnType<typeof row>[], you: LeagueBoard['you'] = null): LeagueBoard => ({ week, total: rows.length, rows, you });

  it('ranks every course together, tags each row with its course, and shares ranks on ties', () => {
    const merged = mergeBoards(
      [
        { path: 'HND', board: board([row('Ada', 120), row('Ben', 40)]) },
        { path: 'BTS', board: board([row('Cleo', 120)]) },
        { path: 'GCE_AL', board: board([row('Dan', 300)]) },
        { path: 'GCE_OL', board: board([]) },
      ],
      week,
    );
    expect(merged.total).toBe(4);
    expect(merged.rows.map((r) => [r.rank, r.name, r.course])).toEqual([
      [1, 'Dan', 'GCE_AL'],
      [2, 'Ada', 'HND'],
      [2, 'Cleo', 'BTS'],
      [4, 'Ben', 'HND'],
    ]);
    expect(merged.you).toBeNull();
  });

  it('puts "you" in the overall order, with the nearest student ahead from any course', () => {
    const you = { name: 'Ben', avatar: null, level: 2, xp: 40, rank: 2, above: { rank: 1, name: 'Ada', avatar: null, xp: 120 } };
    const merged = mergeBoards(
      [
        { path: 'HND', board: board([row('Ada', 120), row('Ben', 40, true)], you) },
        { path: 'BTS', board: board([row('Cleo', 60)]) },
      ],
      week,
    );
    expect(merged.you).toMatchObject({ rank: 3, above: { rank: 2, name: 'Cleo', xp: 60 } });
  });

  it('keeps a joined student with no XP yet unranked', () => {
    const you = { name: 'Ben', avatar: null, level: 1, xp: 0, rank: null, above: null };
    const merged = mergeBoards([{ path: 'HND', board: board([row('Ada', 120)], you) }], week);
    expect(merged.you).toMatchObject({ rank: null, above: { name: 'Ada' } });
  });
});

describe('GET /api/league', () => {
  it('answers 503 when the server is not set up, and 401 without a valid login', async () => {
    expect((await get(null)).status).toBe(401);
    delete process.env.SUPABASE_URL;
    expect((await get(newUser())).status).toBe(503);
  });

  it('asks the database about the token\'s student, for the current week, and returns the shaped board', async () => {
    const who = newUser();
    const r = await get(who, 'path=HND&p_user=user_someone_else');
    expect(r.status).toBe(200);
    expect(r.body.rows).toEqual([{ rank: 1, name: 'Ben', avatar: null, level: 6, xp: 400, mine: false }]);
    expect(r.body.you).toBeNull();
    expect(r.body.week.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const [call] = dbCalls;
    expect(call.fn).toBe('league_board');
    expect(call.args).toMatchObject({ p_user: who, p_path: 'HND', p_limit: 50, p_from: r.body.week.from, p_to: r.body.week.to });
  });

  it('refuses an unknown course before touching the database', async () => {
    const r = await get(newUser(), 'path=MBA');
    expect(r.status).toBe(400);
    expect(dbCalls).toHaveLength(0);
  });

  it('says 503, without details, when the database cannot be reached', async () => {
    mockFetch.mockImplementation(async () => {
      throw new Error('connect ECONNREFUSED 10.0.0.5:5432');
    });
    const r = await get(newUser());
    expect(r.status).toBe(503);
    expect(JSON.stringify(r.body)).not.toContain('10.0.0.5');
  });
});
