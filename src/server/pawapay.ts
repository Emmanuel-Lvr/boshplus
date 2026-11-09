/**
 * pawaPay (mobile money: MTN Mobile Money and Orange Money in Cameroon), server side only. Never bundled into the app.
 *
 * Environment:
 *   PAWAPAY_API_TOKEN   the API token from the pawaPay dashboard (sandbox and production have different tokens)
 *   PAWAPAY_ENV         "production" for real money; anything else (or unset) uses the sandbox
 *   PREMIUM_PRICE_XAF   what Premium costs, in francs CFA (whole number). Premium is not on sale while this is unset.
 *   PREMIUM_DAYS        how many days one payment buys (default 30)
 *
 * The flow (docs.pawapay.io, Merchant API v2): our server picks a deposit id and the amount, saves the payment
 * (supabase/migrations/0023_pawapay.sql), then asks pawaPay for the deposit; the student approves it on their phone. Whether
 * it was paid is only ever learnt by asking pawaPay ourselves (GET /v2/deposits/{id}); a callback just makes us ask sooner.
 */

import { rpc, type DbConfig } from './supabase';

export interface PawaPayConfig {
  base: string;
  token: string;
}

export function pawaPayConfigFromEnv(env: Record<string, string | undefined> = process.env): PawaPayConfig | null {
  const token = env.PAWAPAY_API_TOKEN?.trim();
  if (!token) return null;
  return { token, base: env.PAWAPAY_ENV?.trim() === 'production' ? 'https://api.pawapay.io' : 'https://api.sandbox.pawapay.io' };
}

/** The two networks we take, as the student picks them, and pawaPay's code for each. */
export const PROVIDERS = { mtn: 'MTN_MOMO_CMR', orange: 'ORANGE_CMR' } as const;
export type ProviderChoice = keyof typeof PROVIDERS;
export const isProviderChoice = (v: unknown): v is ProviderChoice => v === 'mtn' || v === 'orange';

/**
 * A Cameroon mobile number in the form pawaPay wants (237 then 9 digits, no "+"), or null. Accepts what people type:
 * "6 77 12 34 56", "+237 677123456", "00237677123456". Cameroon mobile numbers start with 6.
 */
export function cameroonMsisdn(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^6\d{8}$/.test(digits)) return `237${digits}`;
  if (/^2376\d{8}$/.test(digits)) return digits;
  return null;
}

/** pawaPay's amount ("2000" or "2000.00") as whole francs, or null when it has a real fraction or is not a number. */
export function wholeAmount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value !== 'string' || !/^\d{1,15}(\.0+)?$/.test(value)) return null;
  return Number(value.split('.')[0]);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isDepositId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

