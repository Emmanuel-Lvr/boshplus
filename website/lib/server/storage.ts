import 'server-only';

import type { SignupKind } from '@/lib/validate';

/**
 * Where the website's forms are stored. With SUPABASE_URL and a secret key set, rows go to the app's Supabase project
 * through the functions in supabase/migrations/0012_website.sql (at the repo root). Without them, a stub keeps them in
 * memory so local development works; nothing is persisted. A production server without them refuses instead, so the
 * site never tells someone "you're on the list" when nothing was saved.
 */
export interface Storage {
  addSignup(kind: SignupKind, email: string): Promise<void>;
  addMessage(msg: { name: string; email: string; message: string }): Promise<void>;
  recordDonation(d: {
    providerId: string;
    amount: number;
    currency: string;
    frequency: 'once' | 'monthly';
    wallName: string | null;
  }): Promise<void>;
}

class MemoryStorage implements Storage {
  signups: { kind: SignupKind; email: string; at: string }[] = [];
  messages: { name: string; email: string; message: string; at: string }[] = [];
  donations: { providerId: string; amount: number; currency: string; frequency: string; wallName: string | null; at: string }[] = [];
  async addSignup(kind: SignupKind, email: string) {
    if (!this.signups.some((s) => s.kind === kind && s.email === email)) this.signups.push({ kind, email, at: new Date().toISOString() });
    console.info(`[storage:memory] ${kind} signup stored (${this.signups.length} in memory)`);
  }
  async addMessage(msg: { name: string; email: string; message: string }) {
    this.messages.push({ ...msg, at: new Date().toISOString() });
    console.info(`[storage:memory] contact message stored (${this.messages.length} in memory)`);
  }
  async recordDonation(d: Parameters<Storage['recordDonation']>[0]) {
    if (!this.donations.some((x) => x.providerId === d.providerId)) this.donations.push({ ...d, at: new Date().toISOString() });
    console.info('[storage:memory] donation recorded');
  }
}

class SupabaseStorage implements Storage {
  constructor(
    private url: string,
    private key: string,
  ) {}
  /** Calls a Postgres function (`POST /rest/v1/rpc/<name>`), the same way the app's server does (src/server/supabase.ts). */
  private async rpc(name: string, args: Record<string, unknown>) {
    // New-style secret keys go in `apikey` only; the older JWT-shaped service_role key is also accepted as a bearer token.
    const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: this.key };
    if (this.key.startsWith('eyJ')) headers.Authorization = `Bearer ${this.key}`;
    const res = await fetch(`${this.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    // The body can name tables and columns: it goes to the server log only.
    if (!res.ok) throw new Error(`Supabase ${name} failed: ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
  }
  async addSignup(kind: SignupKind, email: string) {
    await this.rpc('website_signup', { p_kind: kind, p_email: email });
  }
  async addMessage(msg: { name: string; email: string; message: string }) {
    await this.rpc('website_message', { p_name: msg.name, p_email: msg.email, p_message: msg.message });
  }
  async recordDonation(d: Parameters<Storage['recordDonation']>[0]) {
    await this.rpc('website_donation', {
      p_provider_id: d.providerId,
      p_amount: d.amount,
      p_currency: d.currency,
      p_frequency: d.frequency,
      p_wall_name: d.wallName,
    });
  }
}

class UnconfiguredStorage implements Storage {
  private fail(): never {
    throw new Error('Forms storage is not configured: set SUPABASE_URL and SUPABASE_SECRET_KEY');
  }
  async addSignup() {
    this.fail();
  }
  async addMessage() {
    this.fail();
  }
  async recordDonation() {
    this.fail();
  }
}

/** The Supabase address and secret key, or null. The key only ever travels over HTTPS (plain http only to this machine). */
function supabaseConfig(env = process.env) {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !key) return null;
  if (!/^https:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) return null;
  return { url, key };
}

let instance: Storage | null = null;

export function storage(): Storage {
  if (instance) return instance;
  const config = supabaseConfig();
  if (config) instance = new SupabaseStorage(config.url, config.key);
  else if (process.env.NODE_ENV === 'production' && process.env.WEBSITE_MEMORY_STORAGE !== 'true') instance = new UnconfiguredStorage();
  else instance = new MemoryStorage();
  return instance;
}
