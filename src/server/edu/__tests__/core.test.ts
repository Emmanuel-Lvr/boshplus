import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import { EduError, Params, cached, link, plain, redact, request, resetEduState, spaced, statsOf, userAgent, within } from '../core';
import { PROVIDERS, missingEnv, providerOf, statusOf } from '../registry';
import { runOp } from '../run';

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(headers), json: async () => body, text: async () => String(body) }) as unknown as Response;
const quiet = { backoffMs: 0 };
const fn = () => jest.fn<(...args: any[]) => any>();

let warn: ReturnType<typeof jest.spyOn>;
beforeEach(() => {
  resetEduState();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('request', () => {
  test('a good answer is returned and counted', async () => {
    const fetchImpl = fn().mockResolvedValue(reply({ a: 1 }));
    await expect(request('https://x.test/a', { provider: 't1', fetchImpl, ...quiet })).resolves.toEqual({ a: 1 });
    expect(statsOf('t1')).toMatchObject({ requests: 1, ok: 1, errors: 0 });
    expect((fetchImpl.mock.calls[0][1] as { headers: Record<string, string> }).headers['user-agent']).toContain('BoshPlus');
  });
  test('a 5xx is tried again, then succeeds', async () => {
    const fetchImpl = fn().mockResolvedValueOnce(reply('', 503)).mockResolvedValueOnce(reply({ ok: true }));
    await expect(request('https://x.test/a', { provider: 't2', fetchImpl, ...quiet })).resolves.toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  test('gives up after the retries and says why', async () => {
    const fetchImpl = fn().mockResolvedValue(reply('', 500));
    await expect(request('https://x.test/a', { provider: 't3', fetchImpl, retries: 2, ...quiet })).rejects.toMatchObject({ code: 'upstream' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(statsOf('t3')).toMatchObject({ errors: 1, lastError: 'upstream 500' });
  });
  test('429 is reported as rate limited', async () => {
    const fetchImpl = fn().mockResolvedValue(reply('', 429, { 'retry-after': '0' }));
    await expect(request('https://x.test/a', { provider: 't4', fetchImpl, retries: 1, ...quiet })).rejects.toMatchObject({ code: 'rate_limited' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(statsOf('t4').rateLimited).toBe(1);
  });
  test('a 404 or a refusal is not retried', async () => {
    const notFound = fn().mockResolvedValue(reply('', 404));
    await expect(request('https://x.test/a', { provider: 't5', fetchImpl: notFound, ...quiet })).rejects.toMatchObject({ code: 'not_found' });
    expect(notFound).toHaveBeenCalledTimes(1);
    const refused = fn().mockResolvedValue(reply('', 403));
    await expect(request('https://x.test/a', { provider: 't5', fetchImpl: refused, ...quiet })).rejects.toMatchObject({ code: 'not_configured' });
    expect(refused).toHaveBeenCalledTimes(1);
  });
  test('"no such word" can be an answer rather than a failure', async () => {
    const fetchImpl = fn().mockResolvedValue(reply('', 404));
    await expect(request('https://x.test/a', { provider: 't6', fetchImpl, emptyOn: [404], ...quiet })).resolves.toBeNull();
  });
  test('an answer that is not JSON is a bad response', async () => {
    const broken = { ok: true, status: 200, headers: new Headers(), json: async () => { throw new SyntaxError('x'); } } as unknown as Response;
    await expect(request('https://x.test/a', { provider: 't7', fetchImpl: fn().mockResolvedValue(broken), ...quiet })).rejects.toMatchObject({ code: 'bad_response' });
  });
  test('network trouble is retried; a timeout is named', async () => {
    const fetchImpl = fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(reply({ a: 1 }));
    await expect(request('https://x.test/a', { provider: 't8', fetchImpl, ...quiet })).resolves.toEqual({ a: 1 });
    const slow = fn().mockRejectedValue(Object.assign(new Error('t'), { name: 'TimeoutError' }));
    await expect(request('https://x.test/a', { provider: 't8', fetchImpl: slow, retries: 0, ...quiet })).rejects.toMatchObject({ code: 'timeout' });
  });
  test('keys never reach the log', async () => {
    expect(redact('https://x.test/a?q=1&api_key=SECRET&b=2')).toBe('https://x.test/a?q=1&api_key=***&b=2');
        await expect(request('https://x.test/a?apikey=SECRET', { provider: 't9', fetchImpl: fn().mockResolvedValue(reply('', 400)), ...quiet })).rejects.toBeInstanceOf(EduError);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('SECRET');
  });
  test('the contact address is sent only when it is a real one', () => {
    expect(userAgent({ EDU_CONTACT_EMAIL: 'owner@example.com' })).toContain('owner@example.com');
    expect(userAgent({ EDU_CONTACT_EMAIL: 'not an email' })).not.toContain('not an email');
    expect(userAgent({})).toMatch(/^BoshPlus\/1\.0 \(https:\/\/[^;]+\)$/);
  });
});

describe('cache, spacing and patience', () => {
  test('the same question is asked of the source once', async () => {
    const load = fn().mockResolvedValue('answer');
    const [a, b] = await Promise.all([cached('c1', 'k1', 60, load, { shared: false }), cached('c1', 'k1', 60, load, { shared: false })]);
    expect([a, b]).toEqual(['answer', 'answer']);
    await cached('c1', 'k1', 60, load, { shared: false });
    expect(load).toHaveBeenCalledTimes(1);
    expect(statsOf('c1').cacheHits).toBeGreaterThanOrEqual(1);
  });
  test('a failure is not cached', async () => {
    const load = fn().mockRejectedValueOnce(new EduError('upstream')).mockResolvedValueOnce('fine');
    await expect(cached('c2', 'k2', 60, load, { shared: false })).rejects.toBeInstanceOf(EduError);
    await expect(cached('c2', 'k2', 60, load, { shared: false })).resolves.toBe('fine');
  });
  test('spaced calls run one after another with a gap', async () => {
    const starts: number[] = [];
    const work = async () => {
      starts.push(Date.now());
    };
    await Promise.all([spaced('lane', 60, work), spaced('lane', 60, work)]);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(50);
  });
  test('within gives the fallback when the work is slow, and the work when it is quick', async () => {
    await expect(within(new Promise((resolve) => setTimeout(() => resolve('late'), 80)), 10, () => 'fallback')).resolves.toBe('fallback');
    await expect(within(Promise.resolve('quick'), 50, () => 'fallback')).resolves.toBe('quick');
  });
});

describe('outside text and links are made safe', () => {
  test('tags and scripts are removed', () => {
    expect(plain('<p>Hello <b>world</b></p><script>alert(1)</script>')).toBe('Hello world');
    expect(plain('<img src=x onerror=alert(1)>Fish &amp; chips')).toBe('Fish & chips');
    expect(plain('caf&eacute; &#233; &#x41;')).toBe('café é A');
    expect(plain(null)).toBe('');
    expect(plain('a'.repeat(50), 10)).toHaveLength(10);
  });
  test('only https links on expected hosts pass', () => {
    expect(link('javascript:alert(1)')).toBeNull();
    expect(link('data:text/html,x')).toBeNull();
    expect(link('http://en.wikipedia.org/wiki/Cell')).toBe('https://en.wikipedia.org/wiki/Cell');
    expect(link('//upload.wikimedia.org/a.png', ['wikimedia.org'])).toBe('https://upload.wikimedia.org/a.png');
    expect(link('https://wikimedia.org.evil.com/a.png', ['wikimedia.org'])).toBeNull();
    expect(link(42)).toBeNull();
  });
  test('parameters are validated', () => {
    const p = new Params(new URLSearchParams('q=%20cell%20&page=3&lang=de&n=abc'));
    expect(p.text('q')).toBe('cell');
    expect(p.int('page', 1, 50, 1)).toBe(3);
    expect(p.int('missing', 1, 50, 1)).toBe(1);
    expect(() => p.int('n', 1, 50, 1)).toThrow(EduError);
    expect(() => p.oneOf('lang', ['en', 'fr'] as const, 'en')).toThrow(EduError);
    expect(() => p.text('nothing')).toThrow(EduError);
    expect(() => new Params(new URLSearchParams(`q=${'a'.repeat(200)}`)).text('q')).toThrow(EduError);
  });
});

describe('the list of sources', () => {
  test('all twenty asked for are listed, with a licence and documentation', () => {
    const ids = PROVIDERS.map((p) => p.id);
    for (const id of ['wikipedia', 'wikidata', 'commons', 'openLibrary', 'gutendex', 'openAlex', 'crossref', 'arxiv', 'dictionary', 'datamuse', 'mathjs', 'nerdamer', 'openTrivia', 'restCountries', 'frankfurter', 'nagerDate', 'nominatim', 'usgs', 'gbif', 'worldBank']) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PROVIDERS) {
      expect(p.credit.licence.length).toBeGreaterThanOrEqual(3);
      expect(p.docs).toMatch(/^https:\/\//);
    }
  });
  const stats = (over: Partial<ReturnType<typeof statsOf>> = {}) => ({ ...statsOf('fresh-one'), ...over });
  test('status follows what really happened', () => {
    const wiki = providerOf('wikipedia')!;
    expect(statusOf(wiki, true, stats(), {})).toBe('READY');
    expect(statusOf(wiki, false, stats(), {})).toBe('DISABLED');
    expect(statusOf(wiki, true, stats({ lastOkAt: 5 }), {})).toBe('CONNECTED');
    expect(statusOf(wiki, true, stats({ lastOkAt: 5, lastErrorAt: 9 }), {})).toBe('ERROR');
    expect(statusOf(wiki, true, stats({ lastOkAt: 5, lastRateLimitedAt: 1000 }), {}, 2000)).toBe('RATE LIMITED');
    expect(statusOf(wiki, true, stats({ lastOkAt: 5, lastRateLimitedAt: 1000 }), {}, 1000 + 700000)).toBe('CONNECTED');
    expect(statusOf(providerOf('mathjs')!, true, stats(), {})).toBe('BUILT IN');
  });
  test('REST Countries is honestly "not configured" without its key', () => {
    const rest = providerOf('restCountries')!;
    expect(missingEnv(rest, {})).toEqual(['REST_COUNTRIES_API_KEY']);
    expect(statusOf(rest, true, stats(), {})).toBe('NOT CONFIGURED');
  });
});

describe('runOp', () => {
  test('unknown or odd names are refused', async () => {
    for (const name of ['nope.search', 'wikipedia.nope', 'wikipedia', 'wikipedia.search.extra', 'wikipedia.constructor', '__proto__.x', '']) {
      await expect(runOp(name, new URLSearchParams('q=a'))).rejects.toMatchObject({ code: 'bad_request' });
    }
  });
  test('a source without its key is not asked', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(reply({}));
    const rest = providerOf('restCountries')!;
    const first = Object.keys(rest.ops)[0];
    if (first) await expect(runOp(`restCountries.${first}`, new URLSearchParams('q=cameroon&code=CM'), { env: {} })).rejects.toMatchObject({ code: 'not_configured' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('bad parameters are refused before anything is sent', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(reply({}));
    await expect(runOp('wikipedia.search', new URLSearchParams('q='), { env: {} })).rejects.toMatchObject({ code: 'bad_request' });
    await expect(runOp('usgs.quakes', new URLSearchParams('area=mars'), { env: {} })).rejects.toMatchObject({ code: 'bad_request' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