async function call(config: PawaPayConfig, method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; data: any }> {
  const response = await fetch(`${config.base}${path}`, {
    method,
    headers: { authorization: `Bearer ${config.token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  let data: any = null;
  try {
    data = await response.json();
  } catch {
    // Not JSON: treated by status below.
  }
  return { status: response.status, data };
}

export type StartResult = { kind: 'accepted' } | { kind: 'rejected'; reason: string } | { kind: 'unknown' };

/**
 * Asks pawaPay to take `amount` from the phone. "unknown" (a timeout, a 500) is NOT a failure: pawaPay may still have
 * taken the request, so the payment stays open and its status is checked later.
 */
export async function startDeposit(
  config: PawaPayConfig,
  d: { depositId: string; amount: number; currency: string; msisdn: string; provider: string; message: string },
): Promise<StartResult> {
  try {
    const { status, data } = await call(config, 'POST', '/v2/deposits', {
      depositId: d.depositId,
      amount: String(d.amount),
      currency: d.currency,
      payer: { type: 'MMO', accountDetails: { phoneNumber: d.msisdn, provider: d.provider } },
      // Letters, digits and spaces, 4 to 22 characters: it can show on the student's SMS receipt.
      customerMessage: d.message.replace(/[^A-Za-z0-9 ]/g, '').slice(0, 22),
    });
    if (data?.status === 'ACCEPTED' || data?.status === 'DUPLICATE_IGNORED') return { kind: 'accepted' };
    if (data?.status === 'REJECTED') return { kind: 'rejected', reason: String(data?.failureReason?.failureCode ?? 'REJECTED').slice(0, 80) };
    if (status === 401 || status === 403) return { kind: 'rejected', reason: 'AUTHENTICATION_ERROR' };
    return { kind: 'unknown' };
  } catch {
    return { kind: 'unknown' };
  }
}

export type DepositState =
  | { kind: 'completed'; amount: number | null; currency: string }
  | { kind: 'failed'; reason: string }
  | { kind: 'pending' }
  | { kind: 'not_found' }
  | { kind: 'unknown' };

/** pawaPay's own answer about one deposit. */
export async function depositState(config: PawaPayConfig, depositId: string): Promise<DepositState> {
  try {
    const { status, data } = await call(config, 'GET', `/v2/deposits/${depositId}`);
    if (status !== 200) return { kind: 'unknown' };
    if (data?.status === 'NOT_FOUND') return { kind: 'not_found' };
    if (data?.status !== 'FOUND') return { kind: 'unknown' };
    const d = data.data ?? {};
    if (d.status === 'COMPLETED') return { kind: 'completed', amount: wholeAmount(d.amount), currency: String(d.currency ?? '') };
    if (d.status === 'FAILED') return { kind: 'failed', reason: String(d.failureReason?.failureCode ?? 'FAILED').slice(0, 80) };
    // ACCEPTED, PROCESSING, IN_RECONCILIATION: not final yet.
    return { kind: 'pending' };
  } catch {
    return { kind: 'unknown' };
  }
}

/* ------------------------------------------------------------------ our side (the payments table) */

export interface PaymentRow {
  depositId: string;
  purpose: 'premium' | 'donation';
  userId: string | null;
  days: number | null;
  amount: number;
  currency: string;
  status: 'initiated' | 'accepted' | 'completed' | 'failed';
  failure: string | null;
  createdAt: string;
}

export const getPayment = (depositId: string, db?: DbConfig | null) => rpc<PaymentRow | null>('pay_get', { p_deposit_id: depositId }, db);

/** How long a deposit pawaPay has never heard of may stay open (the student may still be on the approval prompt). */
const NOT_FOUND_GRACE_MS = 15 * 60_000;

export type Outcome = { status: 'completed' } | { status: 'failed'; reason: string } | { status: 'pending' };

/**
 * Brings one payment up to date from pawaPay, and gives what was paid for when pawaPay says COMPLETED. Safe to call any
 * number of times, from the student's phone and from the callback at once: the database gives Premium only once, and only
 * for the amount and currency our server asked for.
 */
export async function settlePayment(row: PaymentRow, config: PawaPayConfig, db?: DbConfig | null, now = Date.now()): Promise<Outcome> {
  if (row.status === 'completed') return { status: 'completed' };
  if (row.status === 'failed') return { status: 'failed', reason: row.failure ?? 'FAILED' };
  const state = await depositState(config, row.depositId);
  switch (state.kind) {
    case 'completed': {
      if (state.amount === null) {
        await rpc('pay_mark', { p_deposit_id: row.depositId, p_status: 'failed', p_failure: 'amount_unreadable' }, db);
        return { status: 'failed', reason: 'amount_unreadable' };
      }
      const done = await rpc<{ ok?: boolean; error?: string }>('pay_complete', { p_deposit_id: row.depositId, p_amount: state.amount, p_currency: state.currency }, db);
      return done?.ok ? { status: 'completed' } : { status: 'failed', reason: done?.error ?? 'unknown' };
    }
    case 'failed':
      await rpc('pay_mark', { p_deposit_id: row.depositId, p_status: 'failed', p_failure: state.reason }, db);
      return { status: 'failed', reason: state.reason };
    case 'not_found':
      if (now - Date.parse(row.createdAt) > NOT_FOUND_GRACE_MS) {
        await rpc('pay_mark', { p_deposit_id: row.depositId, p_status: 'failed', p_failure: 'NOT_FOUND' }, db);
        return { status: 'failed', reason: 'NOT_FOUND' };
      }
      return { status: 'pending' };
    default:
      return { status: 'pending' };
  }
}

/** Premium's price and length, from the environment. Null while Premium is not on sale (no price set). */
export function premiumOffer(env: Record<string, string | undefined> = process.env): { amount: number; currency: 'XAF'; days: number } | null {
  const amount = Number(env.PREMIUM_PRICE_XAF);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const days = Number(env.PREMIUM_DAYS ?? 30);
  return { amount, currency: 'XAF', days: Number.isSafeInteger(days) && days >= 1 && days <= 3660 ? days : 30 };
}

/** Account deletion: the student's payment rows. */
export const erasePayments = (userId: string, db?: DbConfig | null) => rpc<number>('pay_delete_user', { p_user: userId }, db);
