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
