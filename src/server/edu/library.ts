import type { Book } from '@/edu/types';

import { DAY, EduError, arr, link, list, num, obj, op, plain, qs, request } from './core';

/**
 * Open Library (search, covers, descriptions) and Gutendex (Project Gutenberg's public-domain books). No keys.
 * Gutendex takes up to a minute to answer a search it has not seen before, hence its long timeout (see `within` in core).
 */

const FIELDS = ['title', 'author', 'subject', 'isbn', 'all'] as const;
const PAGE = 20;

export function shapeOpenLibrary(raw: unknown): { items: Book[]; total: number } {
  const body = obj(raw);
  const items = arr(body.docs)
    .map((d): Book => {
      const doc = obj(d);
      const key = typeof doc.key === 'string' && /^\/works\/OL\d+W$/.test(doc.key) ? doc.key : '';
      const ia = arr(doc.ia).find((x): x is string => typeof x === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(x));
      // Open Library's own word for it: "public" means the whole scan is free to read; "borrowable" is a library loan.
      const access = doc.ebook_access === 'public' && ia ? 'free' : doc.ebook_access === 'borrowable' ? 'borrow' : doc.ebook_access === 'printdisabled' ? 'info' : 'info';
      const cover = num(doc.cover_i);
      return {
        id: key,
        source: 'openlibrary',
        title: plain(doc.title, 200),
        authors: list(doc.author_name, 4),
        year: num(doc.first_publish_year),
        publisher: plain(arr(doc.publisher)[0], 80),
        cover: cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg` : null,
        description: '',
        url: `https://openlibrary.org${key}`,
        readUrl: access === 'free' ? `https://archive.org/details/${ia}?view=theater` : null,
        access,
      };
    })
    .filter((b) => b.id && b.title);
  return { items, total: num(body.numFound) ?? items.length };
}

export function shapeWork(raw: unknown): { description: string; subjects: string[] } {
  const work = obj(raw);
  const d = work.description;
  return { description: plain(typeof d === 'string' ? d : obj(d).value, 1500), subjects: list(work.subjects, 8, 40) };
}

export const openLibrary = {
  search: op({
    ttl: DAY,
    params: (q) => ({ q: q.text('q', 120), field: q.oneOf('field', FIELDS, 'all'), page: q.int('page', 1, 50, 1) }),
    run: async ({ q, field, page }) => {
      const isbn = q.replace(/[^0-9Xx]/g, '');
      if (field === 'isbn' && !/^(\d{9}[\dXx]|\d{13})$/.test(isbn)) throw new EduError('bad_request', 'An ISBN has 10 or 13 digits.');
      const where = field === 'all' ? { q } : field === 'isbn' ? { isbn } : { [field]: q };
      const fields = 'key,title,author_name,first_publish_year,publisher,cover_i,ebook_access,ia';
      return { ...shapeOpenLibrary(await request(`https://openlibrary.org/search.json?${qs({ ...where, fields, limit: PAGE, page })}`, { provider: 'openLibrary', timeoutMs: 12000 })), page, pageSize: PAGE };
    },
  }),
  work: op({
    ttl: 30 * DAY,
    params: (q) => {
      const id = q.text('id', 30);
      if (!/^\/works\/OL\d+W$/.test(id)) throw new EduError('bad_request');
      return { id };
    },
    run: async ({ id }) => shapeWork(await request(`https://openlibrary.org${id}.json`, { provider: 'openLibrary' })),
  }),
};

const GUTENBERG_HOSTS = ['gutenberg.org'];

export function shapeGutendex(raw: unknown): { items: Book[]; total: number; more: boolean } {
  const body = obj(raw);
  const items = arr(body.results)
    .map((r): Book => {
      const book = obj(r);
      const id = num(book.id);
      const formats = obj(book.formats);
      const html = Object.entries(formats).find(([type]) => type.startsWith('text/html'))?.[1];
      const text = Object.entries(formats).find(([type]) => type.startsWith('text/plain'))?.[1];
      const readUrl = link(html, GUTENBERG_HOSTS) ?? link(text, GUTENBERG_HOSTS);
      // Gutendex marks each book: copyright false = public domain in the USA. Anything else is not offered for reading.
      const free = book.copyright === false && !!readUrl;
      return {
        id: `gutenberg:${id}`,
        source: 'gutenberg',
        title: plain(book.title, 200),
        authors: arr(book.authors).map((a) => plain(obj(a).name, 80).replace(/^([^,]+), (.+)$/, '$2 $1')).filter(Boolean).slice(0, 4),
        year: null,
        publisher: 'Project Gutenberg',
        cover: link(formats['image/jpeg'], GUTENBERG_HOSTS),
        description: plain(arr(book.summaries)[0], 1200),
        url: `https://www.gutenberg.org/ebooks/${id}`,
        readUrl: free ? readUrl : null,
        access: free ? 'free' : 'info',
      };
    })
    .filter((b) => b.title && b.id !== 'gutenberg:null');
  return { items, total: num(body.count) ?? items.length, more: typeof body.next === 'string' };
}

export const gutendex = {
  search: op({
    ttl: 7 * DAY,
    params: (q) => ({ q: q.text('q', 120), lang: q.oneOf('lang', ['en', 'fr', 'any'] as const, 'any'), page: q.int('page', 1, 50, 1) }),
    run: async ({ q, lang, page }) => ({
      ...shapeGutendex(await request(`https://gutendex.com/books/?${qs({ search: q, languages: lang === 'any' ? undefined : lang, page: page > 1 ? page : undefined })}`, { provider: 'gutendex', timeoutMs: 70000, retries: 0 })),
      page,
      pageSize: 32,
    }),
  }),
};
