import 'server-only';

/**
 * The website's line to the app's Supabase project, used only on the server. Like the app's server
 * (src/server/supabase.ts at the repo root), it calls Postgres functions (`POST /rest/v1/rpc/<name>`) whose logic
 * lives in supabase/migrations, and it needs SUPABASE_URL plus the secret key.
 */

export interface SupabaseConfig {
  url: string;
  key: string;
}

/** The Supabase address and secret key, or null. The key only ever travels over HTTPS (plain http only to this machine). */
export function supabaseConfig(env = process.env): SupabaseConfig | null {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !key) return null;
  if (!/^https:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) return null;
  return { url, key };
}

/** Calls a Postgres function and returns what it returns. Throws when it fails (the reason goes to the server log only). */
export async function rpc<T>(config: SupabaseConfig, name: string, args: Record<string, unknown> = {}): Promise<T> {
  // New-style secret keys go in `apikey` only; the older JWT-shaped service_role key is also accepted as a bearer token.
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: config.key };
  if (config.key.startsWith('eyJ')) headers.Authorization = `Bearer ${config.key}`;
  const res = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(args),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  // The body can name tables and columns: it goes to the server log only.
  if (!res.ok) throw new Error(`Supabase ${name} failed: ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  return (await res.json()) as T;
}
