import { currentToken } from '@/sync/auth';

/** The client of our own `/api/push` route: which phones get alerts for the signed-in student. */
export interface PushApi {
  register(token: string, platform: 'ios' | 'android', language: 'en' | 'fr'): Promise<void>;
  unregister(token: string): Promise<void>;
}

export function createPushApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): PushApi {
  async function send(body: Record<string, unknown>): Promise<void> {
    const token = await getToken();
    if (!token) throw new Error('not signed in');
    const response = await fetchImpl('/api/push', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`push ${response.status}`);
  }
  return {
    register: (token, platform, language) => send({ action: 'register', token, platform, language }),
    unregister: (token) => send({ action: 'unregister', token }),
  };
}

export const pushApi: PushApi = createPushApi();
