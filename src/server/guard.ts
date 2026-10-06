/**
 * Abuse and cost protection shared by every AI route (/api/tutor, /api/ocr, /api/transcribe).
 *
 * Who is asking: the app sends a random install id in `x-bosh-client` (see src/lib/api.ts); without it the caller's IP
 * is used. This is NOT authentication: an install id can be forged. It stops accidents, loops and casual abuse, and the
 * global daily budget caps the worst case. When real accounts exist (Clerk), return the user id from `identityOf`.
 *
 * Counters live in memory by default (they reset when the server restarts and are per server instance). Set
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to keep them in Redis so they survive restarts and are shared
 * between instances, which is what a hosted deployment needs.
 */

export type AiKind = 'tutor' | 'ocr' | 'transcribe' | 'practice' | 'speak';

const LIMITS: Record<AiKind, { perMinute: number; perDay: number }> = {
  tutor: { perMinute: 12, perDay: 80 },
  ocr: { perMinute: 8, perDay: 30 },
  transcribe: { perMinute: 10, perDay: 50 },
  // One call writes a set of questions and then checks them: two model requests.
  practice: { perMinute: 4, perDay: 30 },
  // An answer is read aloud a few sentences at a time, so one answer is several requests.
  speak: { perMinute: 24, perDay: 400 },
};

/** Requests allowed across all students per day; keeps a bug or an attack from running up a bill. */
const GLOBAL_DAILY_BUDGET = Number(process.env.AI_DAILY_BUDGET ?? 20000);

const memory = new Map<string, { n: number; expires: number }>();

function bumpMemory(key: string, ttlSeconds: number): number {
  const now = Date.now();
  if (memory.size > 5000) for (const [k, v] of memory) if (v.expires < now) memory.delete(k);
  const hit = memory.get(key);
  if (hit && hit.expires > now) {
    hit.n += 1;
    return hit.n;
  }
  memory.set(key, { n: 1, expires: now + ttlSeconds * 1000 });
  return 1;
}

async function bump(key: string, ttlSeconds: number): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    try {
      const response = await fetch(`${url}/pipeline`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify([['INCR', key], ['EXPIRE', key, ttlSeconds]]),
        signal: AbortSignal.timeout(2500),
      });
      const data = (await response.json()) as { result?: number }[];
      if (typeof data?.[0]?.result === 'number') return data[0].result;
    } catch {
      // Redis unreachable: fall back to this instance's memory rather than blocking students.
    }
  }
  return bumpMemory(key, ttlSeconds);
}

/** The install id the app sent, or the caller's IP. Replace with the signed-in user id once accounts exist. */
export function identityOf(request: Request): string {
  const id = request.headers.get('x-bosh-client');
  if (id && /^[A-Za-z0-9-]{16,64}$/.test(id)) return `c:${id}`;
  return `ip:${(request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim()}`;
}

const tooMany = (message: string, status = 429) => Response.json({ error: 'rate_limited', message }, { status });

/** Returns a ready-made error Response when the caller is over a limit, or null when the request may go ahead. */
export async function guard(request: Request, kind: AiKind): Promise<Response | null> {
  const who = identityOf(request);
  const limits = LIMITS[kind];
  const minute = Math.floor(Date.now() / 60000);
  const day = new Date().toISOString().slice(0, 10);

  if ((await bump(`m:${kind}:${who}:${minute}`, 90)) > limits.perMinute) {
    return tooMany('Slow down a little. Try again in a minute.');
  }
  if ((await bump(`d:${kind}:${who}:${day}`, 90000)) > limits.perDay) {
    return tooMany('You have reached the daily limit for this feature. It resets tomorrow.');
  }
  if ((await bump(`g:${day}`, 90000)) > GLOBAL_DAILY_BUDGET) {
    console.warn('[guard] global daily AI budget reached');
    return tooMany('Professor Ollie is very busy today. Please try again tomorrow.', 503);
  }
  return null;
}
