import type { Paper } from '@/edu/types';

import { DAY, EduError, arr, link, num, obj, op, plain, qs, request } from './core';

/** OpenAlex, Crossref and arXiv. No keys; OpenAlex and Crossref ask for a contact address (EDU_CONTACT_EMAIL) for their polite pools. */

const BY = ['all', 'title', 'author'] as const;
const mailto = (env: Record<string, string | undefined>) => (/^[^\s@]+@[^\s@]+$/.test(env.EDU_CONTACT_EMAIL ?? '') ? env.EDU_CONTACT_EMAIL : undefined);
const cleanDoi = (v: unknown): string | null => {
  const doi = typeof v === 'string' ? v.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : '';
  return /^10\.\d{4,9}\/\S{1,200}$/.test(doi) ? doi : null;
};

/** A DOI typed or pasted by the student, with or without the doi.org address. */
export const asDoi = (text: string): string | null => cleanDoi(text.trim().replace(/^doi:\s*/i, ''));

/** OpenAlex stores abstracts as word -> positions (publishers do not allow the plain text); this puts the words back in order. */
export function abstractFromIndex(index: unknown, max = 1500): string {
  const words: string[] = [];
  for (const [word, positions] of Object.entries(obj(index))) for (const p of arr(positions)) if (typeof p === 'number' && p >= 0 && p < 2000) words[p] = word;
  return plain(words.filter(Boolean).join(' '), max);
}

export function shapeOpenAlexWork(w: unknown): Paper {
  const work = obj(w);
  const oa = obj(work.open_access);
  const location = obj(work.primary_location);
  const doi = cleanDoi(work.doi);
  const id = typeof work.id === 'string' ? work.id.replace('https://openalex.org/', '') : '';
  return {
    id: `openalex:${id}`,
    source: 'openalex',
    title: plain(work.display_name ?? work.title, 300),
    authors: arr(work.authorships).map((a) => plain(obj(obj(a).author).display_name, 80)).filter(Boolean).slice(0, 6),
    year: num(work.publication_year),
    venue: plain(obj(location.source).display_name, 120),
    doi,
    abstract: abstractFromIndex(work.abstract_inverted_index),
    citations: num(work.cited_by_count),
    openAccess: typeof oa.is_oa === 'boolean' ? oa.is_oa : null,
    url: (doi ? `https://doi.org/${doi}` : link(location.landing_page_url)) ?? `https://openalex.org/${id}`,
    freeUrl: oa.is_oa === true ? link(oa.oa_url) : null,
  };
}

export function shapeOpenAlex(raw: unknown): { items: Paper[]; total: number } {
  const items = arr(obj(raw).results).map(shapeOpenAlexWork).filter((p) => p.title && p.id !== 'openalex:');
  return { items, total: num(obj(obj(raw).meta).count) ?? items.length };
}

const yearRange = (q: { optionalInt: (n: string, a: number, b: number) => number | undefined }) => {
  const thisYear = new Date().getUTCFullYear();
  return { from: q.optionalInt('from', 1900, thisYear), to: q.optionalInt('to', 1900, thisYear) };
};

export const openAlex = {
  search: op({
    ttl: DAY,
    params: (q) => ({ q: q.text('q', 160), by: q.oneOf('by', BY, 'all'), oa: q.oneOf('oa', ['1', '0'] as const, '0'), page: q.int('page', 1, 40, 1), ...yearRange(q) }),
    run: async ({ q, by, oa, page, from, to }, env) => {
      const doi = asDoi(q);
      const safe = q.replace(/[,|:]/g, ' ');
      const filter = [
        doi ? `doi:${doi}` : by === 'title' ? `title.search:${safe}` : by === 'author' ? `raw_author_name.search:${safe}` : '',
        from ? `from_publication_date:${from}-01-01` : '',
        to ? `to_publication_date:${to}-12-31` : '',
        oa === '1' ? 'is_oa:true' : '',
      ].filter(Boolean);
      const select = 'id,doi,display_name,publication_year,authorships,primary_location,open_access,cited_by_count,abstract_inverted_index';
      const url = `https://api.openalex.org/works?${qs({ search: !doi && by === 'all' ? q : undefined, filter: filter.join(',') || undefined, select, 'per-page': 20, page, mailto: mailto(env), api_key: env.OPENALEX_API_KEY })}`;
      return { ...shapeOpenAlex(await request(url, { provider: 'openAlex', timeoutMs: 12000 })), page, pageSize: 20 };
    },
  }),
};

