/**
 * The shared plumbing of the education integrations (Wikipedia, Open Library, OpenAlex and the rest): one place that makes
 * the outside request, so every provider gets the same timeout, retry with backoff, rate-limit handling, de-duplication,
 * caching and statistics. Server only: nothing here is bundled into the app, and no key ever leaves the server.
 */

import { dbConfigFromEnv, rpc } from '@/server/supabase';

export type EduErrorCode = 'bad_request' | 'not_found' | 'not_configured' | 'disabled' | 'rate_limited' | 'timeout' | 'slow' | 'upstream' | 'bad_response';

const STATUS: Record<EduErrorCode, number> = { bad_request: 400, not_found: 404, not_configured: 503, disabled: 503, rate_limited: 429, timeout: 504, slow: 504, upstream: 502, bad_response: 502 };
const MESSAGE: Record<EduErrorCode, string> = {
  bad_request: 'That request is not valid.',
  not_found: 'Nothing was found for that.',
  not_configured: 'This source is not set up on the server yet.',
  disabled: 'This source is switched off.',
  rate_limited: 'This source is busy right now. Try again in a minute.',
  timeout: 'This source took too long to answer. Try again.',
  slow: 'This source is answering slowly today. We are still fetching your answer: try again in a minute.',
  upstream: 'This source could not be reached. Try again.',
  bad_response: 'This source sent an answer we could not read.',
};

/** A failure with a status and wording that is safe to show a student. Never carries a key or an upstream body. */
export class EduError extends Error {
  readonly status: number;
  constructor(
    readonly code: EduErrorCode,
    message?: string,
  ) {
    super(message ?? MESSAGE[code]);
    this.status = STATUS[code];
  }
}

/* ------------------------------------------------------------------ statistics */

export interface ProviderStats {
  requests: number;
  ok: number;
  errors: number;
  rateLimited: number;
  cacheHits: number;
  lastOkAt: number | null;
  lastErrorAt: number | null;
  lastRateLimitedAt: number | null;
  /** A short, key-free description of the last failure, e.g. "timeout" or "upstream 503". */
  lastError: string | null;
}

const stats = new Map<string, ProviderStats>();
const blank = (): ProviderStats => ({ requests: 0, ok: 0, errors: 0, rateLimited: 0, cacheHits: 0, lastOkAt: null, lastErrorAt: null, lastRateLimitedAt: null, lastError: null });

export function statsOf(provider: string): ProviderStats {
  let s = stats.get(provider);
  if (!s) stats.set(provider, (s = blank()));
  return s;
}

export type Outcome = 'ok' | 'error' | 'rate_limited' | 'cache';

/** Counts one request against a provider: in this server's memory, and (best effort, never awaited) in the database. */
export function record(provider: string, outcome: Outcome, error?: string, now = Date.now()): void {
  const s = statsOf(provider);
  if (outcome === 'cache') {
    s.cacheHits += 1;
    return;
  }
  s.requests += 1;
  if (outcome === 'ok') {
    s.ok += 1;
    s.lastOkAt = now;
  } else {
    if (outcome === 'rate_limited') {
      s.rateLimited += 1;
      s.lastRateLimitedAt = now;
    } else s.errors += 1;
    s.lastErrorAt = now;
    s.lastError = (error ?? outcome).slice(0, 120);
  }
  if (dbConfigFromEnv()) void rpc('edu_stat_bump', { p_provider: provider, p_outcome: outcome, p_error: outcome === 'ok' ? null : (error ?? outcome).slice(0, 120) }, undefined, 2500).catch(() => undefined);
}

/** For tests. */
export function resetEduState(): void {
  stats.clear();
  memory.clear();
  inflight.clear();
  lanes.clear();
}

/* ------------------------------------------------------------------ the request */

