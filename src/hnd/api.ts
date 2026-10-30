import type { HndFilters, HndQuestion, PaperSummary, PdfLink, PdfRequest } from '@/server/hnd';
import { currentToken } from '@/sync/auth';

export type { HndFilters, HndQuestion, PaperSummary, PdfLink, PdfRequest };

/** A failed call to /api/hnd. `status` 0 means the network itself failed. `code` 'premium_required' opens the Premium screen. */
export class HndError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface HndFacets {
  specialties: { name: string; codes: string[]; papers: number }[];
  subjects: { name: string; papers: number }[];
  years: number[];
  sessions: string[];
}

export interface HndPaperDetail {
  paper: PaperSummary & { authority: string | null; title: string | null; credit: string | null; instructions: string[]; sections: { id: string; label: string; title: string | null; marks: number | null }[] };
  questions: HndQuestion[];
}

export interface Page<T> {
  items: T[];
  next: string | null;
}

export interface HndApi {
  facets(): Promise<HndFacets>;
  papers(filters: HndFilters, cursor?: string | null): Promise<Page<PaperSummary>>;
  questions(filters: HndFilters, cursor?: string | null): Promise<Page<HndQuestion>>;
  paper(id: string): Promise<HndPaperDetail>;
  pdf(request: PdfRequest): Promise<PdfLink>;
}

const TIMEOUT_MS = 20_000;
const PDF_TIMEOUT_MS = 100_000;

export function filterQuery(filters: HndFilters): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  return p.toString();
}

/** The client of our own `/api/hnd` route. `getToken` supplies the signed-in student's session token. */
export function createHndApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): HndApi {
  async function call<T>(path: string, init: RequestInit = {}, timeout = TIMEOUT_MS): Promise<T> {
    const token = await getToken();
    if (!token) throw new HndError(401, 'unauthorized', 'Please sign in to see HND past papers.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response: Response;
    try {
      response = await fetchImpl(path, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` }, signal: controller.signal });
    } catch {
      throw new HndError(0, 'offline', 'Could not reach the server. Check your connection.');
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
      throw new HndError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong.');
    }
    return data as T;
  }
  const page = (view: string, filters: HndFilters, cursor?: string | null) => `/api/hnd?view=${view}&${filterQuery(filters)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
  return {
    facets: () => call('/api/hnd?view=facets'),
    papers: (filters, cursor) => call(page('papers', filters, cursor)),
    questions: (filters, cursor) => call(page('questions', filters, cursor)),
    paper: (id) => call(`/api/hnd?view=paper&id=${encodeURIComponent(id)}`),
    pdf: (request) => call('/api/hnd', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request) }, PDF_TIMEOUT_MS),
  };
}

export const hndApi = createHndApi();

/** "HND 2023 · Engineering Mathematics · Paper 1" */
export function paperTitle(p: Pick<PaperSummary, 'year' | 'subject' | 'paperNumber'>): string {
  return [`HND ${p.year ?? ''}`.trim(), p.subject ?? 'Paper', p.paperNumber ? `Paper ${p.paperNumber}` : null].filter(Boolean).join(' · ');
}
