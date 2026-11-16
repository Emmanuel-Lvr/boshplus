import { beforeEach, expect, jest, test } from '@jest/globals';

import { EduClientError, clearEduMemory, eduGet, eduPath, isAbort } from '../client';

jest.mock('@/lib/api', () => ({ serverUrl: (path: string) => `https://server.test${path}`, apiHeaders: async () => ({}) }));

const answer = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;
const fetchMock = jest.fn<(...args: any[]) => any>();

beforeEach(() => {
  clearEduMemory();
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

test('the address is the same whatever order the parameters come in, and empty ones are left out', () => {
  expect(eduPath('wikipedia.search', { q: 'cell biology', lang: 'en', page: undefined, x: '' })).toBe('/api/edu?op=wikipedia.search&lang=en&q=cell%20biology');
  expect(eduPath('a.b', { b: 1, a: 2 })).toBe(eduPath('a.b', { a: 2, b: 1 }));
});

test('two screens asking the same thing share one request, and the answer is remembered', async () => {
  let release: (value: Response) => void = () => undefined;
  fetchMock.mockReturnValue(new Promise<Response>((resolve) => (release = resolve)));
  const first = eduGet('dictionary.define', { word: 'cell' });
  const second = eduGet('dictionary.define', { word: 'cell' });
  await Promise.resolve();
  await Promise.resolve();
  release(answer({ data: { word: 'cell' }, source: { name: 'Free Dictionary API', url: 'https://dictionaryapi.dev', licence: 'CC BY-SA 3.0' } }));
  expect((await first).data).toEqual({ word: 'cell' });
  expect((await second).source.name).toBe('Free Dictionary API');
  await eduGet('dictionary.define', { word: 'cell' });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await eduGet('dictionary.define', { word: 'cell' }, { fresh: true });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('the server\'s own error code and message reach the screen', async () => {
  fetchMock.mockResolvedValue(answer({ error: 'disabled', message: 'This source is switched off.' }, 503));
  await expect(eduGet('usgs.quakes')).rejects.toMatchObject({ code: 'disabled', message: 'This source is switched off.', status: 503 });
  fetchMock.mockResolvedValue(answer(null, 429));
  await expect(eduGet('usgs.quakes', { area: 'africa' })).rejects.toMatchObject({ code: 'rate_limited' });
});

test('an answer without data is a failure, never shown as a result', async () => {
  fetchMock.mockResolvedValue(answer({ hello: 'world' }));
  await expect(eduGet('gbif.search', { q: 'lion' })).rejects.toBeInstanceOf(EduClientError);
});

test('no internet is reported as offline', async () => {
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  await expect(eduGet('worldBank.countries')).rejects.toMatchObject({ code: 'offline' });
});

test('leaving the screen cancels the request when nobody else is waiting', async () => {
  let seen: AbortSignal | undefined;
  fetchMock.mockImplementation((_url: string, init: RequestInit) => {
    seen = init.signal as AbortSignal;
    return new Promise(() => undefined);
  });
  const controller = new AbortController();
  const waiting = eduGet('wikipedia.search', { q: 'volcano' }, { signal: controller.signal });
  await Promise.resolve();
  await Promise.resolve();
  controller.abort();
  expect(isAbort(await waiting.catch((e: unknown) => e))).toBe(true);
  expect(seen?.aborted).toBe(true);
});

test('one screen leaving does not cancel it for another still waiting', async () => {
  let seen: AbortSignal | undefined;
  let release: (value: Response) => void = () => undefined;
  fetchMock.mockImplementation((_url: string, init: RequestInit) => {
    seen = init.signal as AbortSignal;
    return new Promise<Response>((resolve) => (release = resolve));
  });
  const a = new AbortController();
  const b = new AbortController();
  const first = eduGet('wikipedia.search', { q: 'river' }, { signal: a.signal });
  const second = eduGet('wikipedia.search', { q: 'river' }, { signal: b.signal });
  await Promise.resolve();
  await Promise.resolve();
  a.abort();
  expect(isAbort(await first.catch((e: unknown) => e))).toBe(true);
  expect(seen?.aborted).toBe(false);
  release(answer({ data: [1], source: { name: 'Wikipedia', url: '', licence: '' } }));
  expect((await second).data).toEqual([1]);
});

test('a request already cancelled is never sent', async () => {
  const controller = new AbortController();
  controller.abort();
  expect(isAbort(await eduGet('wikipedia.search', { q: 'x' }, { signal: controller.signal }).catch((e: unknown) => e))).toBe(true);
  expect(fetchMock).not.toHaveBeenCalled();
});
