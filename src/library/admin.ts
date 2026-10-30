import { CommunityError } from '@/community/api';
import type { ProcessingSummary } from '@/server/paper-processing';
import { currentToken } from '@/sync/auth';

export type { ProcessingSummary };

/** The owner's client of /api/papers-admin (paper worker progress and retries). */
export function createPapersAdminApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch) {
  async function call(method: 'GET' | 'POST', body?: unknown): Promise<any> {
    const token = await getToken();
    if (!token) throw new CommunityError(401, 'unauthorized', 'Please sign in again.');
    let response: Response;
    try {
      response = await fetchImpl('/api/papers-admin', {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new CommunityError(0, 'offline', 'Could not reach the server. Check your connection and try again.');
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new CommunityError(response.status, data?.error ?? 'server', data?.message ?? 'Something went wrong. Please try again.');
    return data;
  }
  return {
    summary: (): Promise<ProcessingSummary> => call('GET'),
    retry: async (paperId?: string): Promise<number> => (await call('POST', { action: 'retry', ...(paperId ? { paperId } : {}) }))?.retried ?? 0,
  };
}

export const papersAdminApi = createPapersAdminApi();
