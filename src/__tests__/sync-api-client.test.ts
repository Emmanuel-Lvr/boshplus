import { describe, expect, it, jest } from '@jest/globals';

import { createSyncApi, SyncHttpError } from '@/sync/api';
import { currentToken, onAuthChange, setAuthProvider } from '@/sync/auth';

const respond = (status: number, body: unknown) => ({ status, json: async () => body }) as Response;
const setup = (impl: (url: string, init: RequestInit) => Promise<Response>, token: string | null = 'tok123') => {
  const fetchMock = jest.fn(impl);
  return { fetchMock, api: createSyncApi(async () => token, fetchMock as never) };
};

describe('the sync client', () => {
  it('sends the session token and returns the stored documents', async () => {
    const { api, fetchMock } = setup(async () => respond(200, { docs: { progress: { version: 3, data: { totalXp: 9 } }, odd: { version: 'x' }, bad: null } }));
    expect(await api.fetchAll()).toEqual({ progress: { version: 3, data: { totalXp: 9 } } });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/sync');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'GET', headers: { authorization: 'Bearer tok123' } });
  });

  it('saves a document, and reports a conflict with the stored copy instead of failing', async () => {
    const { api, fetchMock } = setup(async () => respond(200, { version: 2 }));
    expect(await api.put('mistakes', 1, { items: {} })).toEqual({ ok: true, version: 2 });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ key: 'mistakes', baseVersion: 1, data: { items: {} } });

    const stale = setup(async () => respond(409, { error: 'conflict', version: 5, data: { items: { a: 1 } } }));
    expect(await stale.api.put('mistakes', 1, {})).toEqual({ ok: false, version: 5, data: { items: { a: 1 } } });
    const gone = setup(async () => respond(409, { error: 'conflict', version: 0, data: null }));
    expect(await gone.api.put('mistakes', 4, {})).toEqual({ ok: false, version: 0, data: null });
  });

  it('turns every failure into a SyncHttpError that says whether to try again', async () => {
    const cases: [Promise<unknown>, number, boolean][] = [
      [setup(async () => respond(401, { error: 'unauthorized' })).api.fetchAll(), 401, false],
      [setup(async () => respond(503, { error: 'not_configured', message: 'Accounts are not set up' })).api.fetchAll(), 503, true],
      [setup(async () => respond(429, { error: 'rate_limited' })).api.put('profile', 0, {}), 429, true],
      [setup(async () => respond(400, { error: 'bad_request' })).api.put('profile', 0, {}), 400, false],
      [setup(async () => { throw new TypeError('Network request failed'); }).api.fetchAll(), 0, true],
    ];
    for (const [promise, status, retryable] of cases) {
      const error = await promise.catch((e: unknown) => e);
      expect(error).toBeInstanceOf(SyncHttpError);
      expect(error).toMatchObject({ status });
      expect((error as SyncHttpError).retryable).toBe(retryable);
    }
  });

  it('does not call the server at all when there is no token', async () => {
    const { api, fetchMock } = setup(async () => respond(200, {}), null);
    await expect(api.fetchAll()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('removes one document, or the whole account, and reads what the server says', async () => {
    const one = setup(async () => respond(200, { documents: 1 }));
    await one.api.removeDoc('chats');
    expect(one.fetchMock.mock.calls[0][0]).toBe('/api/sync?key=chats');
    expect(one.fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });

    const all = setup(async () => respond(200, { documents: 4, accountDeleted: true }));
    expect(await all.api.deleteAccount()).toEqual({ documents: 4, accountDeleted: true });
    expect(all.fetchMock.mock.calls[0][0]).toBe('/api/sync');
    await expect(setup(async () => respond(503, { error: 'unavailable' })).api.deleteAccount()).rejects.toMatchObject({ status: 503 });
  });
});

describe('the sign-in provider', () => {
  it('gives a token only while someone is signed in, and gives up quickly on a slow one', async () => {
    setAuthProvider(null);
    expect(await currentToken()).toBeNull();
    setAuthProvider({ userId: () => null, getToken: async () => 'tok' });
    expect(await currentToken()).toBeNull();
    setAuthProvider({ userId: () => 'user_1', getToken: async () => 'tok' });
    expect(await currentToken()).toBe('tok');
    setAuthProvider({ userId: () => 'user_1', getToken: () => new Promise(() => {}) });
    expect(await currentToken(20)).toBeNull();
    setAuthProvider({ userId: () => 'user_1', getToken: async () => { throw new Error('x'); } });
    expect(await currentToken()).toBeNull();
    setAuthProvider(null);
  });

  it('tells listeners when someone signs in or out, until they stop listening', () => {
    const seen = jest.fn();
    const stop = onAuthChange(seen);
    setAuthProvider({ userId: () => 'user_1', getToken: async () => 'tok' });
    setAuthProvider(null);
    stop();
    setAuthProvider({ userId: () => 'user_2', getToken: async () => 'tok' });
    expect(seen).toHaveBeenCalledTimes(2);
    setAuthProvider(null);
  });
});
