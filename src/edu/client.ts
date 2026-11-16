import { apiHeaders, serverUrl } from '@/lib/api';

import type { SourceCredit } from './types';

/**
 * The app's one way to ask our own server (`/api/edu`) for facts from the free sources. The phone never talks to a source
 * directly: the server holds any keys, caches answers, paces requests and cleans what comes back.
 *
 * Two people (or two parts of a screen) asking the same thing share one request, an answer is remembered for a few minutes,
 * and a request nobody is waiting for any more is cancelled.
 */

export interface EduAnswer<T> {
  data: T;
  source: SourceCredit;
}

export type EduParams = Record<string, string | number | null | undefined>;

export class EduClientError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'EduClientError';
  }
}

const KEEP_MS = 5 * 60 * 1000;
const KEEP_MAX = 80;
const memory = new Map<string, { at: number; value: EduAnswer<unknown> }>();
const flying = new Map<string, { promise: Promise<EduAnswer<unknown>>; controller: AbortController; waiting: number }>();

/** Forget everything remembered (tests, and "try again" after an error). */
export function clearEduMemory(): void {
  memory.clear();
}

export function eduPath(op: string, params: EduParams = {}): string {
  const parts = [`op=${encodeURIComponent(op)}`];
  for (const name of Object.keys(params).sort()) {
    const value = params[name];
    if (value === undefined || value === null || value === '') continue;
    parts.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`);
  }
  return `/api/edu?${parts.join('&')}`;
}

const MESSAGES: Record<string, string> = {
  offline: 'No connection. Check your internet and try again.',
  rate_limited: 'Too many requests just now. Wait a moment and try again.',
};

async function ask(path: string, signal: AbortSignal): Promise<EduAnswer<unknown>> {
  let response: Response;
  try {
    response = await fetch(serverUrl(path), { headers: await apiHeaders(), signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new EduClientError('offline', MESSAGES.offline, 0);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: handled as a failure below.
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  if (!response.ok || !('data' in record)) {
    const code = typeof record.error === 'string' ? record.error : response.status === 429 ? 'rate_limited' : 'upstream';
    const message = typeof record.message === 'string' && record.message ? record.message : (MESSAGES[code] ?? 'This could not be loaded. Try again.');
    throw new EduClientError(code, message, response.status);
  }
  const source = record.source && typeof record.source === 'object' ? (record.source as SourceCredit) : { name: '', url: '', licence: '' };
  return { data: record.data, source };
}

function aborted(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

export function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

/** One question to one source. `fresh` skips what the app remembers (the server may still answer from its own cache). */
export function eduGet<T>(op: string, params: EduParams = {}, options: { signal?: AbortSignal; fresh?: boolean } = {}): Promise<EduAnswer<T>> {
  const path = eduPath(op, params);
  const { signal } = options;
  if (signal?.aborted) return Promise.reject(aborted());
  const kept = memory.get(path);
  if (kept && !options.fresh && Date.now() - kept.at < KEEP_MS) return Promise.resolve(kept.value as EduAnswer<T>);

  let flight = flying.get(path);
  if (!flight) {
    const controller = new AbortController();
    const promise = ask(path, controller.signal).then(
      (value) => {
        flying.delete(path);
        memory.set(path, { at: Date.now(), value });
        if (memory.size > KEEP_MAX) memory.delete(memory.keys().next().value as string);
        return value;
      },
      (error) => {
        flying.delete(path);
        throw error;
      },
    );
    promise.catch(() => undefined);
    flight = { promise, controller, waiting: 0 };
    flying.set(path, flight);
  }
  const mine = flight;
  mine.waiting += 1;
  if (!signal) return mine.promise as Promise<EduAnswer<T>>;

  return new Promise<EduAnswer<T>>((resolve, reject) => {
    const leave = () => {
      mine.waiting -= 1;
      // Nobody is waiting for the answer any more: stop the request itself.
      if (mine.waiting <= 0 && flying.get(path) === mine) {
        flying.delete(path);
        mine.controller.abort();
      }
      reject(aborted());
    };
    signal.addEventListener('abort', leave, { once: true });
    mine.promise.then(
      (value) => {
        signal.removeEventListener('abort', leave);
        resolve(value as EduAnswer<T>);
      },
      (error) => {
        signal.removeEventListener('abort', leave);
        if (!signal.aborted) reject(error);
      },
    );
  });
}
