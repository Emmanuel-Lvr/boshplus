/**
 * OpenStax textbooks as a knowledge source: sections of the books that are CC BY 4.0, found by topic and stored like an
 * article (source `openstax`, migration 0028) with the credit OpenStax asks for.
 *
 * Most OpenStax books are now CC BY-NC-SA (no commercial use), and BoshPlus sells Premium, so only books whose licence is
 * plain CC BY are used, and the licence is read again from each book before any of it is stored. As of November 2026 that is
 * the high-school Physics book and Statistics (checked against openstax.org's book list).
 *
 * The books are read from the same public archive the OpenStax web reader uses (openstax.org/rex/release.json names the
 * current archive and book versions), one request at a time, with the BoshPlus User-Agent, cached for a day.
 */

import type { AcademicPath } from '@/academic/types';

import { chunkSections, firstSentences, sha256, splitSections, stripMarkup } from './text';
import { keyWords, related, userAgent, type StoreDocument } from './wiki';

interface Book {
  id: string;
  title: string;
  /** Which subjects (by field) the book serves, and for which levels. */
  fields: string[];
  paths: AcademicPath[];
}

/** The CC BY 4.0 books. A book only counts when its own licence still says CC BY when it is read. */
export const OPENSTAX_BOOKS: Book[] = [
  { id: 'cce64fde-f448-43b8-ae88-27705cceb0da', title: 'Physics', fields: ['physics'], paths: ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] },
  { id: '394a1101-fd8f-4875-84fa-55f15b06ba66', title: 'Statistics', fields: ['mathematics', 'business', 'economics'], paths: ['GCE_AL', 'HND', 'BTS'] },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; body: unknown }>();
let queue: Promise<unknown> = Promise.resolve();
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** For tests. */
export function resetOpenStaxCache(): void {
  cache.clear();
}

async function getJson<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < DAY_MS) return hit.body as T;
  const run = queue.catch(() => undefined).then(async () => {
    await wait(250);
    const res = await fetch(url, { headers: { 'user-agent': userAgent(), accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`${res.status} from openstax.org`);
    const body = (await res.json()) as T;
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    cache.set(url, { at: Date.now(), body });
    return body;
  });
  queue = run;
  return run;
}

interface TocNode {
  id: string;
  title: string;
  slug?: string;
  toc_target_type?: string;
  contents?: TocNode[];
}
interface BookJson {
  title: string;
  slug: string;
  license?: { url?: string; name?: string };
  tree: TocNode;
}

export interface OpenStaxSection {
  bookId: string;
  version: string;
  bookTitle: string;
  bookSlug: string;
  pageId: string;
  slug: string;
  title: string;
}

/** CC BY, and not NC, ND or SA: the only OpenStax licence we may use in a paid app without sharing alike. */
export const isPlainCcBy = (licence?: { url?: string; name?: string }) => /creativecommons\.org\/licenses\/by\/4\.0/.test(licence?.url ?? '') && !/NonCommercial|NoDerivatives|ShareAlike/i.test(licence?.name ?? '');

/** The numbered sections of a book (not its summaries, key terms or review questions), or [] when its licence is not CC BY. */
export async function bookSections(book: Book): Promise<OpenStaxSection[]> {
  const release = await getJson<{ archiveUrl: string; books: Record<string, { defaultVersion: string }> }>('https://openstax.org/rex/release.json');
  const version = release.books?.[book.id]?.defaultVersion;
  if (!version || !/^\/apps\/archive\/[\w.]+$/.test(release.archiveUrl)) return [];
  const json = await getJson<BookJson>(`https://openstax.org${release.archiveUrl}/contents/${book.id}@${version}.json`);
  if (!isPlainCcBy(json.license)) return [];
  const out: OpenStaxSection[] = [];
  const walk = (n: TocNode) => {
    if (n.toc_target_type === 'numbered-section' && n.slug) {
      out.push({ bookId: book.id, version, bookTitle: json.title, bookSlug: json.slug, pageId: n.id.replace(/@.*$/, ''), slug: n.slug, title: stripMarkup(n.title, 200).replace(/^\d+(\.\d+)*\s*/, '') });
    }
    for (const c of n.contents ?? []) walk(c);
  };
  walk(json.tree);
  return out;
}

/** The sections whose titles hold most of a phrase's words, best first. */
export function matchSections(sections: OpenStaxSection[], phrases: string[], max = 2): OpenStaxSection[] {
  const scored = sections
    .map((s) => {
      const have = keyWords(s.title);
      const score = Math.max(
        0,
        ...phrases.map((p) => {
          const want = keyWords(p);
          if (want.length === 0) return 0;
          const shared = want.filter((w) => have.some((h) => related(w, h))).length;
          return shared / want.length >= 0.6 ? shared / want.length - (have.length - shared) * 0.05 : 0;
        }),
      );
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((x) => x.s);
}

/** HTML of a section as plain text with "== Heading ==" lines and "- " list items. */
export function sectionText(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<annotation[\s\S]*?<\/annotation(-xml)?>/gi, ' ')
    .replace(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi, (_m, t: string) => `\n== ${stripMarkup(t, 200)} ==\n`)
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|li|tr|figure|figcaption|section|ul|ol|table)>|<br\s*\/?>/gi, '\n')
    .split('\n')
    .map((line) => stripMarkup(line, 4000))
    .filter(Boolean)
    .join('\n');
}

/** One section, ready for the knowledge store, with OpenStax's credit line. */
export async function readSection(section: OpenStaxSection, subjectId: string, topic: string): Promise<StoreDocument | null> {
  const release = await getJson<{ archiveUrl: string }>('https://openstax.org/rex/release.json');
  const page = await getJson<{ content?: string; title?: string }>(`https://openstax.org${release.archiveUrl}/contents/${section.bookId}@${section.version}:${section.pageId}.json`);
  const text = sectionText(page.content ?? '').slice(0, 18_000);
  if (text.length < 400) return null;
  const title = `${section.bookTitle}: ${section.title}`.slice(0, 300);
  const chunks = chunkSections(splitSections(title, text), 1200, 120).slice(0, 40);
  if (chunks.length === 0) return null;
  const url = `https://openstax.org/books/${section.bookSlug}/pages/${section.slug}`;
  return {
    doc: {
      source: 'openstax',
      lang: 'en',
      external_id: `${section.bookId.slice(0, 8)}:${section.pageId}`.slice(0, 120),
      title,
      url,
      revision: section.version,
      licence: 'CC BY 4.0',
      licence_url: 'https://creativecommons.org/licenses/by/4.0/',
      // The attribution OpenStax asks for: the book, OpenStax, the licence, and where to read it free.
      attribution: `"${section.title}", ${section.bookTitle}, OpenStax, licensed under CC BY 4.0. Access for free at ${url}`.slice(0, 600),
      qid: null,
      subjects: [subjectId],
      topics: topic ? [topic.slice(0, 200)] : [],
      summary: firstSentences(chunks[0].body, 2, 600),
      content_hash: sha256(chunks.map((c) => `${c.heading}\n${c.body}`).join('\n\n')),
      fetched_at: new Date().toISOString(),
    },
    chunks,
  };
}

/** The CC BY books that serve a subject's field at a level. */
export const booksFor = (field: string, path: AcademicPath): Book[] => OPENSTAX_BOOKS.filter((b) => b.fields.includes(field) && b.paths.includes(path));
