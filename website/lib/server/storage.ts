import 'server-only';

import type { SignupKind } from '@/lib/validate';

/**
 * Where the website's forms are stored. With SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set, rows go to the
 * tables in supabase/website.sql (the same Supabase project the app uses). Without them, a stub keeps them in
 * memory so local development works; nothing is persisted.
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
  private async insert(table: string, row: Record<string, unknown>, onConflict?: string) {
    const q = onConflict ? `?on_conflict=${onConflict}` : '';
    const res = await fetch(`${this.url}/rest/v1/${table}${q}`, {
      method: 'POST',
      headers: {
        apikey: this.key,
        Authorization: `Bearer ${this.key}`,
        'Content-Type': 'application/json',
        Prefer: onConflict ? 'resolution=ignore-duplicates,return=minimal' : 'return=minimal',
      },
      body: JSON.stringify(row),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Supabase insert into ${table} failed: ${res.status}`);
  }
  addSignup(kind: SignupKind, email: string) {
    return this.insert('website_signups', { kind, email }, 'kind,email');
  }
  addMessage(msg: { name: string; email: string; message: string }) {
    return this.insert('website_messages', msg);
  }
  recordDonation(d: Parameters<Storage['recordDonation']>[0]) {
    return this.insert(
      'website_donations',
      { provider_id: d.providerId, amount: d.amount, currency: d.currency, frequency: d.frequency, wall_name: d.wallName },
      'provider_id',
    );
  }
}

let instance: Storage | null = null;

export function storage(): Storage {
  if (instance) return instance;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  instance = url && key ? new SupabaseStorage(url.replace(/\/$/, ''), key) : new MemoryStorage();
  return instance;
}
