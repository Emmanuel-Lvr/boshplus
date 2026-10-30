/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { DELETE, GET, POST } from '@/app/api/sync+api';
import { MAX_DOC_CHARS, parsePut } from '@/server/sync';
import { dbConfigFromEnv, DbError, rpc } from '@/server/supabase';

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

async function tokenFor(userId: string, extra: Record<string, unknown> = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'k1' }));
  const body = b64url(JSON.stringify({ sub: userId, iss: ISSUER, exp: now + 60, nbf: now - 5, ...extra }));
  const sig = await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, privateKey, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

/* ------------------------------------------------------------------ a stand-in for the database (same rules as the SQL) */

type Row = { version: number; data: Record<string, unknown> };
let rows: Map<string, Row>;
const dbCalls: { fn: string; args: Record<string, unknown> }[] = [];

function fakeDatabase(url: string, init: RequestInit): Response {
  const fn = url.split('/rpc/')[1];
  const args = JSON.parse(String(init.body)) as Record<string, any>;
  dbCalls.push({ fn, args });
  const id = (u: string, k: string) => `${u}|${k}`;
  if (fn === 'sync_get_all') {
    const out: Record<string, unknown> = {};
    for (const [key, row] of rows) if (key.startsWith(`${args.p_user}|`)) out[key.split('|')[1]] = { ...row, updated_at: '2026-10-07T00:00:00Z' };
    return Response.json(out);
  }
  if (fn === 'sync_put') {
    const cur = rows.get(id(args.p_user, args.p_key));
    if (!cur && args.p_base === 0) {
      rows.set(id(args.p_user, args.p_key), { version: 1, data: args.p_data });
      return Response.json({ ok: true, version: 1 });
    }
    if (cur && cur.version === args.p_base) {
      rows.set(id(args.p_user, args.p_key), { version: cur.version + 1, data: args.p_data });
      return Response.json({ ok: true, version: cur.version + 1 });
    }
    return Response.json({ ok: false, version: cur?.version ?? 0, data: cur?.data ?? null });
  }
  if (fn === 'sync_delete_doc') return Response.json(rows.delete(id(args.p_user, args.p_key)) ? 1 : 0);
  if (fn === 'sync_delete_user') {
    let n = 0;
    for (const key of [...rows.keys()]) {
      if (!key.startsWith(`${args.p_user}|`)) continue;
      rows.delete(key);
      n++;
    }
    return Response.json(n);
  }
  return new Response('no such function', { status: 404 });
}

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  rows = new Map();
  dbCalls.length = 0;
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY', 'CLERK_SECRET_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete process.env.CLERK_SECRET_KEY;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => (url.includes('/rest/v1/rpc/') ? fakeDatabase(url, init ?? {}) : new Response('unexpected call', { status: 500 })));
  global.fetch = mockFetch as never;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const call = async (method: 'GET' | 'POST' | 'DELETE', who: string | null, body?: unknown) => {
  const headers: Record<string, string> = { 'x-forwarded-for': `10.0.0.${Math.floor(Math.random() * 200)}` };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const request = new Request('http://localhost/api/sync', { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const handler = { GET, POST, DELETE }[method];
  const response = await handler(request);
  return { status: response.status, body: (await response.json()) as any };
};

/* ------------------------------------------------------------------ tests */

describe('parsePut', () => {
  it('accepts a clean request', () => {
    expect(parsePut({ key: 'progress', baseVersion: 0, data: { totalXp: 1 } })).toEqual({ key: 'progress', baseVersion: 0, data: { totalXp: 1 } });
  });

  it('accepts the review schedule as a document', () => {
    expect(parsePut({ key: 'revision', baseVersion: 0, data: { cards: {} } })).toEqual({ key: 'revision', baseVersion: 0, data: { cards: {} } });
    expect(parsePut({ key: 'studylog', baseVersion: 0, data: { days: {} } })).toEqual({ key: 'studylog', baseVersion: 0, data: { days: {} } });
  });

  it('refuses anything else: unknown areas, odd versions, non-objects, and huge documents', () => {
    const bad: unknown[] = [
      null, 'x', {}, { key: 'passwords', baseVersion: 0, data: {} }, { key: 'progress', baseVersion: -1, data: {} }, { key: 'progress', baseVersion: 1.5, data: {} },
      { key: 'progress', baseVersion: '1', data: {} }, { key: 'progress', baseVersion: 0, data: [] }, { key: 'progress', baseVersion: 0, data: null }, { key: 'progress', baseVersion: 0, data: 'text' },
      { key: 'progress', baseVersion: 0, data: { big: 'x'.repeat(MAX_DOC_CHARS) } },
    ];
    for (const b of bad) expect(parsePut(b)).toHaveProperty('error');
  });
});

describe('the database client', () => {
  it('sends the new-style secret key in the apikey header only, over HTTPS', async () => {
    const config = dbConfigFromEnv({ SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_SECRET_KEY: 'sb_secret_abc' });
    expect(config).toEqual({ url: 'https://x.supabase.co', key: 'sb_secret_abc' });
    mockFetch.mockResolvedValue(Response.json(1));
    await rpc('sync_delete_user', { p_user: 'user_aaaa' }, config);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/sync_delete_user');
    expect(init?.headers).toMatchObject({ apikey: 'sb_secret_abc' });
    expect((init?.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('also sends a legacy JWT-style key as a bearer token', async () => {
    mockFetch.mockResolvedValue(Response.json(1));
    await rpc('f', {}, { url: 'https://x.supabase.co', key: 'eyJhbGciOi.payload.sig' });
    expect((mockFetch.mock.calls[0][1]?.headers as Record<string, string>).authorization).toBe('Bearer eyJhbGciOi.payload.sig');
  });

  it('refuses to send a secret over plain http to another machine, and needs both settings', () => {
    expect(dbConfigFromEnv({ SUPABASE_URL: 'http://db.example.com', SUPABASE_SECRET_KEY: 'k' })).toBeNull();
    expect(dbConfigFromEnv({ SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_SECRET_KEY: 'k' })).not.toBeNull();
    expect(dbConfigFromEnv({ SUPABASE_URL: 'https://x.supabase.co' })).toBeNull();
    expect(dbConfigFromEnv({})).toBeNull();
  });

  it('turns failures into errors a route can answer with, without leaking the database message', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockFetch.mockResolvedValue(new Response('relation "user_data" does not exist', { status: 404 }));
    const error = await rpc('f', {}, { url: 'https://x.supabase.co', key: 'k' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DbError);
    expect((error as DbError).message).not.toContain('user_data');
    mockFetch.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(rpc('f', {}, { url: 'https://x.supabase.co', key: 'k' })).rejects.toMatchObject({ code: 'unavailable', status: 503 });
    await expect(rpc('f', {}, null)).rejects.toMatchObject({ code: 'not_configured', status: 503 });
  });
});

describe('/api/sync', () => {
  it('says accounts are not set up when the server has no configuration', async () => {
    delete process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
    expect((await call('GET', 'user_aaaa')).status).toBe(503);
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = ENV.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    expect((await call('GET', 'user_aaaa')).status).toBe(503);
  });

  it('refuses callers without a valid token, and never touches the database for them', async () => {
    for (const method of ['GET', 'POST', 'DELETE'] as const) expect((await call(method, null, method === 'POST' ? { key: 'progress', baseVersion: 0, data: {} } : undefined)).status).toBe(401);
    const forged = new Request('http://localhost/api/sync', { headers: { authorization: 'Bearer aaa.bbb.ccc' } });
    expect((await GET(forged)).status).toBe(401);
    expect(dbCalls).toHaveLength(0);
  });

  it('saves a document, reads it back, and counts versions up', async () => {
    expect(await call('POST', 'user_aaaa', { key: 'progress', baseVersion: 0, data: { totalXp: 100 } })).toEqual({ status: 200, body: { version: 1 } });
    expect(await call('POST', 'user_aaaa', { key: 'progress', baseVersion: 1, data: { totalXp: 150 } })).toEqual({ status: 200, body: { version: 2 } });
    const { status, body } = await call('GET', 'user_aaaa');
    expect(status).toBe(200);
    expect(body.docs.progress).toMatchObject({ version: 2, data: { totalXp: 150 } });
  });

  it('answers 409 with the stored document when a save is out of date, and changes nothing', async () => {
    await call('POST', 'user_aaaa', { key: 'mistakes', baseVersion: 0, data: { items: { a: 1 } } });
    await call('POST', 'user_aaaa', { key: 'mistakes', baseVersion: 1, data: { items: { a: 1, b: 2 } } });
    const stale = await call('POST', 'user_aaaa', { key: 'mistakes', baseVersion: 1, data: { items: { z: 9 } } });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ error: 'conflict', version: 2, data: { items: { a: 1, b: 2 } } });
    expect((await call('GET', 'user_aaaa')).body.docs.mistakes.data).toEqual({ items: { a: 1, b: 2 } });
  });

  it('keeps students apart: the student is whoever the token proves, not whoever the request names', async () => {
    await call('POST', 'user_aaaa', { key: 'progress', baseVersion: 0, data: { totalXp: 1 } });
    // A request that tries to name another student in its body is simply ignored: the token decides.
    await call('POST', 'user_bbbb', { key: 'progress', baseVersion: 0, data: { totalXp: 2 }, userId: 'user_aaaa', p_user: 'user_aaaa' });
    expect((await call('GET', 'user_aaaa')).body.docs.progress.data).toEqual({ totalXp: 1 });
    expect((await call('GET', 'user_bbbb')).body.docs.progress.data).toEqual({ totalXp: 2 });
    expect(dbCalls.every((c) => c.args.p_user === 'user_aaaa' || c.args.p_user === 'user_bbbb')).toBe(true);
    expect(dbCalls.filter((c) => c.fn === 'sync_put').map((c) => c.args.p_user)).toEqual(['user_aaaa', 'user_bbbb']);
  });

  it('refuses bad requests before they reach the database', async () => {
    const before = dbCalls.length;
    for (const bad of [{ key: 'passwords', baseVersion: 0, data: {} }, { key: 'progress', baseVersion: -3, data: {} }, { key: 'progress', baseVersion: 0, data: [1] }]) {
      expect((await call('POST', 'user_aaaa', bad)).status).toBe(400);
    }
    const garbage = new Request('http://localhost/api/sync', { method: 'POST', headers: { authorization: `Bearer ${await tokenFor('user_aaaa')}` }, body: 'not json' });
    expect((await POST(garbage)).status).toBe(400);
    expect(dbCalls.length).toBe(before);
  });

  it('forgets a student completely on DELETE; the login is removed too only when the Clerk secret is set', async () => {
    await call('POST', 'user_aaaa', { key: 'progress', baseVersion: 0, data: { totalXp: 1 } });
    await call('POST', 'user_aaaa', { key: 'profile', baseVersion: 0, data: { name: 'A' } });
    await call('POST', 'user_bbbb', { key: 'progress', baseVersion: 0, data: { totalXp: 2 } });

    expect(await call('DELETE', 'user_aaaa')).toEqual({ status: 200, body: { documents: 2, accountDeleted: false } });
    expect((await call('GET', 'user_aaaa')).body.docs).toEqual({});
    expect((await call('GET', 'user_bbbb')).body.docs.progress.data).toEqual({ totalXp: 2 });

    process.env.CLERK_SECRET_KEY = 'sk_test_secret';
    mockFetch.mockImplementation(async (url, init) => (url.startsWith('https://api.clerk.com/v1/users/') ? new Response('{}', { status: 200 }) : fakeDatabase(url, init ?? {})));
    const result = await call('DELETE', 'user_bbbb');
    expect(result.body).toEqual({ documents: 1, accountDeleted: true });
    const clerkCall = mockFetch.mock.calls.find(([url]) => url.includes('api.clerk.com'))!;
    expect(clerkCall[0]).toBe('https://api.clerk.com/v1/users/user_bbbb');
    expect(clerkCall[1]).toMatchObject({ method: 'DELETE', headers: { authorization: 'Bearer sk_test_secret' } });
  });

  it('forgets just one document on DELETE ?key=, leaving the rest', async () => {
    await call('POST', 'user_aaaa', { key: 'chats', baseVersion: 0, data: { chats: {} } });
    await call('POST', 'user_aaaa', { key: 'progress', baseVersion: 0, data: { totalXp: 1 } });
    const send = async (query: string) => {
      const request = new Request(`http://localhost/api/sync${query}`, { method: 'DELETE', headers: { authorization: `Bearer ${await tokenFor('user_aaaa')}` } });
      const response = await DELETE(request);
      return { status: response.status, body: (await response.json()) as any };
    };
    expect(await send('?key=chats')).toEqual({ status: 200, body: { documents: 1 } });
    expect(Object.keys((await call('GET', 'user_aaaa')).body.docs)).toEqual(['progress']);
    expect((await send('?key=passwords')).status).toBe(400);
    expect(Object.keys((await call('GET', 'user_aaaa')).body.docs)).toEqual(['progress']);
  });

  it('answers 501 (not a failure) when the database has not had the review-schedule migration, but still 400 for the older kinds', async () => {
    const base = mockFetch.getMockImplementation()!;
    // A database from before 0006: its key constraint refuses the new name.
    mockFetch.mockImplementation(async (url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { p_key?: string };
      if (url.includes('/rpc/sync_put') && ['revision', 'progress'].includes(body.p_key ?? '')) return new Response('{"code":"23514"}', { status: 400 });
      return base(url, init);
    });
    const revision = await call('POST', 'user_aaaa', { key: 'revision', baseVersion: 0, data: { cards: {} } });
    expect(revision.status).toBe(501);
    expect(revision.body).toMatchObject({ error: 'unsupported' });
    const progress = await call('POST', 'user_aaaa', { key: 'progress', baseVersion: 0, data: {} });
    expect(progress.status).toBe(400);
  });

  it('answers 501 for the study log too when the database has not had its migration', async () => {
    const base = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { p_key?: string };
      if (url.includes('/rpc/sync_put') && body.p_key === 'studylog') return new Response('{"code":"23514"}', { status: 400 });
      return base(url, init);
    });
    const r = await call('POST', 'user_aaaa', { key: 'studylog', baseVersion: 0, data: { days: {} } });
    expect(r.status).toBe(501);
    expect(r.body).toMatchObject({ error: 'unsupported' });
  });

  it('turns a database outage into a 503 the app can retry on', async () => {
    mockFetch.mockRejectedValue(new Error('down'));
    expect((await call('GET', 'user_aaaa')).status).toBe(503);
  });

  it('limits how often one student can sync, counting them across devices', async () => {
    let limited = 0;
    for (let i = 0; i < 45; i++) if ((await call('GET', 'user_ratelimit1')).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);
    // Another student is not affected.
    expect((await call('GET', 'user_other1234')).status).toBe(200);
  });
});
