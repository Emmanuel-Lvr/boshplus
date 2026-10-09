import { CommunityError } from '@/community/api';
import type { Entitlement } from '@/server/entitlement';
import { currentToken } from '@/sync/auth';

export type { Entitlement };

export interface PremiumApi {
  get(): Promise<Entitlement>;
}

const TIMEOUT_MS = 15_000;

/** The client of our own `/api/premium` route. `getToken` supplies the signed-in student's session token. */
export function createPremiumApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): PremiumApi {
  return {
    async get() {
      const token = await getToken();
      if (!token) throw new CommunityError(401, 'unauthorized', 'Please sign in again.');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetchImpl('/api/premium', { headers: { authorization: `Bearer ${token}` }, signal: controller.signal });
      } catch {
        throw new CommunityError(0, 'offline', 'Could not reach the server.');
      } finally {
        clearTimeout(timer);
      }
      let data: any = null;
      try {
        data = await response.json();
      } catch {
        // Not JSON: handled below by status.
      }
      if (!response.ok || typeof data?.premium !== 'boolean') {
        throw new CommunityError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong.');
      }
      return { premium: data.premium, source: data.source === 'payment' ? 'payment' : data.premium ? 'manual' : null, expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null };
    },
  };
}

export const premiumApi: PremiumApi = createPremiumApi();
