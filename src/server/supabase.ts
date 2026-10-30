/**
 * A tiny client for our own Supabase database, used only by server code (never bundled into the app).
 *
 * We call Postgres functions through Supabase's REST interface (`POST /rest/v1/rpc/<function>`): the logic lives in SQL
 * (supabase/migrations) where it is tested against a real Postgres, and this file only carries the request.
 *
 * Environment:
 *   SUPABASE_URL          the project address, e.g. https://abcd1234.supabase.co
 *   SUPABASE_SECRET_KEY   the secret key (sb_secret_...) or the legacy service_role key. NEVER put it in the app.
 */

export interface DbConfig {
  url: string;
  key: string;
}

/** What went wrong, with the HTTP status the route should answer with. */
export class DbError extends Error {
  constructor(
    readonly code: 'not_configured' | 'unavailable' | 'rejected',
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function dbConfigFromEnv(env: Record<string, string | undefined> = process.env): DbConfig | null {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !key) return null;
  // The secret key must only ever travel over HTTPS (plain http is allowed for a database on this very machine).
  if (!/^https:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) return null;
  return { url, key };
}

/** Calls a Postgres function and returns what it returns. */
export async function rpc<T>(name: string, args: Record<string, unknown>, config: DbConfig | null = dbConfigFromEnv(), timeoutMs = 8000): Promise<T> {
  if (!config) throw new DbError('not_configured', 'The database is not set up on the server.', 503);
  // New-style secret keys go in `apikey` only; the older JWT-shaped service_role key is also accepted as a bearer token.
  const headers: Record<string, string> = { 'content-type': 'application/json', apikey: config.key };
  if (config.key.startsWith('eyJ')) headers.authorization = `Bearer ${config.key}`;

  let response: Response;
  try {
    response = await fetch(`${config.url}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new DbError('unavailable', 'The database could not be reached.', 503);
  }
  if (!response.ok) {
    // The body can name tables and columns: it goes to the server log, never to the student.
    console.error(`[db] ${name} failed with ${response.status}:`, (await response.text().catch(() => '')).slice(0, 300));
    throw new DbError(response.status >= 500 ? 'unavailable' : 'rejected', 'The database could not save that.', response.status >= 500 ? 503 : 400);
  }
  return (await response.json()) as T;
}
