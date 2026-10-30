/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET as communityGET } from '@/app/api/community+api';
import { GET, POST } from '@/app/api/moderation+api';
import { adminIds, isAdmin, shapeReview } from '@/server/moderation';

const ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const ID2 = '4a3c9d2f-6e5b-4f70-8b8c-2d3e4f5a6b7c';

describe('who the owner is', () => {
  it('reads the allowed ids from the server\'s own setting, trimming spaces and blanks', () => {
    expect(adminIds({ ADMIN_USER_IDS: ' user_a1 , user_b2,, ' })).toEqual(['user_a1', 'user_b2']);
    expect(adminIds({})).toEqual([]);
    expect(isAdmin('user_b2', { ADMIN_USER_IDS: 'user_a1,user_b2' })).toBe(true);
  });
  it('lets nobody in when nothing is set, and never matches part of an id', () => {
    expect(isAdmin('user_a1', {})).toBe(false);
    expect(isAdmin('', { ADMIN_USER_IDS: '' })).toBe(false);
    expect(isAdmin('user_a', { ADMIN_USER_IDS: 'user_a1' })).toBe(false);
  });
});

describe('shapeReview', () => {
  const item = { kind: 'post', id: ID, postId: ID, authorId: 'user_x1', authorName: 'Ada', authorLevel: 3, path: 'GCE_AL', topic: 'general', title: 'T', body: 'B', status: 'hidden', createdAt: '2026-10-09T10:00:00Z', reports: 3, reasons: { spam: 2, unsafe: 1 } };
  it('keeps a well-formed item', () => {
    expect(shapeReview([item])).toEqual([item]);
  });
  it('drops anything malformed and survives a bad answer', () => {
    expect(shapeReview([item, { ...item, kind: 'comment' }, { ...item, id: 'nope' }, { ...item, postId: 7 }, null, 'x'])).toHaveLength(1);
    for (const raw of [null, undefined, 'x', {}, 5]) expect(shapeReview(raw)).toEqual([]);
  });
  it('clamps odd values instead of passing them on', () => {
    const [shaped] = shapeReview([{ ...item, status: 'weird', reports: -4, authorLevel: 'many', reasons: { spam: 'lots' }, body: 'x'.repeat(5000) }]);
    expect(shaped).toMatchObject({ status: 'visible', reports: 0, authorLevel: 0, reasons: { spam: 0 } });
    expect(shaped.body).toHaveLength(2000);
  });
});

/* ------------------------------------------------------------------ the routes */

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
const OWNER = 'user_owner0001';
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey', ADMIN_USER_IDS: OWNER };
const saved: Record<string, string | undefined> = {};
let dbCalls: { fn: string; args: Record<string, any> }[];
let dbAnswers: Record<string, (a: Record<string, any>) => unknown>;

beforeEach(() => {
  dbCalls = [];
  dbAnswers = {
    forum_review_list: () => [{ kind: 'post', id: ID, postId: ID, authorId: 'user_x1', authorName: 'Ada', authorLevel: 3, path: 'GCE_AL', topic: 'general', title: 'T', body: 'B', status: 'hidden', createdAt: '2026-10-09T10:00:00Z', reports: 3, reasons: { spam: 3 } }],
    forum_review_decide: () => ({ ok: true }),
    forum_my_activity: () => [{ id: ID, title: 'My question', replies: 2, latestAt: '2026-10-09T10:00:00Z' }, { id: 'bad', title: 'x', replies: 1, latestAt: '' }, { id: ID2, title: 'No news', replies: 0, latestAt: '' }],
  };
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn, args });
    return Response.json(dbAnswers[fn]?.(args) as never);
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
const student = () => `user_mod${String(++n).padStart(6, '0')}`;
const headers = async (who: string | null) => ({ 'content-type': 'application/json', 'x-forwarded-for': '10.4.4.4', ...(who ? { authorization: `Bearer ${await tokenFor(who)}` } : {}) });
const get = async (who: string | null, query = '') => {
  const r = await GET(new Request(`http://localhost/api/moderation${query}`, { headers: await headers(who) }));
  return { status: r.status, body: (await r.json()) as any };
};
const post = async (who: string | null, body: unknown) => {
  const r = await POST(new Request('http://localhost/api/moderation', { method: 'POST', headers: await headers(who), body: JSON.stringify(body) }));
  return { status: r.status, body: (await r.json()) as any };
};

describe('GET /api/moderation', () => {
  it('turns away callers without a login (401) and when nothing is set up (503)', async () => {
    expect((await get(null)).status).toBe(401);
    delete process.env.SUPABASE_URL;
    expect((await get(OWNER)).status).toBe(503);
  });

  it('tells any signed-in student whether they are the owner, without touching the database', async () => {
    expect((await get(student(), '?check=1')).body).toEqual({ admin: false });
    expect((await get(OWNER, '?check=1')).body).toEqual({ admin: true });
    expect(dbCalls).toHaveLength(0);
  });

  it('shows the queue to the owner only', async () => {
    const denied = await get(student());
    expect(denied.status).toBe(403);
    expect(dbCalls).toHaveLength(0);
    const r = await get(OWNER);
    expect(r.status).toBe(200);
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0]).toMatchObject({ kind: 'post', status: 'hidden', reports: 3 });
  });

  it('says nobody is the owner when ADMIN_USER_IDS is not set', async () => {
    delete process.env.ADMIN_USER_IDS;
    expect((await get(OWNER)).status).toBe(403);
  });
});

describe('POST /api/moderation', () => {
  it('lets only the owner decide', async () => {
    expect((await post(student(), { kind: 'post', id: ID, action: 'remove' })).status).toBe(403);
    expect((await post(null, { kind: 'post', id: ID, action: 'remove' })).status).toBe(401);
    expect(dbCalls).toHaveLength(0);
  });

  it('passes the decision to the database', async () => {
    expect((await post(OWNER, { kind: 'reply', id: ID, action: 'keep' })).body).toEqual({ ok: true });
    expect(dbCalls[0]).toEqual({ fn: 'forum_review_decide', args: { p_kind: 'reply', p_id: ID, p_action: 'keep' } });
  });

  it('refuses nonsense before touching the database', async () => {
    for (const bad of [{ kind: 'comment', id: ID, action: 'keep' }, { kind: 'post', id: 'x', action: 'keep' }, { kind: 'post', id: ID, action: 'ban' }, {}, []]) expect((await post(OWNER, bad)).status).toBe(400);
    expect(dbCalls).toHaveLength(0);
  });

  it('says 404 when the item is already gone', async () => {
    dbAnswers.forum_review_decide = () => ({ ok: false, error: 'not_found' });
    expect((await post(OWNER, { kind: 'post', id: ID, action: 'remove' })).status).toBe(404);
  });
});

describe('GET /api/community?mine=1', () => {
  it('lists the student\'s own questions with replies, dropping malformed rows and ones without news', async () => {
    const who = student();
    const r = await communityGET(new Request('http://localhost/api/community?mine=1', { headers: await headers(who) }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as any).items).toEqual([{ id: ID, title: 'My question', replies: 2, latestAt: '2026-10-09T10:00:00Z' }]);
    expect(dbCalls[0]).toEqual({ fn: 'forum_my_activity', args: { p_user: who, p_limit: 30 } });
  });
});