export interface RequestOptions {
  provider: string;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
  body?: string;
  /** How long one try may take. */
  timeoutMs?: number;
  /** Extra tries after the first, for network trouble, 5xx and 429. */
  retries?: number;
  as?: 'json' | 'text';
  /** Statuses that are an answer, not a failure (e.g. 404 = "no such word"). The caller gets `null`. */
  emptyOn?: number[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  /** Milliseconds before the first retry; doubles each time. Tests pass 0. */
  backoffMs?: number;
}

/** Who we are, as the public APIs ask (Wikimedia, Nominatim, Crossref, OpenAlex all want a contact in the User-Agent). */
export function userAgent(env: Record<string, string | undefined> = process.env): string {
  const contact = env.EDU_CONTACT_EMAIL?.trim();
  return `BoshPlus/1.0 (https://boshplus.vercel.app${contact && /^[^\s@]+@[^\s@]+$/.test(contact) ? `; ${contact}` : ''})`;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Removes anything that looks like a key from an address before it is logged. */
export const redact = (url: string) => url.replace(/([?&](?:api_?key|key|token|access_token|apikey)=)[^&]+/gi, '$1***');

/**
 * One outside request with a timeout, and retries (exponential backoff, honouring a short Retry-After) for network trouble,
 * 5xx and 429. Counts the result against the provider. Throws `EduError`; returns the parsed JSON (or text).
 */
export async function request<T = unknown>(url: string, options: RequestOptions): Promise<T> {
  const { provider, timeoutMs = 9000, retries = 2, as = 'json', backoffMs = 350 } = options;
  const doFetch = options.fetchImpl ?? fetch;
  let failure: EduError = new EduError('upstream');
  let detail = 'upstream';
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (options.signal?.aborted) throw new EduError('timeout');
    let retryAfter = 0;
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      const response = await doFetch(url, {
        method: options.method ?? 'GET',
        headers: { accept: as === 'json' ? 'application/json' : '*/*', 'user-agent': userAgent(), ...options.headers },
        body: options.body,
        signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
      });
      if (response.ok) {
        try {
          const data = as === 'json' ? ((await response.json()) as T) : ((await response.text()) as T);
          record(provider, 'ok');
          return data;
        } catch {
          failure = new EduError('bad_response');
          detail = 'unreadable answer';
          break;
        }
      }
      if (options.emptyOn?.includes(response.status)) {
        record(provider, 'ok');
        return null as T;
      }
      if (response.status === 429) {
        failure = new EduError('rate_limited');
        detail = 'rate limited (429)';
        retryAfter = Math.min(Number(response.headers.get('retry-after')) * 1000 || 0, 2000);
      } else if (response.status === 401 || response.status === 403) {
        failure = new EduError('not_configured', 'This source refused our request. Its key may be missing or wrong.');
        detail = `refused (${response.status})`;
        break;
      } else if (response.status >= 500) {
        failure = new EduError('upstream');
        detail = `upstream ${response.status}`;
      } else {
        failure = new EduError(response.status === 404 ? 'not_found' : 'bad_request');
        detail = `upstream ${response.status}`;
        break;
      }
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      failure = new EduError(timedOut ? 'timeout' : 'upstream');
      detail = timedOut ? 'timeout' : 'network';
      if (options.signal?.aborted) break;
    }
    if (attempt < retries) await wait(Math.max(retryAfter, backoffMs * 2 ** attempt));
  }
  record(provider, failure.code === 'rate_limited' ? 'rate_limited' : 'error', detail);
  if (failure.code !== 'not_found') console.warn(`[edu] ${provider} ${detail}: ${redact(url).slice(0, 160)}`);
  throw failure;
}

/**
 * `work`, or `fallback()` if it has not finished within `ms`. The work is NOT cancelled: it carries on and (when it runs inside
 * `cached`) its answer is kept, so the next person to ask gets it at once. For sources that take most of a minute to answer a
 * question they have not seen before (Gutendex, the World Bank).
 */
export function within<T>(work: Promise<T>, ms: number, fallback: () => T): Promise<T> {
  work.catch(() => undefined);
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      try {
        resolve(fallback());
      } catch (error) {
        reject(error);
      }
    }, ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/* ------------------------------------------------------------------ polite spacing */

const lanes = new Map<string, Promise<unknown>>();

/**
 * Runs `work` no sooner than `gapMs` after the previous call for the same provider started, one at a time. For sources with a
 * stated pace (Nominatim: one request a second; Open Trivia: one every five seconds). Per server instance.
 */
export function spaced<T>(provider: string, gapMs: number, work: () => Promise<T>): Promise<T> {
  const before = lanes.get(provider) ?? Promise.resolve();
  const result = before.then(work);
  lanes.set(provider, result.then(() => wait(gapMs), () => wait(gapMs)));
  return result;
}

/* ------------------------------------------------------------------ cache + de-duplication */

const memory = new Map<string, { value: unknown; expires: number }>();
const inflight = new Map<string, Promise<unknown>>();
const MEMORY_MAX = 600;

function remember(key: string, value: unknown, ttlSeconds: number, now: number): void {
  if (memory.size >= MEMORY_MAX) {
    for (const [k, v] of memory) if (v.expires < now) memory.delete(k);
    // Still full: drop the oldest entries (a Map keeps insertion order).
    for (const k of memory.keys()) {
      if (memory.size < MEMORY_MAX) break;
      memory.delete(k);
    }
  }
  memory.set(key, { value, expires: now + ttlSeconds * 1000 });
}

export interface CacheOptions {
  /** Keep the answer in the database too (public educational data only), so every server instance shares it. */
  shared?: boolean;
  now?: () => number;
}

