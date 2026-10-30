import { CommunityError } from '@/community/api';
import type { Decision, ReviewItem } from '@/server/moderation';
import { currentToken } from '@/sync/auth';

export type { Decision, ReviewItem };

export interface ModerationApi {
  /** Whether this student is the owner (the server's ADMIN_USER_IDS). Anyone signed in may ask. */
  isAdmin(): Promise<boolean>;
  queue(): Promise<ReviewItem[]>;
  decide(kind: 'post' | 'reply', id: string, action: Decision): Promise<void>;
}

const TIMEOUT_MS = 20_000;

/** The client of our own `/api/moderation` route. `getToken` supplies the signed-in student's session token. */
export function createModerationApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): ModerationApi {
  async function call(method: 'GET' | 'POST', query = '', body?: unknown): Promise<any> {
    const token = await getToken();
    if (!token) throw new CommunityError(401, 'unauthorized', 'Please sign in again.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(`/api/moderation${query}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new CommunityError(0, 'offline', 'Could not reach the server. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: handled below by status.
    }
    if (!response.ok) throw new CommunityError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong. Please try again.');
    return data;
  }

  return {
    async isAdmin() {
      return (await call('GET', '?check=1'))?.admin === true;
    },
    async queue() {
      const data = await call('GET');
      return Array.isArray(data?.items) ? data.items : [];
    },
    async decide(kind, id, action) {
      await call('POST', '', { kind, id, action });
    },
  };
}

export const moderationApi: ModerationApi = createModerationApi();
