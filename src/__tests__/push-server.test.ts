/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { POST } from '@/app/api/push+api';
import { PUSH_URL, flushPush, isPushToken, parsePushChange, toMessages, type Waiting } from '@/server/push';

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

let dbCalls: { fn: string; args: Record<string, any> }[];
let dbAnswers: Record<string, (args: Record<string, any>) => unknown>;

const TOKEN = 'ExponentPushToken[abcdefghijklmnopqrstuv]';
const TOKEN2 = 'ExponentPushToken[zzzzzzzzzzzzzzzzzzzzzz]';

const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const ENV = { EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', SUPABASE_URL: 'https://db.example.test/', SUPABASE_SECRET_KEY: 'sb_secret_testkey' };
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  dbCalls = [];
  dbAnswers = {
    push_register: () => 1,
    push_unregister: () => 1,
    push_take: () => [],
    push_forget: () => 1,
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
const newUser = () => `user_push${String(++nextUser).padStart(4, '0')}`;

async function post(who: string | null, body: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': '10.1.1.1' };
  if (who) headers.authorization = `Bearer ${await tokenFor(who)}`;
  const response = await POST(new Request('http://localhost/api/push', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as any };
}

const WAITING: Waiting = { kind: 'reply', actor: 'Ben', subject: 'Why is it -g?', body: 'Because it points down.', postId: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b', language: 'en', tokens: [TOKEN] };

describe('tokens and what the app may send', () => {
  it('recognises an Expo push token', () => {
    expect(isPushToken(TOKEN)).toBe(true);
    expect(isPushToken('ExpoPushToken[abcdefghijklmnop]')).toBe(true);
    for (const bad of ['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[short]', 'ExponentPushToken[abc def ghij klmn]', 5, null, `ExponentPushToken[${'a'.repeat(300)}]`]) expect(isPushToken(bad)).toBe(false);
  });
  it('parses a registration, defaulting the language to English', () => {
    expect(parsePushChange({ action: 'register', token: TOKEN, platform: 'ios', language: 'fr' })).toEqual({ action: 'register', token: TOKEN, platform: 'ios', language: 'fr' });
    expect(parsePushChange({ action: 'register', token: TOKEN, platform: 'android', language: 'de' })).toMatchObject({ language: 'en' });
  });
  it('refuses a bad token, platform or action', () => {
    expect(parsePushChange({ action: 'register', token: 'x', platform: 'ios' })).toHaveProperty('error');
    expect(parsePushChange({ action: 'register', token: TOKEN, platform: 'windows' })).toHaveProperty('error');
    expect(parsePushChange({ action: 'send', token: TOKEN })).toHaveProperty('error');
    expect(parsePushChange(null)).toHaveProperty('error');
    expect(parsePushChange({ action: 'unregister', token: TOKEN })).toEqual({ action: 'unregister', token: TOKEN });
  });
});

describe('the words of an alert', () => {
  it('says who replied and shows the reply', () => {
    expect(toMessages(WAITING)).toEqual([{ to: TOKEN, title: 'Ben replied to your question', body: 'Because it points down.', sound: 'default', channelId: 'forum', data: { postId: WAITING.postId, kind: 'reply' } }]);
  });
  it('says who chose the answer, and names the question', () => {
    expect(toMessages({ ...WAITING, kind: 'answer', actor: 'Ada', body: '' })[0]).toMatchObject({ title: 'Ada chose your reply as the answer', body: 'Why is it -g?' });
  });
  it('shows an announcement as written, shortened if it is long', () => {
    const [m] = toMessages({ ...WAITING, kind: 'announcement', actor: null, subject: 'Mocks are live', body: 'x'.repeat(300), postId: null });
    expect(m.title).toBe('Mocks are live');
    expect(m.body.length).toBeLessThanOrEqual(140);
    expect(m.body.endsWith('…')).toBe(true);
    expect(m.data.postId).toBeNull();
  });
  it('speaks French, and never says "undefined" when there is no name', () => {
    expect(toMessages({ ...WAITING, language: 'fr' })[0].title).toBe('Ben a répondu à ta question');
    expect(toMessages({ ...WAITING, actor: null })[0].title).toBe('Someone replied to your question');
  });
  it('makes one message for each phone', () => {
    expect(toMessages({ ...WAITING, tokens: [TOKEN, TOKEN2] }).map((m) => m.to)).toEqual([TOKEN, TOKEN2]);
  });
});

describe('POST /api/push', () => {
  it('needs a signed-in student', async () => {
    expect((await post(null, { action: 'register', token: TOKEN, platform: 'ios' })).status).toBe(401);
    expect(dbCalls).toEqual([]);
  });
  it('registers a phone for the student the token proves, whatever the body names', async () => {
    const me = newUser();
    const r = await post(me, { action: 'register', token: TOKEN, platform: 'ios', language: 'fr', user: 'someone_else' });
    expect(r).toMatchObject({ status: 200, body: { ok: true } });
    expect(dbCalls.find((c) => c.fn === 'push_register')!.args).toEqual({ p_user: me, p_token: TOKEN, p_platform: 'ios', p_language: 'fr' });
  });
  it('unregisters a phone', async () => {
    const me = newUser();
    await post(me, { action: 'unregister', token: TOKEN });
    expect(dbCalls.find((c) => c.fn === 'push_unregister')!.args).toEqual({ p_user: me, p_token: TOKEN });
  });
  it('refuses bad requests before touching the database', async () => {
    const me = newUser();
    for (const body of [{ action: 'register', token: 'nope', platform: 'ios' }, { action: 'send', token: TOKEN }, 'not json{']) expect((await post(me, body)).status).toBe(400);
    expect(dbCalls).toEqual([]);
  });
  it('is not available until the server is set up', async () => {
    const key = process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    expect((await post(newUser(), { action: 'unregister', token: TOKEN })).status).toBe(503);
    process.env.SUPABASE_SECRET_KEY = key;
  });
});

describe('flushPush', () => {
  const expo = jest.fn<typeof fetch>();
  const send = (fetchImpl: typeof fetch = expo as unknown as typeof fetch) => flushPush(undefined, fetchImpl);
  const ok = (data: unknown[]) => new Response(JSON.stringify({ data }), { status: 200 });

  it('sends what the database hands over, once, to the push service', async () => {
    dbAnswers.push_take = () => [WAITING, { ...WAITING, kind: 'answer', tokens: [TOKEN2] }];
    expo.mockReset().mockResolvedValue(ok([{ status: 'ok' }, { status: 'ok' }]));
    expect(await send()).toBe(2);
    expect(expo).toHaveBeenCalledTimes(1);
    const [url, init] = expo.mock.calls[0];
    expect(String(url)).toBe(PUSH_URL);
    const sent = JSON.parse(String((init as RequestInit).body));
    expect(sent.map((m: { to: string }) => m.to)).toEqual([TOKEN, TOKEN2]);
    expect(JSON.stringify(sent)).not.toContain('sb_secret');
  });

  it('does nothing when nothing is waiting', async () => {
    expo.mockReset();
    expect(await send()).toBe(0);
    expect(expo).not.toHaveBeenCalled();
  });

  it('forgets a phone the push service says no longer exists', async () => {
    dbAnswers.push_take = () => [{ ...WAITING, tokens: [TOKEN, TOKEN2] }];
    expo.mockReset().mockResolvedValue(ok([{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }]));
    await send();
    expect(dbCalls.find((c) => c.fn === 'push_forget')!.args).toEqual({ p_tokens: [TOKEN2] });
  });

  it('does not forget phones for other errors', async () => {
    dbAnswers.push_take = () => [WAITING];
    expo.mockReset().mockResolvedValue(ok([{ status: 'error', details: { error: 'MessageRateExceeded' } }]));
    await send();
    expect(dbCalls.find((c) => c.fn === 'push_forget')).toBeUndefined();
  });

  it('never throws: a push service that is down, or a database without the migration, is only logged', async () => {
    dbAnswers.push_take = () => [WAITING];
    expo.mockReset().mockRejectedValue(new Error('down'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(send()).resolves.toBe(0);
    log.mockRestore();
    delete dbAnswers.push_take;
    await expect(send()).resolves.toBe(0);
  });

  it('skips rows that make no sense, and tokens that are not tokens', async () => {
    dbAnswers.push_take = () => [{ ...WAITING, kind: 'hack' }, { ...WAITING, tokens: ['junk'] }, { ...WAITING, tokens: 'x' }, null, WAITING];
    expo.mockReset().mockResolvedValue(ok([{ status: 'ok' }]));
    expect(await send()).toBe(1);
    expect(JSON.parse(String((expo.mock.calls[0][1] as RequestInit).body))).toHaveLength(1);
  });

  it('sends in batches of 100', async () => {
    const tokens = Array.from({ length: 230 }, (_, i) => `ExponentPushToken[${String(i).padStart(22, 'a')}]`);
    dbAnswers.push_take = () => [{ ...WAITING, tokens }];
    expo.mockReset().mockResolvedValue(ok([]));
    await send();
    expect(expo.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)).length)).toEqual([100, 100, 30]);
  });
});
