import 'server-only';

import { createHash } from 'node:crypto';

import { rpc, supabaseConfig } from './supabase';

const hits = new Map<string, number[]>();

type Result = { ok: boolean; retryAfter: number };

/**
 * Sliding-window rate limit kept in this server's memory. On its own it is per instance (Vercel runs several), so it
 * is the fallback: `limit()` below uses the shared Supabase table when it is set up.
 */
export function rateLimit(key: string, limit: number, windowMs: number): Result {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return { ok: true, retryAfter: 0 };
}

/** Logged once, so a missing migration doesn't fill the log. */
let warned = false;

/**
 * The limit every form route uses. With Supabase configured, the count lives in one table shared by every server
 * instance (supabase/migrations/0022_website_rate_limit.sql), keyed by a hash so no IP address is stored. If that call
 * fails (migration not run yet, Supabase down), it falls back to the in-memory limit rather than blocking real people.
 */
export async function limit(key: string, max: number, windowMs: number): Promise<Result> {
  const config = supabaseConfig();
  if (!config) return rateLimit(key, max, windowMs);
  try {
    const hashed = createHash('sha256').update(key).digest('hex');
    const wait = await rpc<number>(config, 'website_rate_hit', {
      p_key: hashed,
      p_limit: max,
      p_window_seconds: Math.ceil(windowMs / 1000),
    });
    return wait > 0 ? { ok: false, retryAfter: wait } : { ok: true, retryAfter: 0 };
  } catch (e) {
    if (!warned) {
      warned = true;
      console.warn('[rate-limit] shared limit unavailable, using memory:', e instanceof Error ? e.message : e);
    }
    return rateLimit(key, max, windowMs);
  }
}
