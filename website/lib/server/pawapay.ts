import 'server-only';

import { en } from '@/content';

import { rpc, supabaseConfig, type SupabaseConfig } from './supabase';

/**
 * pawaPay (MTN Mobile Money, Orange Money), for donations in francs CFA. The same flow as the app's Premium payments
 * (src/server/pawapay.ts at the repo root) and the same database functions (supabase/migrations/0023_pawapay.sql):
 * the row is saved before pawaPay is asked, and a gift is only logged once pawaPay itself says the deposit COMPLETED for
 * the amount our server asked for.
 *
 *   PAWAPAY_API_TOKEN   from the pawaPay dashboard (sandbox and production have different tokens)
 *   PAWAPAY_ENV         "production" for real money; anything else uses the sandbox
 */

export interface PawaPayConfig {
  base: string;
  token: string;
}

export function pawaPayConfig(env = process.env): PawaPayConfig | null {
  const token = env.PAWAPAY_API_TOKEN?.trim();
  if (!token) return null;
  return { token, base: env.PAWAPAY_ENV?.trim() === 'production' ? 'https://api.pawapay.io' : 'https://api.sandbox.pawapay.io' };
}

/** Mobile money donations are open: the public switch is on, and pawaPay and the database are set up. */
export function momoReady() {
  return en.support.momo.live && Boolean(pawaPayConfig()) && Boolean(supabaseConfig());
}

export const PROVIDERS = { mtn: 'MTN_MOMO_CMR', orange: 'ORANGE_CMR' } as const;

/** A Cameroon mobile number as pawaPay wants it (237 + 9 digits starting with 6), or null. */
export function cameroonMsisdn(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^6\d{8}$/.test(digits)) return `237${digits}`;
  if (/^2376\d{8}$/.test(digits)) return digits;
  return null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isDepositId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

function wholeAmount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value !== 'string' || !/^\d{1,15}(\.0+)?$/.test(value)) return null;
  return Number(value.split('.')[0]);
}

async function call(config: PawaPayConfig, method: 'GET' | 'POST', path: string, body?: unknown) {
  const res = await fetch(`${config.base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  // pawaPay's JSON, read field by field below.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = await res.json().catch(() => null);
  return { status: res.status, data };
}

/** "unknown" (timeout, 500) is not a failure: pawaPay may have the request, so the payment stays open. */
export async function startDeposit(
  config: PawaPayConfig,
  d: { depositId: string; amount: number; msisdn: string; provider: string },
): Promise<{ kind: 'accepted' } | { kind: 'rejected'; reason: string } | { kind: 'unknown' }> {
  try {
    const { status, data } = await call(config, 'POST', '/v2/deposits', {
      depositId: d.depositId,
      amount: String(d.amount),
      currency: 'XAF',
      payer: { type: 'MMO', accountDetails: { phoneNumber: d.msisdn, provider: d.provider } },
      customerMessage: 'BoshPlus donation',
    });
    if (data?.status === 'ACCEPTED' || data?.status === 'DUPLICATE_IGNORED') return { kind: 'accepted' };
    if (data?.status === 'REJECTED') return { kind: 'rejected', reason: String(data?.failureReason?.failureCode ?? 'REJECTED').slice(0, 80) };
    if (status === 401 || status === 403) return { kind: 'rejected', reason: 'AUTHENTICATION_ERROR' };
    return { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  }
}

interface PaymentRow {
  depositId: string;
  purpose: 'premium' | 'donation';
  amount: number;
  currency: string;
  status: 'initiated' | 'accepted' | 'completed' | 'failed';
  failure: string | null;
  createdAt: string;
}

export const getPayment = (db: SupabaseConfig, depositId: string) => rpc<PaymentRow | null>(db, 'pay_get', { p_deposit_id: depositId });
export const createPayment = (db: SupabaseConfig, depositId: string, amount: number, provider: string) =>
  rpc<{ ok?: boolean; error?: string }>(db, 'pay_create', { p_deposit_id: depositId, p_purpose: 'donation', p_user: null, p_days: null, p_amount: amount, p_currency: 'XAF', p_provider: provider });
export const markPayment = (db: SupabaseConfig, depositId: string, status: 'accepted' | 'failed', failure?: string) =>
  rpc<boolean>(db, 'pay_mark', { p_deposit_id: depositId, p_status: status, p_failure: failure ?? null });

export type Outcome = { status: 'completed' } | { status: 'failed'; reason: string } | { status: 'pending' };

/**
 * Brings one payment (a donation here, or an app Premium payment when pawaPay's callback lands on this site) up to date
 * by asking pawaPay. pay_complete gives what was paid for once, and only for the amount our server asked for.
 */
export async function settlePayment(db: SupabaseConfig, config: PawaPayConfig, row: PaymentRow, now = Date.now()): Promise<Outcome> {
  if (row.status === 'completed') return { status: 'completed' };
  if (row.status === 'failed') return { status: 'failed', reason: row.failure ?? 'FAILED' };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let state: { status: number; data: any };
  try {
    state = await call(config, 'GET', `/v2/deposits/${row.depositId}`);
  } catch {
    return { status: 'pending' };
  }
  if (state.status !== 200) return { status: 'pending' };
  if (state.data?.status === 'NOT_FOUND') {
    // pawaPay never received it: give the visitor 15 minutes (the approval prompt) before calling it failed.
    if (now - Date.parse(row.createdAt) > 15 * 60_000) {
      await markPayment(db, row.depositId, 'failed', 'NOT_FOUND');
      return { status: 'failed', reason: 'NOT_FOUND' };
    }
    return { status: 'pending' };
  }
  const d = state.data?.data ?? {};
  if (d.status === 'COMPLETED') {
    const amount = wholeAmount(d.amount);
    if (amount === null) {
      await markPayment(db, row.depositId, 'failed', 'amount_unreadable');
      return { status: 'failed', reason: 'amount_unreadable' };
    }
    const done = await rpc<{ ok?: boolean; error?: string }>(db, 'pay_complete', { p_deposit_id: row.depositId, p_amount: amount, p_currency: String(d.currency ?? '') });
    return done?.ok ? { status: 'completed' } : { status: 'failed', reason: done?.error ?? 'unknown' };
  }
  if (d.status === 'FAILED') {
    const reason = String(d.failureReason?.failureCode ?? 'FAILED').slice(0, 80);
    await markPayment(db, row.depositId, 'failed', reason);
    return { status: 'failed', reason };
  }
  return { status: 'pending' };
}
