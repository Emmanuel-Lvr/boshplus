import Constants from 'expo-constants';

import { currentToken } from '@/sync/auth';
import { appStorage } from '@/store/storage';

const KEY = 'boshplus-client-id';
let cached: string | null = null;

/** A random id for this install, sent with AI requests so the server can apply per-device limits. Not a login. */
async function clientId(): Promise<string> {
  if (cached) return cached;
  try {
    const stored = await appStorage.getItem(KEY);
    if (typeof stored === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(stored)) return (cached = stored);
  } catch {
    // Storage unavailable: use an id that lasts until the app closes.
  }
  const id = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('-');
  cached = id;
  try {
    await appStorage.setItem(KEY, id);
  } catch {
    // Not persisted: a new id next launch is acceptable.
  }
  return id;
}

/**
 * `fetch` for our own API routes: JSON POST with the install id attached, and, when a student is signed in, their session
 * token, so the server counts the limits per account instead of per phone. Relative paths resolve against the server origin.
 */
export async function postJson(path: string, body: unknown): Promise<Response> {
  const [id, token] = await Promise.all([clientId(), currentToken()]);
  return fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bosh-client': id, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

/**
 * The full address of one of our API routes. The global `fetch` resolves relative paths against the server by itself;
 * `expo/fetch` (used to read a response as it streams) needs the address spelled out: the page's own origin on the web,
 * the Metro dev server while developing, and the deployed server (app.json, expo-router origin) in a store build.
 */
export function serverUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const origin =
    (globalThis as { location?: { origin?: string } }).location?.origin ||
    (Constants.expoConfig?.hostUri ? `http://${Constants.expoConfig.hostUri}` : '') ||
    ((Constants.expoConfig?.extra as { router?: { origin?: string } } | undefined)?.router?.origin ?? '');
  return `${origin.replace(/\/+$/, '')}${path}`;
}

/** The headers `postJson` sends (install id, and the session token when signed in), for requests made another way. */
export async function apiHeaders(): Promise<Record<string, string>> {
  const [id, token] = await Promise.all([clientId(), currentToken()]);
  return { 'content-type': 'application/json', 'x-bosh-client': id, ...(token ? { authorization: `Bearer ${token}` } : {}) };
}
