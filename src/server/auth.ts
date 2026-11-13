/**
 * Who is calling: verifies the Clerk session token the app sends as `Authorization: Bearer <token>`.
 *
 * Clerk signs its session tokens with RS256. We check the signature against Clerk's public keys and then the claims
 * (`exp`, `nbf`, `iss`, `sub`) ourselves with Web Crypto, so there is no extra dependency and it runs on any host.
 *
 * Where the public keys come from (first that is set wins):
 *   CLERK_JWT_KEY                  the PEM public key from the Clerk dashboard (API keys > Show JWT public key). No network.
 *   EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY  the publishable key already in the app: it contains the Frontend API address, and
 *                                  Clerk publishes the keys at `<frontend api>/.well-known/jwks.json`. No secret needed.
 * A token is only ever trusted when its signature checks out, so a forged or edited token is simply "nobody".
 */

export interface AuthConfig {
  /** The `iss` claim every token must carry: the Frontend API address, for example `https://example.clerk.accounts.dev`. */
  issuer: string;
  /** Where the public keys are published (used when there is no PEM key). */
  jwksUrl?: string;
  /** A PEM (SPKI) public key; used instead of the JWKS when set. */
  publicKeyPem?: string;
  /** Optional: only tokens issued for one of these origins (the `azp` claim) are accepted. */
  authorizedParties?: string[];
  /** Seconds of clock difference tolerated for `exp` and `nbf`. */
  clockSkewSec?: number;
}

const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;

/* ------------------------------------------------------------------ small helpers */

