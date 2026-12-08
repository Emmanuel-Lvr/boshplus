/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { mediaUrl, resetKnowledgeCache, retrieve } from '@/server/knowledge/retrieve';

const config = { url: 'https://abcd.supabase.co', key: 'sb_secret_test' };

const row = (id: number, over: Record<string, unknown> = {}) => ({
  chunkId: id,
  documentId: 100 + id,
  source: 'wikipedia',
  lang: 'en',
  title: `Doc ${id}`,
  heading: `Doc ${id}`,
  body: `Unique passage number ${id} about enzymes and how a substrate binds the active site in its own words ${id}.`,
  url: `https://en.wikipedia.org/wiki/Doc_${id}`,
  revision: '42',
  licence: 'CC BY-SA 4.0',
  licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  attribution: `"Doc ${id}", Wikipedia (Wikipedia contributors), licensed under CC BY-SA 4.0`,
  qid: `Q${id}`,
  rank: 0.5 - id * 0.01,
  ...over,
});

type Answer = (name: string, body: Record<string, unknown>) => unknown;
let calls: { name: string; body: Record<string, unknown> }[] = [];
const mockFetch = (answer: Answer) =>
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const name = String(input).split('/rpc/')[1];
    const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push({ name, body });
    const out = answer(name, body);
    if (out instanceof Error) throw out;
    return new Response(JSON.stringify(out), { status: 200 });
  });

beforeEach(() => {
  calls = [];
  resetKnowledgeCache();
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('retrieve', () => {
  it('ranks the app’s lessons and the store together, numbers them and keeps their credits', async () => {
    mockFetch((name) => (name === 'kb_search' ? [row(1), row(2)] : []));
    const r = await retrieve({ query: 'How does an enzyme active site bind a substrate?', lang: 'en', path: 'GCE_AL', subjects: ['al-bio'] }, config);
    expect(r.storeReached).toBe(true);
    expect(r.subject).toBe('biology');
    expect(r.passages.map((p) => p.n)).toEqual(r.passages.map((_, i) => i + 1));
    expect(r.passages.some((p) => p.citation.kind === 'boshplus-lesson')).toBe(true);
    const wiki = r.passages.find((p) => p.citation.kind === 'wikipedia')!;
    expect(wiki.citation).toMatchObject({ licence: 'CC BY-SA 4.0', revision: '42', url: 'https://en.wikipedia.org/wiki/Doc_1' });
    // Searched in the student's language, within the question's subject.
    expect(calls.find((c) => c.name === 'kb_search')?.body).toMatchObject({ p_lang: 'en', p_subjects: ['al-bio'] });
  });

  it('retries without the subject filter when it finds nothing', async () => {
    mockFetch((name, body) => (name === 'kb_search' ? (body.p_subjects ? [] : [row(3)]) : []));
    const r = await retrieve({ query: 'enzymes substrate', lang: 'fr', path: 'GCE_AL', subjects: ['al-bio'] }, config);
    expect(calls.filter((c) => c.name === 'kb_search').map((c) => c.body.p_subjects)).toEqual([['al-bio'], null]);
    expect(r.passages.some((p) => p.citation.title === 'Doc 3')).toBe(true);
  });

  it('drops near-duplicate passages', async () => {
    const same = 'Enzymes are biological catalysts that speed up chemical reactions in cells without being used up themselves.';
    mockFetch((name) => (name === 'kb_search' ? [row(1, { body: same }), row(2, { body: `${same} Indeed.` }), row(3)] : []));
    const r = await retrieve({ query: 'zymology catalysts quickly', lang: 'en', path: 'HND' }, config);
    const texts = r.passages.map((p) => p.text);
    expect(texts.filter((t) => t.startsWith('Enzymes are biological catalysts')).length).toBe(1);
  });

  it('adds the articles’ pictures (our own copies) and facts in the student’s language', async () => {
    mockFetch((name) => {
      if (name === 'kb_search') return [row(1)];
      if (name === 'kb_media_for') return [{ id: 5, fileTitle: 'File:Enzyme.svg', storagePath: 'commons/ab/abc.png', sourceUrl: 'https://commons.wikimedia.org/wiki/File:Enzyme.svg', width: 960, height: 600, licence: 'CC BY-SA 3.0', licenceUrl: null, attribution: 'X, CC BY-SA 3.0, via Wikimedia Commons', description: 'Enzyme diagram' }];
      if (name === 'kb_facts_for') return [{ qid: 'Q1', label_en: 'enzyme', label_fr: 'enzyme', description_en: 'catalyst', description_fr: 'catalyseur', claims: [{ label: 'subclass of', value: 'protein', value_fr: 'protéine' }] }];
      return [];
    });
    const r = await retrieve({ query: 'substrate active site', lang: 'fr', path: 'BTS' }, config);
    expect(r.media[0]).toMatchObject({ title: 'Enzyme', url: 'https://abcd.supabase.co/storage/v1/object/public/kb-media/commons/ab/abc.png', licence: 'CC BY-SA 3.0' });
    expect(r.facts[0]).toEqual({ qid: 'Q1', label: 'enzyme', description: 'catalyseur', claims: [{ property: 'subclass of', value: 'protéine' }] });
  });

  it('remembers an answer, and asks only once for the same question at the same time', async () => {
    mockFetch((name) => (name === 'kb_search' ? [row(1)] : []));
    const q = { query: 'enzyme substrate', lang: 'en' as const, path: 'HND' as const };
    const [a, b] = await Promise.all([retrieve(q, config), retrieve(q, config)]);
    expect(a.passages).toEqual(b.passages);
    const third = await retrieve({ ...q, query: '  Enzyme   SUBSTRATE ' }, config);
    expect(third.cached).toBe(true);
    expect(calls.filter((c) => c.name === 'kb_search')).toHaveLength(1);
  });

  it('still returns the app’s lessons when the store is down, and does not cache that', async () => {
    mockFetch(() => new Error('network'));
    const r = await retrieve({ query: 'How does an enzyme active site bind a substrate?', lang: 'en', path: 'GCE_AL' }, config);
    expect(r.storeReached).toBe(false);
    expect(r.passages.length).toBeGreaterThan(0);
    expect(r.passages.every((p) => p.citation.kind === 'boshplus-lesson')).toBe(true);
    await retrieve({ query: 'How does an enzyme active site bind a substrate?', lang: 'en', path: 'GCE_AL' }, config);
    expect(calls.filter((c) => c.name === 'kb_search').length).toBeGreaterThan(1);
  });

  it('works with no database at all', async () => {
    const r = await retrieve({ query: 'enzyme active site', lang: 'en', path: 'GCE_AL' }, null);
    expect(r.storeReached).toBe(false);
    expect(r.passages.length).toBeGreaterThan(0);
  });

  it('builds picture addresses safely', () => {
    expect(mediaUrl('commons/a b/x#y.png', config)).toBe('https://abcd.supabase.co/storage/v1/object/public/kb-media/commons/a%20b/x%23y.png');
    expect(mediaUrl('x.png', null)).toBeNull();
  });
});
