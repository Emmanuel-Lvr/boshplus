import 'server-only';

import type { SignupKind } from '@/lib/validate';

import { rpc, supabaseConfig, type SupabaseConfig } from './supabase';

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
  constructor(private config: SupabaseConfig) {}
  async addSignup(kind: SignupKind, email: string) {
    await rpc(this.config, 'website_signup', { p_kind: kind, p_email: email });
  }
  async addMessage(msg: { name: string; email: string; message: string }) {
    await rpc(this.config, 'website_message', { p_name: msg.name, p_email: msg.email, p_message: msg.message });
  }
  async recordDonation(d: Parameters<Storage['recordDonation']>[0]) {
    await rpc(this.config, 'website_donation', {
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

let instance: Storage | null = null;

export function storage(): Storage {
  if (instance) return instance;
  const config = supabaseConfig();
  if (config) instance = new SupabaseStorage(config);
  else if (process.env.NODE_ENV === 'production' && process.env.WEBSITE_MEMORY_STORAGE !== 'true') instance = new UnconfiguredStorage();
  else instance = new MemoryStorage();
  return instance;
}
