/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/notifications+api';
import { parseChange, parseInboxQuery } from '@/server/notifications';

/* ------------------------------------------------------------------ signing tokens like Clerk does */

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

/* ------------------------------------------------------------------ a scripted database: the SQL itself is tested in supabase/tests */

const ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const ID2 = '4a3c9d2f-6e5b-4f70-8b8c-2d3e4f5a6b7c';
let dbCalls: { fn: string; args: Record<string, any> }[];
let dbAnswers: Record<string, (args: Record<string, any>) => unknown>;

const ITEM = { id: ID, kind: 'reply', actor: 'Ben', subject: 'Why is it -g?', body: 'Because it points down.', postId: ID2, replyId: ID, read: false, createdAt: '2026-10-09T10:00:00Z' };

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  dbCalls = [];
  dbAnswers = {
    notif_list: () => ({ items: [ITEM], next: null, unread: 1 }),
    notif_unread: () => 3,
    notif_mark_read: () => 2,
    notif_delete: () => ({ ok: true, unread: 1 }),
    notif_clear: () => 4,
    notif_milestone: () => true,
    notif_league_week: () => true,
  };
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn, args });
    const answer = dbAnswers[fn];
    return answer ? Response.json(answer(args) as never) : new Response('no such function', { status: 404 });
  });
  global.fetch = mockFetch as never;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

let nextUser = 0;
/** A student nobody has used yet, so the rate limits of other tests do not count against this one. */
const newUser = () => `user_notif${String(++nextUser).padStart(4, '0')}`;

