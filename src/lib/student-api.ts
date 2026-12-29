import { t } from '@/i18n';
import { currentToken } from '@/sync/auth';

import { apiHeaders } from './api';

/** A failed call to one of our own routes. `status` 0 means the network itself failed. `code` is the server's reason. */
export class StudentApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** The rest of what the server said, for the few refusals that carry more than a reason. */
    readonly data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 15_000;

/**
 * JSON calls to our own server for the signed-in student (the install id goes along: some rules are per phone). `open: true` is for
 * the few questions that may be asked before there is an account.
 */
export function createStudentCall(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch) {
  return async function call<T>(url: string, body?: unknown, options: { open?: boolean } = {}): Promise<T> {
    const token = await getToken();
    if (!token && !options.open) throw new StudentApiError(401, 'unauthorized', t('library.signIn'));
    const base = await apiHeaders();
    const headers: Record<string, string> = { ...base, ...(token ? { authorization: `Bearer ${token}` } : {}) };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    let data: any = null;
    try {
      response = await fetchImpl(url, {
        ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
        headers: body === undefined ? headers : { ...headers, 'content-type': 'application/json' },
        signal: controller.signal,
      });
      data = await response.json().catch(() => null);
    } catch {
      throw new StudentApiError(0, 'offline', t('library.unreachable'));
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok || data === null) {
      throw new StudentApiError(response.ok ? 500 : response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : t('library.wentWrong'), data ?? {});
    }
    return data as T;
  };
}
