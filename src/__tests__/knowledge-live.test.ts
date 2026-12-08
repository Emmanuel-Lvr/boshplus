/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { ownerToken } from '@/app/api/knowledge-admin+api';
import { topicPhrases } from '@/server/knowledge/live';
import type { Passage, RetrieveResult } from '@/server/knowledge/retrieve';
import { pageAttribution, resetWikiCache, toStoreDocument, type WikiPage } from '@/server/knowledge/wiki';
import { storeCovers } from '@/server/lessons/engine';

const page = (over: Partial<WikiPage> = {}): WikiPage => ({
  site: 'en.wikipedia.org',
  pageid: 76054,
  title: 'Osmosis',
  extract: `Osmosis is the movement of water molecules through a membrane. ${'It matters for cells. '.repeat(40)}\n== Mechanism ==\n${'Water moves from dilute to concentrated solutions. '.repeat(20)}\n== References ==\nSome book.`,
  revision: '123',
  qid: 'Q54237',
  frTitle: 'Osmose',
  pictures: [],
  ...over,
});

describe('pages into the knowledge store', () => {
  it('keeps Simple English apart from English Wikipedia and credits each site', () => {
    const en = toStoreDocument(page(), 'ol-bio', 'Osmosis')!;
    const simple = toStoreDocument(page({ site: 'simple.wikipedia.org' }), 'ol-bio', 'Osmosis')!;
    const book = toStoreDocument(page({ site: 'en.wikibooks.org', title: 'School Science/Osmosis' }), 'ol-bio', 'Osmosis')!;
    expect(en.doc).toMatchObject({ source: 'wikipedia', lang: 'en', external_id: '76054', url: 'https://en.wikipedia.org/wiki/Osmosis', qid: 'Q54237', subjects: ['ol-bio'] });
    expect(simple.doc).toMatchObject({ source: 'wikipedia', lang: 'en', external_id: 'simple:76054', url: 'https://simple.wikipedia.org/wiki/Osmosis' });
    expect(book.doc).toMatchObject({ source: 'wikibooks', url: 'https://en.wikibooks.org/wiki/School_Science%2FOsmosis' });
    expect(pageAttribution({ site: 'simple.wikipedia.org', title: 'Osmosis' })).toMatch(/Simple English Wikipedia.*CC BY-SA 4\.0/);
    expect(pageAttribution({ site: 'fr.wikipedia.org', title: 'Osmose' })).toMatch(/Wikipédia/);
    // The references section is left out, and the text is cut into passages.
    expect(en.chunks.some((c) => /Some book/.test(c.body))).toBe(false);
    expect(en.chunks.length).toBeGreaterThan(0);
  });

  it('turns a syllabus line into a few phrases to look up', () => {
    expect(topicPhrases('Microscopy (Lower Sixth)', 'types and uses of microscopes, light vs electron microscope, wet mounts, magnification')).toEqual(['Microscopy', 'types and uses of microscopes', 'light electron microscope', 'wet mounts']);
    expect(topicPhrases('Osmosis', 'uses; examples')).toEqual(['Osmosis']);
  });
});

describe('looking a topic up live', () => {
  const rpc = jest.fn<(name: string, args: Record<string, unknown>) => Promise<unknown>>();
  const realFetch = global.fetch;
  beforeEach(() => {
    jest.resetModules();
    resetWikiCache();
    rpc.mockReset();
    rpc.mockImplementation(async (name) => (name === 'kb_upsert_document' ? { id: 7, changed: true } : true));
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('finds the article, its Simple English twin and facts, saves them, and stays polite', async () => {
    const urls: string[] = [];
    global.fetch = (async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      urls.push(url.toString());
      expect((init?.headers as Record<string, string>)['user-agent']).toMatch(/^BoshPlusKnowledgeBot/);
      const q = url.searchParams;
      if (url.host === 'www.wikidata.org') return Response.json({ entities: { Q54237: { id: 'Q54237', labels: { en: { value: 'osmosis' } }, descriptions: { en: { value: 'movement of solvent' } }, claims: {} } } });
      if (q.get('list') === 'search') return Response.json({ query: { search: url.host.includes('wikibooks') ? [] : [{ title: 'Osmosis' }, { title: 'Osmosis (film)' }] } });
      if (q.get('prop') === 'description|pageprops') return Response.json({ query: { pages: [{ title: 'Osmosis', description: 'movement of water across a membrane' }] } });
      if (q.get('titles') === 'Osmosis') return Response.json({ query: { pages: [{ pageid: 1, title: 'Osmosis', extract: page().extract, lastrevid: 5, pageprops: { wikibase_item: 'Q54237' }, images: [] }] } });
      return Response.json({ query: { pages: [] } });
    }) as typeof fetch;
    jest.doMock('@/server/supabase', () => ({ ...(jest.requireActual('@/server/supabase') as object), rpc }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after jest.doMock
    const { enrichTopic } = require('@/server/knowledge/live') as typeof import('@/server/knowledge/live');
    const result = await enrichTopic({ subjectId: 'ol-bio', topic: 'Osmosis', lang: 'en', path: 'GCE_OL' }, { url: 'https://x.supabase.co', key: 'sb_secret_x' });
    expect(result.documents.map((d) => d.site)).toEqual(['en.wikipedia.org', 'simple.wikipedia.org']);
    expect(result.facts).toBe(1);
    expect(rpc.mock.calls.filter(([name]) => name === 'kb_upsert_document')).toHaveLength(2);
    expect(urls.every((u) => u.includes('maxlag=5'))).toBe(true);
    expect(urls.some((u) => u.includes('(film)'))).toBe(false);
  });
});

describe('when the engine looks a topic up', () => {
  const p = (n: number, heading: string, kind: Passage['citation']['kind'] = 'wikipedia'): Passage => ({ n, id: `kb:${n}`, heading, text: 'x', score: 1, citation: { kind, title: heading, url: null, licence: 'CC BY-SA 4.0', licenceUrl: null, attribution: heading } });
  const found = (passages: Passage[]): RetrieveResult => ({ query: 'q', lang: 'en', subject: null, intent: 'explain', passages, media: [], facts: [], storeReached: true, cached: false });

  it('only writes from the store when it holds enough on the topic itself', () => {
    expect(storeCovers(found([p(1, 'Osmosis'), p(2, 'Water'), p(3, 'Cell'), p(4, 'Membrane')]), 'Osmosis')).toBe(true);
    expect(storeCovers(found([p(1, 'Water'), p(2, 'Cell'), p(3, 'Membrane'), p(4, 'Solution')]), 'Osmosis')).toBe(false);
    expect(storeCovers(found([p(1, 'Osmosis'), p(2, 'Osmosis', 'boshplus-lesson')]), 'Osmosis')).toBe(false);
  });
});

describe('the owner tool key', () => {
  const req = (key?: string) => new Request('https://app.test/api/knowledge-admin', { headers: key ? { 'x-kb-admin-token': key } : {} });
  const good = 'k'.repeat(40);
  it('is accepted only when set on the server, long enough and equal', () => {
    expect(ownerToken(req(good), good)).toBe(true);
    expect(ownerToken(req(`${good}x`), good)).toBe(false);
    expect(ownerToken(req(), good)).toBe(false);
    expect(ownerToken(req('short'), 'short')).toBe(false);
    expect(ownerToken(req(good), undefined)).toBe(false);
  });
});
