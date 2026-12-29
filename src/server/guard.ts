/**
 * Abuse and cost protection shared by every AI route (/api/tutor, /api/ocr, /api/transcribe) and by /api/sync.
 *
 * Who is asking, in order of trust:
 *   1. A signed-in student: the app sends the Clerk session token as `Authorization: Bearer ...`; when its signature
 *      checks out (see src/server/auth.ts) the limits count per student, on every device they use.
 *   2. Otherwise the random install id in `x-bosh-client` (see src/lib/api.ts), or failing that the caller's IP. This is
 *      NOT authentication: an install id can be forged. It stops accidents, loops and casual abuse.
 * The global daily budget (AI routes only) caps the worst case.
 *
 * Counters live in memory by default (they reset when the server restarts and are per server instance). Set
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to keep them in Redis so they survive restarts and are shared
 * between instances, which is what a hosted deployment needs.
 */

import { userIdOf } from './auth';

export type AiKind = 'tutor' | 'ocr' | 'transcribe' | 'practice' | 'bank' | 'challenge' | 'speak' | 'sync' | 'forum' | 'forumWrite' | 'room' | 'quizRoom' | 'quizRoomAi' | 'hnd' | 'hndPdf' | 'papers' | 'paperDownload' | 'exam' | 'examWrite' | 'smartscan' | 'smartscanAsk' | 'pay' | 'edu' | 'invite' | 'inviteLookup' | 'mock';

const LIMITS: Record<AiKind, { perMinute: number; perDay: number }> = {
  tutor: { perMinute: 12, perDay: 80 },
  ocr: { perMinute: 8, perDay: 30 },
  transcribe: { perMinute: 10, perDay: 50 },
  // One call writes a set of questions and then checks them: two model requests.
  practice: { perMinute: 4, perDay: 30 },
  // A bank of questions for a lesson or a topic: written and checked in the background, a couple per lesson studied.
  bank: { perMinute: 6, perDay: 80 },
  // One coding challenge: a student asks for one at a time, and the app discards a few that fail its own checks.
  challenge: { perMinute: 6, perDay: 40 },
  // An answer is read aloud a few sentences at a time, so one answer is several requests.
  speak: { perMinute: 24, perDay: 400 },
  // Saving is debounced in the app, a few documents at a time; a phone that has been offline pushes several at once.
  sync: { perMinute: 40, perDay: 2000 },
  // Reading the forum, liking, reporting: no AI involved.
  forum: { perMinute: 90, perDay: 4000 },
  // A new post or reply is read by the safety check first (one model request), so it is limited like the AI features.
  forumWrite: { perMinute: 4, perDay: 40 },
  // A study room is polled every few seconds by each member (the poll is also how a phone says it is here), so it needs room.
  room: { perMinute: 40, perDay: 8000 },
  // A quiz battle is read about once a second during a question (the server keeps the time), so it needs more room still.
  quizRoom: { perMinute: 150, perDay: 30000 },
  // A quiz room whose questions Professor Ollie writes: two model requests per room (see practice).
  quizRoomAi: { perMinute: 3, perDay: 20 },
  // Browsing the HND past-question bank: filter chips and pages of results, no AI.
  hnd: { perMinute: 60, perDay: 3000 },
  // An HND PDF is typeset on our PDF service (CPU and storage, no AI): a few at a time.
  hndPdf: { perMinute: 4, perDay: 40 },
  // Browsing the past-paper library: filter chips, pages of 20, and the "is my copy still current" check. No AI.
  papers: { perMinute: 60, perDay: 3000 },
  // A signed link to download one past-paper PDF (storage, no AI). Enough to fill a phone for exam season, not to copy the library.
  paperDownload: { perMinute: 15, perDay: 200 },
  // An exam attempt: starting, answers saved in batches every few seconds, handing in. No AI.
  exam: { perMinute: 60, perDay: 3000 },
  // One step of writing an exam paper: a batch of questions written, solved again and proof-read (3 model requests, 6 when the
  // shortfall is written again). A 40-question paper is 8 steps.
  examWrite: { perMinute: 8, perDay: 120 },
  // SmartScan: progress polls (every few seconds while a paper is read), question lists, search. No AI on our side; a new
  // scan's AI work happens on the paper worker and has its own daily limits in the database.
  smartscan: { perMinute: 60, perDay: 3000 },
  // Ask AI on one SmartScan question (explain, hints, solve, check an answer): one model request each.
  smartscanAsk: { perMinute: 10, perDay: 60 },
  // Mobile money: starting a payment, then the app asking every few seconds whether it went through. No AI.
  pay: { perMinute: 30, perDay: 600 },
  // The free knowledge sources behind /api/edu (Wikipedia, Open Library and so on). No AI cost; the caps protect THEIR limits.
  edu: { perMinute: 40, perDay: 1500 },
  // A student's invitations: opening the page, a cheer. No AI.
  invite: { perMinute: 30, perDay: 1000 },
  // Trying invite codes: few, because the answer is somebody's first name. A typing mistake or two is all a real student needs.
  inviteLookup: { perMinute: 8, perDay: 40 },
  // Mock Exam Day: the waiting room asks every half minute and answers are saved in small batches. No AI.
  mock: { perMinute: 60, perDay: 4000 },
};

/** Kinds that cost us no AI request, so they do not count towards the global AI budget. */
const FREE_OF_AI: readonly AiKind[] = ['sync', 'forum', 'room', 'quizRoom', 'hnd', 'hndPdf', 'papers', 'paperDownload', 'exam', 'smartscan', 'pay', 'edu', 'invite', 'inviteLookup', 'mock'];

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

/** The identity limits are counted against: the verified student when there is one, otherwise the install id or IP. */
export async function identityFor(request: Request): Promise<string> {
  const user = await userIdOf(request);
  return user ? `u:${user}` : identityOf(request);
}

const tooMany = (message: string, status = 429) => Response.json({ error: 'rate_limited', message }, { status });

/** Returns a ready-made error Response when the caller is over a limit, or null when the request may go ahead. */
export async function guard(request: Request, kind: AiKind): Promise<Response | null> {
  const who = await identityFor(request);
  const limits = LIMITS[kind];
  const minute = Math.floor(Date.now() / 60000);
  const day = new Date().toISOString().slice(0, 10);

  if ((await bump(`m:${kind}:${who}:${minute}`, 90)) > limits.perMinute) {
    return tooMany('Slow down a little. Try again in a minute.');
  }
  if ((await bump(`d:${kind}:${who}:${day}`, 90000)) > limits.perDay) {
    return tooMany('You have reached the daily limit for this feature. It resets tomorrow.');
  }
  // Saving a student's progress or reading the forum costs us almost nothing: it does not count against the AI budget.
  if (!FREE_OF_AI.includes(kind) && (await bump(`g:${day}`, 90000)) > GLOBAL_DAILY_BUDGET) {
    console.warn('[guard] global daily AI budget reached');
    return tooMany('Professor Ollie is very busy today. Please try again tomorrow.', 503);
  }
  return null;
}
