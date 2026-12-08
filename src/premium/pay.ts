import { CommunityError } from '@/community/api';
import type { Entitlement } from '@/server/entitlement';
import { currentToken } from '@/sync/auth';

/** What Premium costs, as our server says (never decided on the phone). */
export type PremiumOffer = { available: false } | { available: true; amount: number; currency: string; days: number };

export type PayStatus = { status: 'pending' } | { status: 'completed'; premium: Entitlement | null } | { status: 'failed'; reason: string };

export interface PayApi {
  offer(): Promise<PremiumOffer>;
  start(phone: string, provider: 'mtn' | 'orange'): Promise<{ depositId: string }>;
  check(depositId: string): Promise<PayStatus>;
}

const TIMEOUT_MS = 20_000;

/** The client of our own `/api/pay` route (mobile money through pawaPay). */
export function createPayApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): PayApi {
  async function request(path: string, init: RequestInit = {}): Promise<any> {
    const token = await getToken();
    if (!token) throw new CommunityError(401, 'unauthorized', 'Please sign in again.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(path, {
        ...init,
        headers: { authorization: `Bearer ${token}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
        signal: controller.signal,
      });
    } catch {
      throw new CommunityError(0, 'offline', 'Could not reach the server.');
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: handled below.
    }
    if (!response.ok) {
      throw new CommunityError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong.');
    }
    return data;
  }

  return {
    async offer() {
      const data = await request('/api/pay');
      if (data?.available === true && Number.isFinite(data.amount) && Number.isFinite(data.days)) {
        return { available: true, amount: data.amount, currency: String(data.currency ?? 'XAF'), days: data.days };
      }
      return { available: false };
    },
    async start(phone, provider) {
      const data = await request('/api/pay', { method: 'POST', body: JSON.stringify({ phone, provider }) });
      if (typeof data?.depositId !== 'string') throw new CommunityError(500, 'server', 'Something went wrong.');
      return { depositId: data.depositId };
    },
    async check(depositId) {
      const data = await request(`/api/pay?id=${encodeURIComponent(depositId)}`);
      if (data?.status === 'completed') return { status: 'completed', premium: data.premium ?? null };
      if (data?.status === 'failed') return { status: 'failed', reason: String(data.reason ?? 'FAILED') };
      return { status: 'pending' };
    },
  };
}

export const payApi: PayApi = createPayApi();

/** A friendly reason for pawaPay's failure codes (i18n keys). */
export function failureKey(reason: string): string {
  switch (reason) {
    case 'INSUFFICIENT_BALANCE':
      return 'pay.fail.balance';
    case 'PAYMENT_NOT_APPROVED':
    case 'NOT_FOUND':
      return 'pay.fail.notApproved';
    case 'PAYER_NOT_FOUND':
    case 'INVALID_PHONE_NUMBER':
      return 'pay.fail.number';
    case 'PAYER_LIMIT_REACHED':
    case 'WALLET_LIMIT_REACHED':
    case 'AMOUNT_OUT_OF_BOUNDS':
      return 'pay.fail.limit';
    case 'PROVIDER_TEMPORARILY_UNAVAILABLE':
      return 'pay.fail.provider';
    // pawaPay took a payment we could not match: a person must look at it.
    case 'mismatch':
    case 'amount_mismatch':
    case 'amount_unreadable':
      return 'pay.fail.contact';
    default:
      return 'pay.fail.other';
  }
}
