/**
 * Who is signed in, as far as the sync code is concerned. The sign-in provider (Clerk) registers itself here once, so
 * the sync code and the API helper never import it, and everything works (without syncing) when there are no accounts.
 */

export interface AuthProvider {
  /** The signed-in account's id, or null when nobody is signed in. */
  userId: () => string | null;
  /** A current session token to send to our server, or null when there is none. */
  getToken: () => Promise<string | null>;
}

let provider: AuthProvider | null = null;
const listeners = new Set<() => void>();

export function setAuthProvider(next: AuthProvider | null): void {
  provider = next;
  listeners.forEach((l) => l());
}

export const getAuthProvider = (): AuthProvider | null => provider;

/** Called when the provider changes (someone signed in or out). Returns a function that stops listening. */
export function onAuthChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * A token for a request, or null. Never waits long: a slow token must not hold up the student's question, which then
 * simply goes out as an anonymous one (limited per phone instead of per account).
 */
export async function currentToken(timeoutMs = 1500): Promise<string | null> {
  const p = provider;
  if (!p || !p.userId()) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p.getToken(), new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), timeoutMs)))]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
