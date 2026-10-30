import type { Doc, DocKey, PutOutcome, RemoteDoc, SyncApi } from './engine';

/** A failed call to /api/sync. `status` 0 means the network itself failed (offline, timed out). */
export class SyncHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }

  /** Worth trying again later: no connection, the server is busy or down, or we were told to slow down. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export interface AccountApi extends SyncApi {
  /** Removes one document from the account (for example the chat backup, when the student turns it off). */
  removeDoc(key: DocKey): Promise<void>;
  /** Removes everything of the student's from the account, and the login itself when the server is able to. */
  deleteAccount(): Promise<{ documents: number; accountDeleted: boolean }>;
}

const TIMEOUT_MS = 20_000;

/** The client of our own `/api/sync` route. `getToken` supplies a fresh Clerk session token for every call. */
export function createSyncApi(getToken: () => Promise<string | null>, fetchImpl: typeof fetch = fetch): AccountApi {
  async function call(method: 'GET' | 'POST' | 'DELETE', query = '', body?: unknown): Promise<{ status: number; data: any }> {
    const token = await getToken();
    if (!token) throw new SyncHttpError(401, 'unauthorized', 'Please sign in again.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(`/api/sync${query}`, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new SyncHttpError(0, 'offline', 'The server could not be reached.');
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // Not JSON: handled below by status.
    }
    return { status: response.status, data };
  }

  const fail = (status: number, data: any): never => {
    throw new SyncHttpError(status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong.');
  };

  return {
    async fetchAll() {
      const { status, data } = await call('GET');
      if (status !== 200 || !data || typeof data.docs !== 'object') return fail(status, data);
      const docs: Partial<Record<DocKey, RemoteDoc>> = {};
      for (const [key, doc] of Object.entries(data.docs as Record<string, { version?: unknown; data?: unknown }>)) {
        if (typeof doc?.version === 'number' && doc.data && typeof doc.data === 'object') docs[key as DocKey] = { version: doc.version, data: doc.data as Doc };
      }
      return docs;
    },

    async put(key, baseVersion, doc): Promise<PutOutcome> {
      const { status, data } = await call('POST', '', { key, baseVersion, data: doc });
      if (status === 200 && typeof data?.version === 'number') return { ok: true, version: data.version };
      if (status === 409 && typeof data?.version === 'number') return { ok: false, version: data.version, data: data.data && typeof data.data === 'object' ? (data.data as Doc) : null };
      return fail(status, data);
    },

    async removeDoc(key) {
      const { status, data } = await call('DELETE', `?key=${encodeURIComponent(key)}`);
      if (status !== 200) fail(status, data);
    },

    async deleteAccount() {
      const { status, data } = await call('DELETE');
      if (status !== 200) return fail(status, data);
      return { documents: Number(data?.documents) || 0, accountDeleted: data?.accountDeleted === true };
    },
  };
}
