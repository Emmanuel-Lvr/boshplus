import { DbError, rpc, type DbConfig } from './supabase';

/**
 * Phone alerts, server side. A phone registers its Expo push token here; the database queues an alert when a reply to the
 * student's question or a chosen answer lands (supabase/migrations/0011_push.sql); `flushPush` takes the queue and sends it
 * through Expo's push service. It never throws: an alert that cannot be sent must not fail the forum request it follows.
 */

export const PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Expo's tokens look like ExponentPushToken[abc...] (older ones ExpoPushToken[...]). */
const TOKEN = /^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{10,180}\]$/;
export const isPushToken = (value: unknown): value is string => typeof value === 'string' && value.length <= 200 && TOKEN.test(value);

export type Platform = 'ios' | 'android';
export type PushChange = { action: 'register'; token: string; platform: Platform; language: 'en' | 'fr' } | { action: 'unregister'; token: string };

/** Checks what the app sends to /api/push. */
export function parsePushChange(input: unknown): PushChange | { error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (!isPushToken(b.token)) return { error: 'That phone could not be registered.' };
  if (b.action === 'unregister') return { action: 'unregister', token: b.token };
  if (b.action === 'register') {
    if (b.platform !== 'ios' && b.platform !== 'android') return { error: 'That phone could not be registered.' };
    return { action: 'register', token: b.token, platform: b.platform, language: b.language === 'fr' ? 'fr' : 'en' };
  }
  return { error: 'Invalid request.' };
}

export async function applyPushChange(userId: string, change: PushChange, config?: DbConfig | null): Promise<void> {
  if (change.action === 'register') {
    await rpc<number>('push_register', { p_user: userId, p_token: change.token, p_platform: change.platform, p_language: change.language }, config);
  } else {
    await rpc<number>('push_unregister', { p_user: userId, p_token: change.token }, config);
  }
}

/** Account deletion: the student's phones and waiting alerts. */
export const erasePush = (userId: string, config?: DbConfig | null) => rpc<number>('push_delete_user', { p_user: userId }, config);

/* ------------------------------------------------------------------ the words */

export interface Waiting {
  kind: 'reply' | 'answer' | 'announcement';
  actor: string | null;
  subject: string;
  body: string;
  postId: string | null;
  language: 'en' | 'fr';
  tokens: string[];
}

export interface Message {
  to: string;
  title: string;
  body: string;
  sound: 'default';
  channelId: string;
  data: { postId: string | null; kind: Waiting['kind'] };
}

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

const WORDS = {
  en: { reply: (n: string) => `${n} replied to your question`, answer: (n: string) => `${n} chose your reply as the answer`, someone: 'Someone' },
  fr: { reply: (n: string) => `${n} a répondu à ta question`, answer: (n: string) => `${n} a choisi ta réponse`, someone: "Quelqu'un" },
} as const;

/** One alert as the phone shows it: what happened, and the question or message under it. */
export function toMessages(w: Waiting): Message[] {
  const words = WORDS[w.language] ?? WORDS.en;
  const name = w.actor || words.someone;
  const title = w.kind === 'reply' ? words.reply(name) : w.kind === 'answer' ? words.answer(name) : clip(w.subject, 60);
  const body = w.kind === 'announcement' ? clip(w.body, 140) : clip(w.kind === 'reply' && w.body ? w.body : w.subject, 140);
  return w.tokens.map((to) => ({ to, title, body, sound: 'default', channelId: 'forum', data: { postId: w.postId, kind: w.kind } }));
}

/* ------------------------------------------------------------------ sending */

function toWaiting(raw: any): Waiting | null {
  if (!raw || !['reply', 'answer', 'announcement'].includes(raw.kind) || !Array.isArray(raw.tokens)) return null;
  const tokens = raw.tokens.filter(isPushToken);
  if (tokens.length === 0) return null;
  return {
    kind: raw.kind,
    actor: typeof raw.actor === 'string' ? raw.actor.slice(0, 40) : null,
    subject: typeof raw.subject === 'string' ? raw.subject.slice(0, 140) : '',
    body: typeof raw.body === 'string' ? raw.body.slice(0, 300) : '',
    postId: typeof raw.postId === 'string' ? raw.postId : null,
    language: raw.language === 'fr' ? 'fr' : 'en',
    tokens,
  };
}

/** Expo accepts up to 100 messages a call. */
const BATCH = 100;

/**
 * Sends whatever is waiting. Returns how many alerts it sent. Phones Expo says no longer exist are forgotten. Any failure is
 * logged and swallowed (a database without migration 0011 simply has nothing to send).
 */
export async function flushPush(config?: DbConfig | null, fetchImpl: typeof fetch = fetch): Promise<number> {
  try {
    const raw = await rpc<unknown>('push_take', { p_limit: 50 }, config, 4000);
    const waiting = (Array.isArray(raw) ? raw : []).flatMap((r) => toWaiting(r) ?? []);
    const messages = waiting.flatMap(toMessages);
    if (messages.length === 0) return 0;

    const dead: string[] = [];
    for (let i = 0; i < messages.length; i += BATCH) {
      const batch = messages.slice(i, i + BATCH);
      const response = await fetchImpl(PUSH_URL, {
        method: 'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) {
        console.error('[push] the push service answered', response.status);
        continue;
      }
      const tickets = ((await response.json().catch(() => null)) as { data?: { status?: string; details?: { error?: string } }[] } | null)?.data ?? [];
      tickets.forEach((t, k) => {
        if (t?.status === 'error' && t.details?.error === 'DeviceNotRegistered' && batch[k]) dead.push(batch[k].to);
      });
    }
    if (dead.length > 0) await rpc<number>('push_forget', { p_tokens: dead }, config, 4000);
    return waiting.length;
  } catch (error) {
    if (!(error instanceof DbError)) console.error('[push] could not send:', error instanceof Error ? error.message : error);
    return 0;
  }
}