/**
 * The answer for `key`, from memory, then the shared database cache, then `load()`. Two callers asking for the same key at
 * the same moment share one `load()`. Failures are never cached. Only PUBLIC data belongs here: the key must not contain
 * anything about the student.
 */
export async function cached<T>(provider: string, key: string, ttlSeconds: number, load: () => Promise<T>, options: CacheOptions = {}): Promise<T> {
  const now = (options.now ?? Date.now)();
  const hit = memory.get(key);
  if (hit && hit.expires > now) {
    record(provider, 'cache');
    return hit.value as T;
  }
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const work = (async () => {
    const shared = options.shared !== false && ttlSeconds >= 300 && !!dbConfigFromEnv();
    if (shared) {
      try {
        const row = await rpc<{ value?: unknown } | null>('edu_cache_get', { p_key: key }, undefined, 2000);
        if (row && row.value !== undefined && row.value !== null) {
          remember(key, row.value, Math.min(ttlSeconds, 600), now);
          record(provider, 'cache');
          return row.value as T;
        }
      } catch {
        // The shared cache is a convenience: without it we simply ask the source.
      }
    }
    const value = await load();
    remember(key, value, ttlSeconds, now);
    if (shared) void rpc('edu_cache_put', { p_key: key, p_provider: provider, p_value: value, p_ttl: ttlSeconds }, undefined, 2500).catch(() => undefined);
    return value;
  })();
  inflight.set(key, work);
  try {
    return await work;
  } finally {
    inflight.delete(key);
  }
}

/* ------------------------------------------------------------------ text safety + small readers */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", ndash: '–', mdash: '—', hellip: '…', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };

/**
 * Outside text made safe to show: tags and scripts removed, entities decoded, control characters dropped, length capped.
 * The app renders plain text only (never HTML), so this is the whole of the XSS defence for third-party content.
 */
export function plain(value: unknown, max = 600): string {
  if (typeof value !== 'string') return typeof value === 'number' ? String(value) : '';
  const text = value
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z]+[0-9]*);/gi, (whole, name: string) => {
      const lower = name.toLowerCase();
      if (lower in ENTITIES) return ENTITIES[lower];
      if (lower.startsWith('#')) {
        const code = lower[1] === 'x' ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
        return Number.isFinite(code) && code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : ' ';
      }
      return whole;
    })
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** An https address on one of the hosts we expect, or null. Stops a source handing the app a `javascript:` or odd link. */
export function link(value: unknown, hosts?: readonly string[]): string | null {
  if (typeof value !== 'string' || value.length > 600) return null;
  let url: URL;
  try {
    url = new URL(value.startsWith('//') ? `https:${value}` : value.replace(/^http:\/\//i, 'https://'));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (hosts && !hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))) return null;
  return url.toString();
}

export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
export const list = (v: unknown, max = 8, each = 80): string[] => arr(v).map((x) => plain(x, each)).filter(Boolean).slice(0, max);

/* ------------------------------------------------------------------ reading a request's parameters */

export class Params {
  constructor(private readonly q: URLSearchParams) {}
  /** A required piece of text: trimmed, control characters removed, capped. */
  text(name: string, max = 120, min = 1): string {
    const v = (this.q.get(name) ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (v.length < min || v.length > max) throw new EduError('bad_request', min > 0 && v.length < min ? 'Type something to search for.' : 'That is too long.');
    return v;
  }
  optional(name: string, max = 120): string | undefined {
    return this.q.get(name) ? this.text(name, max) : undefined;
  }
  oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
    const v = this.q.get(name);
    if (v === null || v === '') return fallback;
    if (!allowed.includes(v as T)) throw new EduError('bad_request');
    return v as T;
  }
  int(name: string, min: number, max: number, fallback: number): number {
    const raw = this.q.get(name);
    if (raw === null || raw === '') return fallback;
    const v = Number(raw);
    if (!Number.isInteger(v) || v < min || v > max) throw new EduError('bad_request');
    return v;
  }
  optionalInt(name: string, min: number, max: number): number | undefined {
    return this.q.get(name) ? this.int(name, min, max, min) : undefined;
  }
  float(name: string, min: number, max: number): number {
    const v = Number(this.q.get(name));
    if (this.q.get(name) === null || !Number.isFinite(v) || v < min || v > max) throw new EduError('bad_request');
    return v;
  }
}

/** One thing a provider can do. `key` parts must describe the request only (never the student), since answers are shared. */
export interface Op<P = unknown> {
  /** Seconds the answer may be reused. 0 = never cached. */
  ttl: number;
  params: (q: Params) => P;
  run: (p: P, env: Record<string, string | undefined>) => Promise<unknown>;
}

export const op = <P>(o: Op<P>): Op<P> => o;

export const HOUR = 3600;
export const DAY = 86400;
export const qs = (params: Record<string, string | number | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