function b64urlToBytes(input: string): Uint8Array {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const decodeJson = <T>(part: string): T => JSON.parse(new TextDecoder().decode(b64urlToBytes(part))) as T;

/** The binary body of a PEM public key (it is plain base64 between the BEGIN and END lines). */
function pemToDer(pem: string): Uint8Array {
  return b64urlToBytes(pem.replace(/-----(BEGIN|END)[^-]+-----/g, '').replace(/\s+/g, ''));
}

/**
 * The Frontend API address hidden in a Clerk publishable key: `pk_test_` or `pk_live_` followed by the base64 of
 * `<domain>$`. Returns `https://<domain>`, or null when the key is not in that form.
 */
export function frontendApiFromPublishableKey(publishableKey: string | undefined): string | null {
  const m = publishableKey?.trim().match(/^pk_(?:test|live)_([A-Za-z0-9+/_-]+={0,2})$/);
  if (!m) return null;
  try {
    const domain = new TextDecoder().decode(b64urlToBytes(m[1].replace(/=+$/, ''))).replace(/\$$/, '');
    return /^[a-z0-9.-]+$/i.test(domain) && domain.includes('.') ? `https://${domain}` : null;
  } catch {
    return null;
  }
}

/** The configuration from the server's environment, or null when accounts are not set up (then nobody can be verified). */
export function authConfigFromEnv(env: Record<string, string | undefined> = process.env): AuthConfig | null {
  const issuer = frontendApiFromPublishableKey(env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? env.CLERK_PUBLISHABLE_KEY);
  if (!issuer) return null;
  const parties = env.CLERK_AUTHORIZED_PARTIES?.split(',').map((p) => p.trim()).filter(Boolean);
  return {
    issuer,
    jwksUrl: `${issuer}/.well-known/jwks.json`,
    publicKeyPem: env.CLERK_JWT_KEY?.replace(/\\n/g, '\n').trim() || undefined,
    authorizedParties: parties?.length ? parties : undefined,
  };
}

/* ------------------------------------------------------------------ public keys */

const KEYS_FRESH_MS = 6 * 3600_000;
const REFETCH_GAP_MS = 60_000;
interface JwksCache {
  url: string;
  keys: Map<string, JsonWebKey>;
  fetchedAt: number;
}
const store = globalThis as { __boshJwks?: JwksCache; __boshPem?: { pem: string; key: CryptoKey } };

async function fetchJwks(url: string, now: number): Promise<JwksCache> {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`JWKS ${response.status}`);
  const { keys } = (await response.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
  const map = new Map<string, JsonWebKey>();
  for (const k of keys ?? []) if (k.kid && k.kty === 'RSA') map.set(k.kid, k);
  return (store.__boshJwks = { url, keys: map, fetchedAt: now });
}

/** The key that signed a token: the PEM when configured, otherwise the published key with the token's `kid`. */
async function keyFor(config: AuthConfig, kid: string | undefined, now: number): Promise<CryptoKey | null> {
  if (config.publicKeyPem) {
    if (store.__boshPem?.pem !== config.publicKeyPem) {
      const key = await crypto.subtle.importKey('spki', pemToDer(config.publicKeyPem) as BufferSource, RS256, false, ['verify']);
      store.__boshPem = { pem: config.publicKeyPem, key };
    }
    return store.__boshPem.key;
  }
  if (!config.jwksUrl || !kid) return null;
  let cache = store.__boshJwks?.url === config.jwksUrl ? store.__boshJwks : undefined;
  // Fetch when there is nothing yet or the keys are old; and once a minute at most when a key we do not know turns up
  // (Clerk rotates keys), so a stream of junk tokens cannot make us hammer Clerk.
  if (!cache || now - cache.fetchedAt > KEYS_FRESH_MS || (!cache.keys.has(kid) && now - cache.fetchedAt > REFETCH_GAP_MS)) {
    try {
      cache = await fetchJwks(config.jwksUrl, now);
    } catch (error) {
      console.warn('[auth] could not fetch the signing keys:', error instanceof Error ? error.message : error);
      if (!cache) return null;
    }
  }
  const jwk = cache.keys.get(kid);
  return jwk ? crypto.subtle.importKey('jwk', jwk, RS256, false, ['verify']) : null;
}

/* ------------------------------------------------------------------ verification */

export interface VerifiedSession {
  userId: string;
}

/** The user a valid token belongs to, or null for anything else (bad signature, expired, wrong issuer, malformed). */
export async function verifySessionToken(token: string, config: AuthConfig, now = Date.now()): Promise<VerifiedSession | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || token.length > 8192) return null;
    const header = decodeJson<{ alg?: string; kid?: string }>(parts[0]);
    // Only RS256: never trust a token that names another algorithm (including "none").
    if (header.alg !== 'RS256') return null;
    const key = await keyFor(config, header.kid, now);
    if (!key) return null;
    const valid = await crypto.subtle.verify(RS256, key, b64urlToBytes(parts[2]) as BufferSource, new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!valid) return null;

    const claims = decodeJson<{ sub?: unknown; iss?: unknown; exp?: unknown; nbf?: unknown; azp?: unknown }>(parts[1]);
    const skew = config.clockSkewSec ?? 5;
    const seconds = Math.floor(now / 1000);
    if (typeof claims.exp !== 'number' || claims.exp + skew < seconds) return null;
    if (typeof claims.nbf === 'number' && claims.nbf - skew > seconds) return null;
    if (claims.iss !== config.issuer) return null;
    if (typeof claims.sub !== 'string' || !/^[A-Za-z0-9_-]{4,128}$/.test(claims.sub)) return null;
    if (config.authorizedParties && typeof claims.azp === 'string' && !config.authorizedParties.includes(claims.azp)) return null;
    return { userId: claims.sub };
  } catch {
    return null;
  }
}

/** Answers already worked out for a request: a route and its rate limit (guard.ts) both ask, so the token is checked once. */
const checked = new WeakMap<Request, { key: string; result: Promise<string | null> }>();

/** The signed-in user making this request, or null when there is no (valid) token or accounts are not configured. */
export function userIdOf(request: Request, config: AuthConfig | null = authConfigFromEnv()): Promise<string | null> {
  if (!config) return Promise.resolve(null);
  const header = request.headers.get('authorization');
  const token = header?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return Promise.resolve(null);
  const key = `${token}\n${JSON.stringify(config)}`;
  const known = checked.get(request);
  if (known?.key === key) return known.result;
  const result = verifySessionToken(token, config).then((session) => session?.userId ?? null);
  checked.set(request, { key, result });
  return result;
}
