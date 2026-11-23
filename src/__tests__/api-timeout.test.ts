import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { POST_TIMEOUT_MS, postJson } from '@/lib/api';

jest.mock('@/sync/auth', () => ({ currentToken: async () => null }));

const realFetch = globalThis.fetch;

describe('postJson', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    globalThis.fetch = realFetch;
  });

  it('gives up on a server that never answers, so a screen is not left waiting for ever', async () => {
    let seen: AbortSignal | undefined;
    globalThis.fetch = jest.fn((_url: unknown, init?: RequestInit) => {
      seen = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    }) as unknown as typeof fetch;

    const call = postJson('/api/tutor', { hello: 1 });
    const settled = call.then(
      () => 'answered',
      () => 'gave up',
    );
    await jest.advanceTimersByTimeAsync(POST_TIMEOUT_MS - 1000);
    expect(seen?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(2000);
    expect(seen?.aborted).toBe(true);
    await expect(settled).resolves.toBe('gave up');
  });

  it('leaves a normal answer alone', async () => {
    globalThis.fetch = jest.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch;
    const response = await postJson('/api/tutor', {});
    expect(response.status).toBe(200);
    expect(POST_TIMEOUT_MS).toBeGreaterThanOrEqual(120_000);
  });
});
