import type { AcademicPath } from '@/academic/types';
import type { AskMode } from '@/server/smartscan-prompt';
import type { AdminDoc, AdminDocDetail, AdminPage, AdminQuestion, PaperQuestions, QuestionPatch, ScanAsset, ScanDoc, ScanMeta, ScanPaper, ScanPart, ScanQuestion, ScanStatus, ScanStep, SearchFilters, SearchHit, SearchResult } from '@/server/smartscan';
import { currentToken } from '@/sync/auth';

export type { AdminDoc, AdminDocDetail, AdminPage, AdminQuestion, AskMode, PaperQuestions, QuestionPatch, ScanAsset, ScanDoc, ScanMeta, ScanPaper, ScanPart, ScanQuestion, ScanStatus, ScanStep, SearchFilters, SearchHit, SearchResult };

/**
 * A failed call to /api/smartscan or /api/smartscan-admin. `status` 0 means the network itself failed. Codes worth acting
 * on: 'offline', 'premium_required' (402), 'not_found' (404), 'quota' and 'rate_limited' (429), 'busy' and
 * 'not_configured' (503), 'unauthorized' (401), 'forbidden' (403).
 */
export class SmartScanError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface AskInput {
  mode: AskMode;
  step?: number;
  message?: string;
  answer?: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  language?: 'en' | 'fr';
}

const TIMEOUT_MS = 30_000;

type Fetch = typeof fetch;

function caller(base: string, getToken: () => Promise<string | null>, fetchImpl: Fetch) {
  return async function call<T>(query: string, body?: unknown): Promise<T> {
    const token = await getToken();
    if (!token) throw new SmartScanError(401, 'unauthorized', 'Please sign in again.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetchImpl(`${base}${query}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new SmartScanError(0, 'offline', 'Could not reach BoshPlus. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }
    const data: any = await response.json().catch(() => null);
    if (!response.ok) {
      throw new SmartScanError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : 'Something went wrong. Please try again.');
    }
    return data as T;
  };
}

const q = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  return p.toString();
};

/** The client of our own `/api/smartscan` route. */
export function createSmartScanApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: Fetch = fetch) {
  const call = caller('/api/smartscan', getToken, fetchImpl);
  return {
    status: (path: AcademicPath, paper: string) => call<{ doc: ScanDoc | null; paper: ScanPaper }>(`?${q({ view: 'status', path, paper })}`),
    questions: (path: AcademicPath, paper: string) => call<PaperQuestions>(`?${q({ view: 'questions', path, paper })}`),
    question: (path: AcademicPath, id: number) => call<{ question: ScanQuestion; paper: ScanPaper; meta: ScanMeta }>(`?${q({ view: 'question', path, id })}`),
    related: async (path: AcademicPath, id: number) => (await call<{ items: SearchHit[] }>(`?${q({ view: 'related', path, id })}`)).items,
    search: (path: AcademicPath, text: string, filters: SearchFilters = {}) => call<SearchResult>(`?${q({ view: 'search', path, q: text, ...filters })}`),
    extract: (path: AcademicPath, paperId: string) => call<{ doc: ScanDoc; paper: ScanPaper }>('', { action: 'extract', path, paperId }),
    ask: async (path: AcademicPath, questionId: number, input: AskInput) => (await call<{ reply: string }>('', { action: 'ask', path, questionId, ...input })).reply,
    report: (path: AcademicPath, questionId: number, reason: 'wrong_text' | 'wrong_figure' | 'missing_part') => call<{ ok: true }>('', { action: 'report', path, questionId, reason }),
  };
}

/** The owner's client of `/api/smartscan-admin`. */
export function createSmartScanAdminApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: Fetch = fetch) {
  const call = caller('/api/smartscan-admin', getToken, fetchImpl);
  return {
    docs: async () => (await call<{ items: AdminDoc[] }>(`?${q({ view: 'docs' })}`)).items,
    doc: (id: number) => call<AdminDocDetail>(`?${q({ view: 'doc', id })}`),
    unscanned: async (text = '') => (await call<{ items: ScanPaper[] }>(`?${q({ view: 'unscanned', q: text })}`)).items,
    save: (questionId: number, patch: QuestionPatch, check: boolean) => call<{ ok: true }>('', { action: 'save', questionId, patch, check }),
    remove: (questionId: number) => call<{ ok: boolean }>('', { action: 'remove', questionId }),
    retry: async (docId: number, pages?: number[]) => (await call<{ pages: number }>('', { action: 'retry', docId, ...(pages ? { pages } : {}) })).pages,
    reprocess: (docId: number) => call<{ ok: boolean }>('', { action: 'reprocess', docId }),
    queue: async (paperId: string) => (await call<{ doc: ScanDoc }>('', { action: 'queue', paperId })).doc,
  };
}

export const smartScanApi = createSmartScanApi();
export const smartScanAdminApi = createSmartScanAdminApi();

/** True while the worker still has work to do on a document. */
export const isWorking = (status: ScanStatus | undefined | null) => status === 'queued' || status === 'reading' || status === 'structuring';

/** "Question 3", "Question 3 (a)", "Section B · Question 12". */
export function questionTitle(question: Pick<ScanQuestion, 'number' | 'section'>, withSection = false): string {
  const n = question.number ? `Question ${question.number}` : 'Question';
  return withSection && question.section ? `Section ${question.section} · ${n}` : n;
}

export function pagesLabel(question: Pick<ScanQuestion, 'pageStart' | 'pageEnd'>): string {
  return question.pageEnd > question.pageStart ? `pp. ${question.pageStart}–${question.pageEnd}` : `p. ${question.pageStart}`;
}

/** Splits text with $...$ / $$...$$ maths into plain and maths pieces. A lone $ (a price) stays text. */
export function splitMath(text: string): { math: boolean; display: boolean; value: string }[] {
  const out: { math: boolean; display: boolean; value: string }[] = [];
  const re = /\$\$([^$]+?)\$\$|\$([^$\n]+?)\$/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push({ math: false, display: false, value: text.slice(at, m.index) });
    out.push({ math: true, display: m[1] !== undefined, value: (m[1] ?? m[2]).trim() });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ math: false, display: false, value: text.slice(at) });
  return out;
}

/** The text with maths written plainly, for screen readers and for search previews. */
export const plainMath = (text: string) => splitMath(text).map((p) => (p.math ? p.value.replace(/\\(frac|sqrt|int|sum)\b/g, '$1 ').replace(/[{}\\]/g, ' ').replace(/\s+/g, ' ') : p.value)).join('');
