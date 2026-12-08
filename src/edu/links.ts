import type { Book, Paper } from './types';

/** Web addresses the app is willing to open inside its own reader: only the two libraries whose free books it lists. */
const READER_HOSTS = ['gutenberg.org', 'archive.org', 'openlibrary.org'];

/** The host of an https address, or null when it is not a plain https address. */
export function httpsHost(url: string | null | undefined): string | null {
  const match = /^https:\/\/([a-z0-9.-]+)(?::443)?(?:[/?#]|$)/i.exec(url ?? '');
  return match ? match[1].toLowerCase() : null;
}

/** May the in-app reader show this page? Only https pages of Project Gutenberg, the Internet Archive and Open Library. */
export function readerAllows(url: string | null | undefined): boolean {
  const host = httpsHost(url);
  return host !== null && READER_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

/** A DOI typed or pasted by a student ("10.1000/xyz", "doi:10.1000/xyz", or a doi.org link), cleaned; null when it is not one. */
export function asDoi(text: string): string | null {
  const doi = text.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

/** Reads the book handed over by the list. Anything that is not the expected shape is refused. */
export function parseBook(raw: unknown): Book | null {
  if (typeof raw !== 'string') return null;
  try {
    const b = JSON.parse(raw) as Partial<Book>;
    if (!b || typeof b.id !== 'string' || typeof b.title !== 'string' || (b.source !== 'openlibrary' && b.source !== 'gutenberg')) return null;
    if (typeof b.url !== 'string' || !Array.isArray(b.authors)) return null;
    return { id: b.id, source: b.source, title: b.title, authors: b.authors.filter((a): a is string => typeof a === 'string'), year: typeof b.year === 'number' ? b.year : null, publisher: typeof b.publisher === 'string' ? b.publisher : '', cover: typeof b.cover === 'string' ? b.cover : null, description: typeof b.description === 'string' ? b.description : '', url: b.url, readUrl: typeof b.readUrl === 'string' ? b.readUrl : null, access: b.access === 'free' || b.access === 'borrow' ? b.access : 'info' };
  } catch {
    return null;
  }
}

const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

/** Reads the paper handed over by the list. Anything that is not the expected shape is refused. */
export function parsePaper(raw: unknown): Paper | null {
  if (typeof raw !== 'string') return null;
  try {
    const p = JSON.parse(raw) as Partial<Paper>;
    if (!p || typeof p.id !== 'string' || typeof p.title !== 'string' || typeof p.url !== 'string' || !Array.isArray(p.authors)) return null;
    if (p.source !== 'openalex' && p.source !== 'crossref' && p.source !== 'arxiv') return null;
    return { id: p.id, source: p.source, title: p.title, authors: p.authors.filter((a): a is string => typeof a === 'string'), year: typeof p.year === 'number' ? p.year : null, venue: text(p.venue), doi: typeof p.doi === 'string' ? p.doi : null, abstract: text(p.abstract), citations: typeof p.citations === 'number' ? p.citations : null, openAccess: typeof p.openAccess === 'boolean' ? p.openAccess : null, url: p.url, freeUrl: typeof p.freeUrl === 'string' ? p.freeUrl : null };
  } catch {
    return null;
  }
}
