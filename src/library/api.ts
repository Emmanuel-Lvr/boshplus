import type { AcademicPath } from '@/academic/types';
import type { DownloadLink, LibraryFacets, LibraryFilters, LibraryPaper, PaperCheck, PaperKind, PaperLanguage } from '@/server/papers';
import { english, t, type StringKey, type Translate } from '@/i18n';
import { currentToken } from '@/sync/auth';

export type { DownloadLink, LibraryFacets, LibraryFilters, LibraryPaper, PaperCheck, PaperKind, PaperLanguage };

/**
 * A failed call to /api/papers. `status` 0 means the network itself failed. Codes worth acting on: 'offline',
 * 'premium_required' (402), 'not_found' (404), 'rate_limited' (429), 'not_configured' (503), 'unauthorized' (401).
 */
export class LibraryError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface Page<T> {
  items: T[];
  next: string | null;
}

export interface LibraryApi {
  facets(path: AcademicPath): Promise<LibraryFacets>;
  /** `limit` papers at a time (20 when left out, at most 50). */
  papers(path: AcademicPath, filters: LibraryFilters, cursor?: string | null, limit?: number): Promise<Page<LibraryPaper>>;
  check(path: AcademicPath, ids: string[]): Promise<PaperCheck[]>;
  link(path: AcademicPath, paperId: string): Promise<DownloadLink>;
}

const TIMEOUT_MS = 20_000;

export function libraryQuery(path: AcademicPath, filters: LibraryFilters): string {
  const p = new URLSearchParams({ path });
  for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  return p.toString();
}

/** The client of our own `/api/papers` route. `getToken` supplies the signed-in student's session token. */
export function createLibraryApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): LibraryApi {
  async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await getToken();
    if (!token) throw new LibraryError(401, 'unauthorized', t('library.signIn'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` }, signal: controller.signal });
    } catch {
      throw new LibraryError(0, 'offline', t('library.unreachable'));
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // handled below
    }
    if (!response.ok) {
      throw new LibraryError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : t('library.wentWrong'));
    }
    return data as T;
  }
  return {
    facets: (path) => call(`/api/papers?view=facets&${libraryQuery(path, {})}`),
    papers: (path, filters, cursor, limit) => call(`/api/papers?view=papers&${libraryQuery(path, filters)}${limit ? `&limit=${limit}` : ''}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
    check: async (path, ids) => (await call<{ items: PaperCheck[] }>(`/api/papers?view=check&${libraryQuery(path, {})}&ids=${ids.map(encodeURIComponent).join(',')}`)).items,
    link: (path, paperId) => call('/api/papers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, paperId }) }),
  };
}

export const libraryApi = createLibraryApi();

/* ------------------------------------------------------------------------------------------------ labels */

/** The name of each kind of paper, as a key of src/i18n/strings.ts. */
export const KIND_KEY: Record<PaperKind, StringKey> = {
  question_paper: 'library.kind.question_paper',
  marking_scheme: 'library.kind.marking_scheme',
  examiner_report: 'library.kind.examiner_report',
  specimen: 'library.kind.specimen',
};

export const LANGUAGE_LABEL: Record<PaperLanguage, string> = { en: 'English', fr: 'French', bilingual: 'English and French' };

/** "Mathematics 0570 · Paper 1 · June 2023", from what is known about a paper. */
export function paperLine(p: Pick<LibraryPaper, 'subject' | 'subjectCode' | 'paperNumber' | 'session' | 'year'>, t: Translate = english): string {
  const subject = [p.subject, p.subjectCode].filter(Boolean).join(' ');
  const when = [p.session, p.year].filter(Boolean).join(' ');
  return [subject, p.paperNumber ? t('library.paperN', { n: p.paperNumber }) : null, when || null].filter(Boolean).join(' · ');
}

export const formatSize = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);
