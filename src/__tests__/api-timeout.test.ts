import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { postJson, POST_TIMEOUT_MS } from '@/lib/api';

jest.mock('@/sync/auth', () => ({ currentToken: async () => null }));
jest.mock('@/store/storage', () => ({ appStorage: { getItem: async () => 'install-id-0123456789', setItem: async () => undefined } }));

/** A fetch that never answers until its signal aborts, as on a connection that dropped without the phone noticing. */
const hanging = jest.fn((_url: string, init: { signal: AbortSignal }) => new Promise<Response>((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted')))));

describe('postJson', () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    jest.useFakeTimers();
    hanging.mockClear();
    globalThis.fetch = hanging as unknown as typeof fetch;
  });
  afterEach(() => {
    jest.useRealTimers();
    globalThis.fetch = realFetch;
  });

  it('gives up after its time limit instead of waiting for ever', async () => {
    const result = postJson('/api/ocr', { a: 1 }).then(() => 'answered', () => 'gave up');
    await jest.advanceTimersByTimeAsync(POST_TIMEOUT_MS - 1);
    expect(hanging.mock.calls[0][1].signal.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(2);
    expect(await result).toBe('gave up');
    expect(POST_TIMEOUT_MS).toBeGreaterThanOrEqual(120_000);
  });

  it('takes a shorter limit, and stops when the caller aborts', async () => {
    const quick = postJson('/api/transcribe', {}, { timeoutMs: 5000 }).catch(() => 'gave up');
    await jest.advanceTimersByTimeAsync(5001);
    expect(await quick).toBe('gave up');
    const controller = new AbortController();
    const stopped = postJson('/api/tutor', {}, { signal: controller.signal }).catch(() => 'stopped');
    await jest.advanceTimersByTimeAsync(0);
    controller.abort();
    expect(await stopped).toBe('stopped');
  });

  it('sends the install id and JSON body as before', async () => {
    globalThis.fetch = jest.fn(async () => new Response('{}')) as unknown as typeof fetch;
    await postJson('/api/tutor', { q: 'x' });
    const [url, init] = (globalThis.fetch as unknown as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/tutor');
    expect(init.body).toBe('{"q":"x"}');
    expect((init.headers as Record<string, string>)['x-bosh-client']).toBe('install-id-0123456789');
  });
});