async function get(who: string | null, query: string) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.1.1.1' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const response = await GET(new Request(`http://localhost/api/notifications?${query}`, { headers }));
  return { status: response.status, body: (await response.json()) as any };
}
async function post(who: string | null, body: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '10.1.1.1' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const response = await POST(new Request('http://localhost/api/notifications', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as any };
}
const calls = (fn: string) => dbCalls.filter((c) => c.fn === fn);



describe('what the app may send', () => {
  it('accepts a date for the next page and refuses anything else', () => {
    expect(parseInboxQuery(new URLSearchParams(''))).toEqual({ before: null });
    expect(parseInboxQuery(new URLSearchParams('before=2026-10-09T10:00:00.000Z'))).toEqual({ before: '2026-10-09T10:00:00.000Z' });
    expect(parseInboxQuery(new URLSearchParams('before=yesterday'))).toHaveProperty('error');
    expect(parseInboxQuery(new URLSearchParams(`before=${'9'.repeat(60)}`))).toHaveProperty('error');
  });

  it('parses the changes, and refuses bad ids, too many ids and unknown actions', () => {
    expect(parseChange({ action: 'read' })).toEqual({ action: 'read', ids: null });
    expect(parseChange({ action: 'read', all: true, ids: [ID] })).toEqual({ action: 'read', ids: null });
    expect(parseChange({ action: 'read', ids: [ID, ID, ID2] })).toEqual({ action: 'read', ids: [ID, ID2] });
    expect(parseChange({ action: 'read', ids: ['nope'] })).toHaveProperty('error');
    expect(parseChange({ action: 'read', ids: 'x' })).toHaveProperty('error');
    expect(parseChange({ action: 'read', ids: Array.from({ length: 101 }, () => ID) })).toHaveProperty('error');
    expect(parseChange({ action: 'delete', id: ID })).toEqual({ action: 'delete', id: ID });
    expect(parseChange({ action: 'delete', id: 5 })).toHaveProperty('error');
    expect(parseChange({ action: 'clear' })).toEqual({ action: 'clear' });
    expect(parseChange({ action: 'send', to: 'x' })).toHaveProperty('error');
    expect(parseChange({ action: 'badge', id: 'streak7' })).toEqual({ action: 'badge', id: 'streak7' });
    expect(parseChange({ action: 'badge', id: 'free-money' })).toHaveProperty('error');
    expect(parseChange({ action: 'goal', week: '2026-11-09', minutes: 200, goal: 180 })).toEqual({ action: 'goal', week: '2026-11-09', minutes: 200, goal: 180 });
    expect(parseChange({ action: 'goal', week: '2026-11-09', minutes: 100, goal: 180 })).toHaveProperty('error');
    expect(parseChange({ action: 'goal', week: 'monday', minutes: 200, goal: 180 })).toHaveProperty('error');
    expect(parseChange({ action: 'league', path: 'GCE_AL' })).toEqual({ action: 'league', path: 'GCE_AL' });
    expect(parseChange({ action: 'league', path: 'nope', rank: 1 })).toHaveProperty('error');
    expect(parseChange(null)).toHaveProperty('error');
  });
});

describe('GET /api/notifications', () => {
  it('needs a signed-in student', async () => {
    expect((await get(null, '')).status).toBe(401);
    expect(dbCalls).toEqual([]);
  });

  it('is not available until the server is set up', async () => {
    const key = process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    expect((await get(newUser(), '')).status).toBe(503);
    process.env.SUPABASE_SECRET_KEY = key;
  });

  it('returns the inbox of the student the token proves, never of anyone the request names', async () => {
    const me = newUser();
    const { status, body } = await get(me, 'user=someone_else');
    expect(status).toBe(200);
    expect(body).toEqual({ items: [ITEM], next: null, unread: 1 });
    expect(calls('notif_list')[0].args).toMatchObject({ p_user: me, p_before: null, p_limit: 20 });
  });

  it('passes the page cursor on', async () => {
    await get(newUser(), 'before=2026-10-09T10%3A00%3A00.000Z');
    expect(calls('notif_list')[0].args.p_before).toBe('2026-10-09T10:00:00.000Z');
  });

  it('answers just the number for the bell', async () => {
    const me = newUser();
    expect((await get(me, 'count=1')).body).toEqual({ unread: 3 });
    expect(calls('notif_unread')[0].args).toEqual({ p_user: me });
    expect(calls('notif_list')).toEqual([]);
  });

  it('drops rows that make no sense instead of showing them', async () => {
    dbAnswers.notif_list = () => ({ items: [ITEM, { ...ITEM, id: 'bad' }, { ...ITEM, id: ID2, kind: 'hack' }, { ...ITEM, id: ID2, kind: 'like', actor: '', postId: 'x', createdAt: undefined }], next: 'n', unread: -5 });
    const { body } = await get(newUser(), '');
    expect(body.items).toEqual([ITEM]);
    expect(body.unread).toBe(0);
  });

  it('refuses a bad page cursor', async () => {
    expect((await get(newUser(), 'before=soon')).status).toBe(400);
  });

  it('says the database is unavailable when it cannot be reached', async () => {
    mockFetch.mockRejectedValueOnce(new Error('down'));
    expect((await get(newUser(), '')).status).toBe(503);
  });
});

describe('POST /api/notifications', () => {
  it('needs a signed-in student', async () => {
    expect((await post(null, { action: 'clear' })).status).toBe(401);
    expect(dbCalls).toEqual([]);
  });

  it('marks some read for the caller only', async () => {
    const me = newUser();
    const r = await post(me, { action: 'read', ids: [ID] });
    expect(r).toMatchObject({ status: 200, body: { unread: 2 } });
    expect(calls('notif_mark_read')[0].args).toEqual({ p_user: me, p_ids: [ID] });
  });

  it('marks all read when no ids are given', async () => {
    const me = newUser();
    await post(me, { action: 'read' });
    expect(calls('notif_mark_read')[0].args).toEqual({ p_user: me, p_ids: null });
  });

  it('deletes one, and says 404 when it is not theirs', async () => {
    const me = newUser();
    expect(await post(me, { action: 'delete', id: ID })).toMatchObject({ status: 200, body: { unread: 1 } });
    expect(calls('notif_delete')[0].args).toEqual({ p_user: me, p_id: ID });
    dbAnswers.notif_delete = () => ({ ok: false, error: 'not_found' });
    expect((await post(me, { action: 'delete', id: ID })).status).toBe(404);
  });

  it('clears the inbox', async () => {
    const me = newUser();
    expect(await post(me, { action: 'clear' })).toMatchObject({ status: 200, body: { unread: 0 } });
    expect(calls('notif_clear')[0].args).toEqual({ p_user: me });
  });

  it('puts a badge or a weekly goal in the caller\'s own inbox only', async () => {
    const me = newUser();
    expect((await post(me, { action: 'badge', id: 'lesson1', user: 'user_someone_else' })).status).toBe(200);
    expect(calls('notif_milestone')[0].args).toEqual({ p_user: me, p_kind: 'badge', p_subject: 'lesson1', p_body: '' });
    await post(me, { action: 'goal', week: '2026-11-09', minutes: 200, goal: 180 });
    expect(calls('notif_milestone')[1].args).toEqual({ p_user: me, p_kind: 'goal', p_subject: '2026-11-09', p_body: '200/180' });
  });

  it('asks the database for last week\'s league result, never taking a rank from the phone', async () => {
    const me = newUser();
    expect((await post(me, { action: 'league', path: 'GCE_AL', rank: 1 })).status).toBe(200);
    const args = calls('notif_league_week')[0].args;
    expect(args).toMatchObject({ p_user: me, p_path: 'GCE_AL' });
    expect(Object.keys(args).sort()).toEqual(['p_from', 'p_path', 'p_to', 'p_user', 'p_week']);
  });

  it('refuses unknown actions, so there is no way to send a notification to anyone', async () => {
    const me = newUser();
    for (const body of [{ action: 'send', to: 'user_x', kind: 'announcement' }, { action: 'push' }, {}, 'not json{']) {
      expect((await post(me, body)).status).toBe(400);
    }
    expect(dbCalls).toEqual([]);
  });
});
