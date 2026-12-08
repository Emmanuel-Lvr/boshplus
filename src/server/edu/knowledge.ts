import type { Article, Entity, MediaImage, TopicHit, WordEntry } from '@/edu/types';

import { mediaUrl } from '@/server/knowledge/retrieve';
import { dbConfigFromEnv, rpc } from '@/server/supabase';

import { DAY, EduError, arr, link, obj, op, plain, qs, request } from './core';

/** Wikipedia, Wikidata, Wikimedia Commons, Wiktionary. No key; the User-Agent names us, as the Wikimedia policy asks. */

const LANGS = ['en', 'fr'] as const;
const WIKI_HOSTS = ['wikipedia.org', 'wikimedia.org', 'wiktionary.org', 'wikidata.org'];

export function shapeSearch(raw: unknown): TopicHit[] {
  return arr(obj(raw).pages)
    .map((p) => {
      const page = obj(p);
      return { title: plain(page.title, 120), description: plain(page.description ?? page.excerpt, 200), thumb: link(obj(page.thumbnail).url, WIKI_HOSTS) };
    })
    .filter((p) => p.title);
}

export function shapeSummary(raw: unknown, lang: 'en' | 'fr'): Article {
  const page = obj(raw);
  const title = plain(page.title, 160);
  if (!title || page.type === 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found') throw new EduError('not_found');
  const url = link(obj(obj(page.content_urls).mobile).page, WIKI_HOSTS) ?? link(obj(obj(page.content_urls).desktop).page, WIKI_HOSTS) ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
  // The summary (the article's lead section) is short on purpose: the student reads the rest on Wikipedia itself.
  return { title, description: plain(page.description, 200), extract: plain(page.extract, 1800), image: link(obj(page.thumbnail).source, WIKI_HOSTS), url, lang };
}

export function shapeRelated(raw: unknown): TopicHit[] {
  return arr(obj(obj(raw).query).search)
    .map((r) => ({ title: plain(obj(r).title, 120), description: plain(obj(r).snippet, 200), thumb: null }))
    .filter((r) => r.title);
}

interface StoredArticle {
  title: string;
  url: string;
  summary: string;
  text: string | null;
  image: string | null;
}

/**
 * The article from BoshPlus's own knowledge store (scripts/knowledge downloads the syllabus articles), or null when it is
 * not there or the store cannot be reached. Reading from our copy spares Wikipedia a request and works when it is slow.
 */
export async function storedSummary(title: string, lang: 'en' | 'fr'): Promise<Article | null> {
  const config = dbConfigFromEnv();
  if (!config) return null;
  try {
    const row = await rpc<StoredArticle | null>('kb_document_by_title', { p_title: title, p_lang: lang }, config, 2500);
    if (!row?.title || !row.text) return null;
    return { title: plain(row.title, 160), description: plain(row.summary, 200), extract: plain(row.text, 1800), image: row.image ? mediaUrl(row.image, config) : null, url: row.url, lang };
  } catch {
    return null;
  }
}

export const wikipedia = {
  search: op({
    ttl: DAY,
    params: (q) => ({ q: q.text('q', 100), lang: q.oneOf('lang', LANGS, 'en') }),
    run: async ({ q, lang }) => shapeSearch(await request(`https://${lang}.wikipedia.org/w/rest.php/v1/search/page?${qs({ q, limit: 12 })}`, { provider: 'wikipedia' })),
  }),
  summary: op({
    ttl: DAY,
    params: (q) => ({ title: q.text('title', 200), lang: q.oneOf('lang', LANGS, 'en') }),
    run: async ({ title, lang }) =>
      (await storedSummary(title, lang)) ?? shapeSummary(await request(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}?redirect=true`, { provider: 'wikipedia' }), lang),
  }),
  // The old /page/related endpoint was withdrawn; CirrusSearch's "morelike" is the supported way to ask for similar pages.
  related: op({
    ttl: 7 * DAY,
    params: (q) => ({ title: q.text('title', 200), lang: q.oneOf('lang', LANGS, 'en') }),
    run: async ({ title, lang }) =>
      shapeRelated(await request(`https://${lang}.wikipedia.org/w/api.php?${qs({ action: 'query', list: 'search', srsearch: `morelike:${title}`, srlimit: 8, srnamespace: 0, format: 'json', origin: '*' })}`, { provider: 'wikipedia' })),
  }),
};

export function shapeEntities(raw: unknown): Entity[] {
  return arr(obj(raw).search)
    .map((e) => {
      const entity = obj(e);
      const id = typeof entity.id === 'string' && /^Q\d+$/.test(entity.id) ? entity.id : '';
      return { id, label: plain(entity.label, 120), description: plain(entity.description, 200), url: `https://www.wikidata.org/wiki/${id}` };
    })
    .filter((e) => e.id && e.label);
}

export const wikidata = {
  search: op({
    ttl: 7 * DAY,
    params: (q) => ({ q: q.text('q', 100), lang: q.oneOf('lang', LANGS, 'en') }),
    run: async ({ q, lang }) => shapeEntities(await request(`https://www.wikidata.org/w/api.php?${qs({ action: 'wbsearchentities', search: q, language: lang, uselang: lang, limit: 8, format: 'json', origin: '*' })}`, { provider: 'wikidata' })),
  }),
};

export function shapeCommons(raw: unknown): MediaImage[] {
  return Object.values(obj(obj(obj(raw).query).pages))
    .map((p) => {
      const page = obj(p);
      const info = obj(arr(page.imageinfo)[0]);
      const meta = obj(info.extmetadata);
      return {
        title: plain(page.title, 140).replace(/^File:/, '').replace(/\.[a-z0-9]{3,4}$/i, ''),
        thumb: link(info.thumburl, WIKI_HOSTS) ?? '',
        url: link(info.descriptionurl, WIKI_HOSTS) ?? '',
        author: plain(obj(meta.Artist).value, 80) || 'Unknown author',
        licence: plain(obj(meta.LicenseShortName).value, 40) || 'See file page',
      };
    })
    .filter((i) => i.thumb && i.url);
}

export const commons = {
  images: op({
    ttl: 7 * DAY,
    params: (q) => ({ q: q.text('q', 100) }),
    run: async ({ q }) =>
      shapeCommons(
        await request(
          `https://commons.wikimedia.org/w/api.php?${qs({ action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 8, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 480, iiextmetadatafilter: 'Artist|LicenseShortName', format: 'json', origin: '*' })}`,
          { provider: 'commons' },
        ),
      ),
  }),
};

/** Wiktionary's definition endpoint answers per language of the WORD ("en", "fr", ...), with small HTML fragments. */
export function shapeWiktionary(raw: unknown, word: string, lang: 'en' | 'fr'): WordEntry | null {
  const groups = arr(obj(raw)[lang]);
  const meanings = groups
    .map((g) => {
      const group = obj(g);
      const senses = arr(group.definitions)
        .map((d) => ({ definition: plain(obj(d).definition, 300), example: plain(arr(obj(d).examples)[0], 200) }))
        .filter((s) => s.definition)
        .slice(0, 4);
      return { partOfSpeech: plain(group.partOfSpeech, 30).toLowerCase(), senses, synonyms: [], antonyms: [] };
    })
    .filter((m) => m.senses.length)
    .slice(0, 5);
  if (!meanings.length) return null;
  return { word, phonetic: '', audio: null, meanings, licence: 'CC BY-SA 4.0', sourceUrl: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}` };
}

export const wiktionary = {
  define: op({
    ttl: 30 * DAY,
    params: (q) => ({ word: q.text('word', 60).toLowerCase(), lang: q.oneOf('lang', LANGS, 'en') }),
    run: async ({ word, lang }) => {
      const raw = await request(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`, { provider: 'wiktionary', emptyOn: [404] });
      const entry = raw ? shapeWiktionary(raw, word, lang) : null;
      if (!entry) throw new EduError('not_found', 'No definition was found for that word.');
      return entry;
    },
  }),
};