export function shapeCrossrefWork(w: unknown): Paper {
  const work = obj(w);
  const doi = cleanDoi(work.DOI);
  const date = arr(arr(obj(work.issued)['date-parts'])[0]);
  return {
    id: `crossref:${doi}`,
    source: 'crossref',
    title: plain(arr(work.title)[0], 300),
    authors: arr(work.author).map((a) => plain(`${plain(obj(a).given, 40)} ${plain(obj(a).family, 40)}`.trim() || obj(a).name, 80)).filter(Boolean).slice(0, 6),
    year: num(date[0]),
    venue: plain(arr(work['container-title'])[0] ?? work.publisher, 120),
    doi,
    // Crossref abstracts arrive as JATS XML; `plain` strips the tags.
    abstract: plain(work.abstract, 1500).replace(/^Abstract\s*/i, ''),
    citations: num(work['is-referenced-by-count']),
    // Crossref does not say whether a paper is free to read, so we do not either.
    openAccess: null,
    url: doi ? `https://doi.org/${doi}` : '',
    freeUrl: null,
  };
}

export function shapeCrossref(raw: unknown): { items: Paper[]; total: number } {
  const message = obj(obj(raw).message);
  const items = arr(message.items).map(shapeCrossrefWork).filter((p) => p.title && p.doi);
  return { items, total: num(message['total-results']) ?? items.length };
}

export const crossref = {
  search: op({
    ttl: DAY,
    params: (q) => ({ q: q.text('q', 160), by: q.oneOf('by', BY, 'all'), page: q.int('page', 1, 40, 1), ...yearRange(q) }),
    run: async ({ q, by, page, from, to }, env) => {
      const filter = [from ? `from-pub-date:${from}` : '', to ? `until-pub-date:${to}` : ''].filter(Boolean).join(',');
      const select = 'DOI,title,author,issued,container-title,publisher,abstract,is-referenced-by-count';
      const url = `https://api.crossref.org/works?${qs({ [by === 'title' ? 'query.title' : by === 'author' ? 'query.author' : 'query']: q, filter: filter || undefined, select, rows: 20, offset: (page - 1) * 20, mailto: mailto(env) })}`;
      return { ...shapeCrossref(await request(url, { provider: 'crossref', timeoutMs: 12000 })), page, pageSize: 20 };
    },
  }),
  doi: op({
    ttl: 30 * DAY,
    params: (q) => {
      const doi = asDoi(q.text('doi', 220));
      if (!doi) throw new EduError('bad_request', 'That does not look like a DOI. A DOI starts with 10.');
      return { doi };
    },
    run: async ({ doi }, env) => {
      const paper = shapeCrossrefWork(obj(await request(`https://api.crossref.org/works/${encodeURIComponent(doi)}?${qs({ mailto: mailto(env) })}`, { provider: 'crossref' })).message);
      if (!paper.title) throw new EduError('not_found');
      return paper;
    },
  }),
};

const tag = (xml: string, name: string) => new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(xml)?.[1] ?? '';

/** arXiv answers in Atom XML. Its shape is small and stable, so it is read with a few patterns rather than an XML library. */
export function shapeArxiv(xml: string): { items: Paper[]; total: number } {
  const items = (xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [])
    .map((entry): Paper => {
      const abs = link(tag(entry, 'id').trim(), ['arxiv.org']) ?? '';
      const id = abs.replace(/^https:\/\/arxiv\.org\/abs\//, '');
      const pdf = /<link[^>]*title="pdf"[^>]*href="([^"]+)"/i.exec(entry)?.[1] ?? /<link[^>]*href="([^"]+)"[^>]*title="pdf"/i.exec(entry)?.[1];
      return {
        id: `arxiv:${id}`,
        source: 'arxiv',
        title: plain(tag(entry, 'title'), 300).replace(/\n/g, ' '),
        authors: (entry.match(/<author>[\s\S]*?<\/author>/g) ?? []).map((a) => plain(tag(a, 'name'), 80)).filter(Boolean).slice(0, 6),
        year: num(tag(entry, 'published').slice(0, 4)),
        venue: 'arXiv preprint',
        doi: cleanDoi(tag(entry, 'arxiv:doi')),
        abstract: plain(tag(entry, 'summary'), 1500).replace(/\n/g, ' '),
        citations: null,
        // Every arXiv paper is free to read on arXiv itself.
        openAccess: true,
        url: abs,
        freeUrl: link(pdf, ['arxiv.org']) ?? abs,
      };
    })
    .filter((p) => p.title && p.url);
  return { items, total: num(tag(xml, 'opensearch:totalResults')) ?? items.length };
}

export const arxiv = {
  search: op({
    ttl: DAY,
    params: (q) => ({ q: q.text('q', 160), by: q.oneOf('by', BY, 'all'), page: q.int('page', 1, 40, 1) }),
    run: async ({ q, by, page }) => {
      const words = q.replace(/[^\p{L}\p{N}\s.-]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 8);
      if (!words.length) throw new EduError('bad_request', 'Type something to search for.');
      const field = by === 'title' ? 'ti' : by === 'author' ? 'au' : 'all';
      const url = `https://export.arxiv.org/api/query?${qs({ search_query: words.map((w) => `${field}:${w}`).join(' AND '), start: (page - 1) * 20, max_results: 20, sortBy: 'relevance' })}`;
      return { ...shapeArxiv(await request<string>(url, { provider: 'arxiv', as: 'text', timeoutMs: 15000 })), page, pageSize: 20 };
    },
  }),
};
