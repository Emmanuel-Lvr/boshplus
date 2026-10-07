/** @jest-environment node */
import { afterEach, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { authConfigFromEnv, frontendApiFromPublishableKey, userIdOf, verifySessionToken, type AuthConfig } from '@/server/auth';

const ISSUER = 'https://clerk.example.com';
const JWKS_URL = `${ISSUER}/.well-known/jwks.json`;
const NOW = 1_800_000_000_000; // a fixed "now" in ms
const seconds = NOW / 1000;

const enc = new TextEncoder();
const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

interface Pair {
  privateKey: CryptoKey;
  publicJwk: JsonWebKey & { kid: string };
  pem: string;
}
async function makePair(kid: string): Promise<Pair> {
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const publicJwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid, alg: 'RS256', use: 'sig' } as JsonWebKey & { kid: string };
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', publicKey));
  let bin = '';
  for (const b of spki) bin += String.fromCharCode(b);
  const pem = `-----BEGIN PUBLIC KEY-----\n${btoa(bin).replace(/(.{64})/g, '$1\n')}\n-----END PUBLIC KEY-----`;
  return { privateKey, publicJwk, pem };
}

async function sign(pair: Pair, claims: Record<string, unknown>, header: Record<string, unknown> = {}): Promise<string> {
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: pair.publicJwk.kid, ...header }));
  const body = b64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, pair.privateKey, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

const goodAt = (ms: number, extra: Record<string, unknown> = {}) => ({ sub: 'user_2abcDEF123', iss: ISSUER, exp: ms / 1000 + 60, nbf: ms / 1000 - 10, iat: ms / 1000 - 10, ...extra });
const good = (extra: Record<string, unknown> = {}) => goodAt(NOW, extra);

let pair: Pair;
let other: Pair;
const config: AuthConfig = { issuer: ISSUER, jwksUrl: JWKS_URL };
const mockFetch = jest.fn<(url: string) => Promise<unknown>>();

beforeAll(async () => {
  pair = await makePair('key-1');
  other = await makePair('key-1'); // a different key pair that claims the same kid: a forger
});

