/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET } from '@/app/api/premium+api';
import { shapeEntitlement } from '@/server/entitlement';

describe('shapeEntitlement', () => {
  const now = Date.parse('2026-10-09T12:00:00Z');
  it('is premium only for an active grant, with its end date', () => {
    expect(shapeEntitlement({ active: true, plan: 'premium', source: 'manual', expiresAt: '2026-11-08T12:00:00+00:00' }, now)).toEqual({ premium: true, source: 'manual', expiresAt: '2026-11-08T12:00:00.000Z' });
    expect(shapeEntitlement({ active: true, source: 'payment', expiresAt: null }, now)).toEqual({ premium: true, source: 'payment', expiresAt: null });
  });
  it('is not premium for anything else, including a grant that has already ended', () => {
    const none = { premium: false, source: null, expiresAt: null };
    for (const raw of [null, undefined, 'x', {}, { active: false }, { active: 'true' }, { active: 1 }]) expect(shapeEntitlement(raw, now)).toEqual(none);
    expect(shapeEntitlement({ active: true, source: 'manual', expiresAt: '2026-10-01T00:00:00Z' }, now)).toEqual(none);
  });
  it('reads an unknown source as manual and an unreadable end date as "no end"', () => {
    expect(shapeEntitlement({ active: true, source: 'weird', expiresAt: 'soon' }, now)).toEqual({ premium: true, source: 'manual', expiresAt: null });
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
let dbAnswer: (args: Record<string, any>) => unknown;

beforeEach(() => {
  dbCalls = [];
  dbAnswer = () => ({ active: true, plan: 'premium', source: 'manual', expiresAt: null });
  for (const k of [...Object.keys(ENV), 'CLERK_JWT_KEY']) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const args = JSON.parse(String(init?.body ?? '{}'));
    dbCalls.push({ fn: url.split('/rpc/')[1], args });
    return Response.json(dbAnswer(args) as never);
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
const newUser = () => `user_prem${String(++n).padStart(5, '0')}`;
async function get(who: string | null) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.3.3.3' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const r = await GET(new Request('http://localhost/api/premium', { headers }));
  return { status: r.status, body: (await r.json()) as any };
}

describe('GET /api/premium', () => {
  it('answers for the student in the token, and only asks about them', async () => {
    const who = newUser();
    const r = await get(who);
    expect(r).toEqual({ status: 200, body: { premium: true, source: 'manual', expiresAt: null } });
    expect(dbCalls).toEqual([{ fn: 'entitlement_get', args: { p_user: who } }]);
  });

  it('says "not premium" for a student with no grant', async () => {
    dbAnswer = () => ({ active: false });
    expect((await get(newUser())).body).toEqual({ premium: false, source: null, expiresAt: null });
  });

  it('turns away callers without a valid login, and says 503 when accounts are not set up', async () => {
    expect((await get(null)).status).toBe(401);
    expect(dbCalls).toHaveLength(0);
    delete process.env.SUPABASE_URL;
    expect((await get(newUser())).status).toBe(503);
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
