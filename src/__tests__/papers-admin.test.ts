/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { GET, POST } from '@/app/api/papers-admin+api';
import { shapeSummary } from '@/server/paper-processing';

// All papers here are SYNTHETIC test data.

const enc = new TextEncoder();
const b64url = (s: string | ArrayBuffer) => {
  const bytes = typeof s === 'string' ? enc.encode(s) : new Uint8Array(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const ISSUER = 'https://clerk.example.com';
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

const ENV = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k',
  SUPABASE_URL: 'https://db.example.test/',
  SUPABASE_SECRET_KEY: 'sb_secret_testkey',
  ADMIN_USER_IDS: 'user_owner01',
};
const KEYS = [...Object.keys(ENV), 'CLERK_JWT_KEY'];
const saved: Record<string, string | undefined> = {};
const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
let calls: { fn: string; args: any }[];

beforeEach(() => {
  calls = [];
  for (const k of KEYS) saved[k] = process.env[k];
  Object.assign(process.env, ENV, { CLERK_JWT_KEY: pem });
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (url, init) => {
    const fn = url.split('/rpc/')[1];
    calls.push({ fn, args: JSON.parse(String(init?.body ?? '{}')) });
    if (fn === 'paper_processing_summary') return Response.json({ papers: 47, withoutJob: 0, skipped: { rejected: 0, withdrawn: 0 }, byStatus: { completed: 45, needs_review: 2 }, byLevel: { HND: { completed: 45, needs_review: 2 } }, bySubject: [], serving: 45, outputBytes: 9e7, lastCompletedAt: '2099-01-01T00:00:00Z', errors: [{ paper: 'pp_x_1', status: 'needs_review', attempts: 1, error: 'ink lost on page 2' }] });
    if (fn === 'paper_jobs_retry') return Response.json(2);
    return new Response('unknown', { status: 404 });
  });
  global.fetch = mockFetch as never;
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

async function req(method: 'GET' | 'POST', who: string | null, body?: unknown) {
  const headers: Record<string, string> = { 'x-forwarded-for': '10.6.6.6', 'content-type': 'application/json' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const request = new Request('http://localhost/api/papers-admin', { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const r = await (method === 'GET' ? GET(request) : POST(request));
  return { status: r.status, body: (await r.json()) as any };
}

describe('/api/papers-admin', () => {
  it('is for the owner only', async () => {
    expect((await req('GET', null)).status).toBe(401);
    expect((await req('GET', 'user_student1')).status).toBe(403);
    expect((await req('POST', 'user_student1', { action: 'retry' })).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it('shows the owner where processing stands', async () => {
    const r = await req('GET', 'user_owner01');
    expect(r.status).toBe(200);
    expect(r.body.byStatus).toEqual({ pending: 0, processing: 0, completed: 45, failed: 0, needs_review: 2 });
    expect(r.body.serving).toBe(45);
    expect(r.body.errors[0].error).toBe('ink lost on page 2');
  });

  it('puts jobs back in the queue, all or one, and checks the paper id', async () => {
    expect((await req('POST', 'user_owner01', { action: 'retry' })).body).toEqual({ retried: 2 });
    expect(calls.at(-1)).toEqual({ fn: 'paper_jobs_retry', args: { p_paper: null } });
    await req('POST', 'user_owner01', { action: 'retry', paperId: 'pp_hnd_x_2099' });
    expect(calls.at(-1)!.args).toEqual({ p_paper: 'pp_hnd_x_2099' });
    expect((await req('POST', 'user_owner01', { action: 'retry', paperId: "x'; drop" })).status).toBe(400);
    expect((await req('POST', 'user_owner01', { action: 'delete' })).status).toBe(400);
  });

  it('makes the summary safe whatever the database sends', () => {
    const s = shapeSummary({ byStatus: 'nonsense', errors: [{ error: 'x'.repeat(900) }] });
    expect(s.byStatus.completed).toBe(0);
    expect(s.errors[0].error).toHaveLength(500);
    expect(s.papers).toBe(0);
  });
});