beforeEach(() => {
  delete (globalThis as { __boshJwks?: unknown }).__boshJwks;
  delete (globalThis as { __boshPem?: unknown }).__boshPem;
  mockFetch.mockReset();
  mockFetch.mockImplementation(async () => ({ ok: true, json: async () => ({ keys: [pair.publicJwk] }) }));
  global.fetch = mockFetch as never;
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('verifySessionToken', () => {
  it('accepts a correctly signed, current token and returns the user', async () => {
    expect(await verifySessionToken(await sign(pair, good()), config, NOW)).toEqual({ userId: 'user_2abcDEF123' });
  });

  it('rejects a token signed by someone else, even when it names our key id', async () => {
    expect(await verifySessionToken(await sign(other, good()), config, NOW)).toBeNull();
  });

  it('rejects a token whose payload was edited after signing', async () => {
    const [h, , s] = (await sign(pair, good())).split('.');
    const forged = `${h}.${b64url(JSON.stringify(good({ sub: 'user_victim9999' })))}.${s}`;
    expect(await verifySessionToken(forged, config, NOW)).toBeNull();
  });

  it('rejects other algorithms, including "none" and HS256', async () => {
    expect(await verifySessionToken(await sign(pair, good(), { alg: 'HS256' }), config, NOW)).toBeNull();
    expect(await verifySessionToken(`${b64url(JSON.stringify({ alg: 'none', typ: 'JWT' }))}.${b64url(JSON.stringify(good()))}.`, config, NOW)).toBeNull();
  });

  it('rejects expired tokens, tokens not valid yet, and the wrong issuer, allowing a few seconds of clock skew', async () => {
    expect(await verifySessionToken(await sign(pair, good({ exp: seconds - 30 })), config, NOW)).toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ exp: seconds - 3 })), config, NOW)).not.toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ nbf: seconds + 60 })), config, NOW)).toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ nbf: seconds + 3 })), config, NOW)).not.toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ iss: 'https://evil.example.com' })), config, NOW)).toBeNull();
  });

  it('rejects tokens without a usable subject or expiry', async () => {
    expect(await verifySessionToken(await sign(pair, good({ sub: undefined })), config, NOW)).toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ sub: 'a b!' })), config, NOW)).toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ exp: undefined })), config, NOW)).toBeNull();
  });

  it('rejects junk without throwing', async () => {
    for (const junk of ['', 'abc', 'a.b', 'a.b.c', '....', 'x'.repeat(9000)]) expect(await verifySessionToken(junk, config, NOW)).toBeNull();
  });

  it('can limit tokens to the origins we expect, when asked to', async () => {
    const strict = { ...config, authorizedParties: ['https://app.example.com'] };
    expect(await verifySessionToken(await sign(pair, good({ azp: 'https://app.example.com' })), strict, NOW)).not.toBeNull();
    expect(await verifySessionToken(await sign(pair, good({ azp: 'https://evil.example.com' })), strict, NOW)).toBeNull();
    // Mobile tokens may carry no azp at all.
    expect(await verifySessionToken(await sign(pair, good()), strict, NOW)).not.toBeNull();
  });

  it('fetches the public keys once and reuses them', async () => {
    const token = await sign(pair, good());
    for (let i = 0; i < 5; i++) await verifySessionToken(token, config, NOW);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe(JWKS_URL);
  });

  it('looks for a rotated key when it meets an unknown key id, but not more than once a minute', async () => {
    const rotated = await makePair('key-2');
    const token = await sign(rotated, goodAt(NOW + 70_000));
    await verifySessionToken(await sign(pair, good()), config, NOW); // loads key-1
    expect(await verifySessionToken(await sign(rotated, goodAt(NOW + 10_000)), config, NOW + 10_000)).toBeNull(); // key-2 unknown, but fetched too recently
    expect(mockFetch).toHaveBeenCalledTimes(1);

    mockFetch.mockImplementation(async () => ({ ok: true, json: async () => ({ keys: [pair.publicJwk, rotated.publicJwk] }) }));
    expect(await verifySessionToken(token, config, NOW + 70_000)).toEqual({ userId: 'user_2abcDEF123' });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('keeps working on the keys it has when Clerk cannot be reached, and says nobody when it has none', async () => {
    await verifySessionToken(await sign(pair, good()), config, NOW);
    mockFetch.mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await verifySessionToken(await sign(pair, goodAt(NOW + 7 * 3600_000, { sub: 'user_second1234' })), config, NOW + 7 * 3600_000)).toEqual({ userId: 'user_second1234' });

    delete (globalThis as { __boshJwks?: unknown }).__boshJwks;
    expect(await verifySessionToken(await sign(pair, good()), config, NOW)).toBeNull();
  });

  it('verifies with a PEM public key and no network at all', async () => {
    const pemConfig: AuthConfig = { issuer: ISSUER, publicKeyPem: pair.pem };
    expect(await verifySessionToken(await sign(pair, good()), pemConfig, NOW)).toEqual({ userId: 'user_2abcDEF123' });
    expect(await verifySessionToken(await sign(other, good()), pemConfig, NOW)).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('configuration', () => {
  it('reads the Frontend API address out of a publishable key', () => {
    expect(frontendApiFromPublishableKey('pk_test_Y2xlcmsuZXhhbXBsZS5jb20k')).toBe('https://clerk.example.com');
    expect(frontendApiFromPublishableKey('pk_live_Y2xlcmsuZXhhbXBsZS5jb20k')).toBe('https://clerk.example.com');
    for (const bad of [undefined, '', 'sk_test_abc', 'pk_test_', 'pk_test_!!!', 'pk_test_bm90YWRvbWFpbiQ']) expect(frontendApiFromPublishableKey(bad)).toBeNull();
  });

  it('is off (nobody can be verified) until a publishable key is set', async () => {
    expect(authConfigFromEnv({})).toBeNull();
    const request = new Request('http://x', { headers: { authorization: `Bearer ${await sign(pair, good())}` } });
    expect(await userIdOf(request, null)).toBeNull();
  });

  it('builds the key address and takes the PEM and allowed origins from the environment', () => {
    expect(authConfigFromEnv({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k', CLERK_JWT_KEY: 'a\\nb', CLERK_AUTHORIZED_PARTIES: ' https://a.com , https://b.com ' })).toEqual({
      issuer: ISSUER,
      jwksUrl: JWKS_URL,
      publicKeyPem: 'a\nb',
      authorizedParties: ['https://a.com', 'https://b.com'],
    });
  });
});

describe('userIdOf', () => {
  it('reads a bearer token from the request', async () => {
    const token = await sign(pair, good({ exp: Date.now() / 1000 + 60, nbf: Date.now() / 1000 - 10 }));
    const request = (auth?: string) => new Request('http://x', { headers: auth ? { authorization: auth } : {} });
    expect(await userIdOf(request(`Bearer ${token}`), config)).toBe('user_2abcDEF123');
    expect(await userIdOf(request(`bearer ${token}`), config)).toBe('user_2abcDEF123');
    expect(await userIdOf(request(), config)).toBeNull();
    expect(await userIdOf(request('Basic abc'), config)).toBeNull();
    expect(await userIdOf(request(`Bearer ${token}x`), config)).toBeNull();
  });
});
