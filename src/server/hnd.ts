import { entitlementOf } from './entitlement';
import { dbConfigFromEnv, rpc, type DbConfig } from './supabase';

/**
 * HND past questions, server side: browsing the approved bank (supabase/migrations/0008_hnd_bank.sql) and asking the PDF
 * service (services/hnd-bank, `hndbank serve`) for a student PDF.
 *
 * Everything a student sends is checked here before it reaches the database or the PDF service: filters are short known
 * fields, ids match the bank's id pattern, a PDF holds at most 100 questions. Only approved papers are ever returned.
 *
 * Environment (server only):
 *   HND_PDF_SERVICE_URL     where `hndbank serve` runs, e.g. https://hnd-pdf.example.com (http only for localhost)
 *   HND_SERVICE_SECRET      the shared secret that service expects (long, random). NEVER put it in the app.
 *   HND_PDF_REQUIRES_PREMIUM  "false" lets every signed-in student download PDFs; anything else (default) = Premium only.
 */

export const ID_RE = /^[a-z0-9][a-z0-9_.-]{2,159}$/;
export const MAX_PDF_QUESTIONS = 100;

export interface HndFilters {
  specialty?: string;
  subject?: string;
  year?: number;
  yearFrom?: number;
  yearTo?: number;
  session?: string;
  paperNumber?: string;
  examId?: string;
  q?: string;
}

const TEXT_FIELDS = ['specialty', 'subject', 'session', 'paperNumber'] as const;

const cleanText = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : undefined;
};

const year = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{4}$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1990 && n <= 2100 ? n : undefined;
};

/** Filters from the query string; unknown or malformed values are left out (never sent on). */
export function parseFilters(params: URLSearchParams): HndFilters {
  const f: HndFilters = {};
  for (const k of TEXT_FIELDS) {
    const v = cleanText(params.get(k), 80);
    if (v) f[k] = v;
  }
  const q = cleanText(params.get('q'), 100);
  if (q) f.q = q;
  for (const k of ['year', 'yearFrom', 'yearTo'] as const) {
    const y = year(params.get(k));
    if (y) f[k] = y;
  }
  if (f.yearFrom && f.yearTo && f.yearFrom > f.yearTo) [f.yearFrom, f.yearTo] = [f.yearTo, f.yearFrom];
  const examId = params.get('examId');
  if (examId && ID_RE.test(examId)) f.examId = examId;
  return f;
}

/** The "next page" token is opaque to the app: base64url of the database's cursor. Anything else is ignored. */
export function encodeCursor(cursor: unknown): string | null {
  if (!cursor || typeof cursor !== 'object') return null;
  return btoa(JSON.stringify(cursor)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCursor(token: string | null): Record<string, string | number> | null {
  if (!token || token.length > 400 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const raw = JSON.parse(atob(token.replace(/-/g, '+').replace(/_/g, '/')));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!['y', 'id', 'e', 'p'].includes(k)) return null;
      if (k === 'y' || k === 'p') {
        if (!Number.isInteger(v)) return null;
        out[k] = v as number;
      } else {
        if (typeof v !== 'string' || !ID_RE.test(v)) return null;
        out[k] = v;
      }
    }
    return out;
  } catch {
    return null;
  }
}

export const parseLimit = (v: string | null) => Math.min(50, Math.max(1, Number.parseInt(v ?? '', 10) || 20));

/* ------------------------------------------------------------------------------------------------ shapes for the app */

export interface PaperSummary {
  id: string;
  year: number | null;
  session: string | null;
  specialty: string | null;
  specialtyCodes: string[];
  subject: string | null;
  subjectCode: string | null;
  paperNumber: string | null;
  paperType: string | null;
  duration: string | null;
  durationMinutes: number | null;
  totalMarks: number | null;
  questionCount: number;
  language: string | null;
}

export interface HndPart {
  id: string;
  label: string;
  text: string;
  marks: number | null;
  marksText: string | null;
  type: string;
  options: { label: string; text: string }[];
  tables: { caption: string | null; rows: string[][] }[];
  figures: number;
  /** The figures themselves, as short-lived signed image links (only on a whole paper; empty when they could not be signed). */
  figureImages: { url: string; caption: string | null }[];
  parts: HndPart[];
}

export interface HndQuestion extends HndPart {
  examId: string;
  number: string;
  position: number;
  sectionId: string | null;
  sourcePage: number;
  paper?: PaperSummary;
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export function shapeSummary(raw: any): PaperSummary {
  return {
    id: String(raw?.id ?? ''),
    year: num(raw?.year ?? raw?.exam_year),
    session: str(raw?.session ?? raw?.exam_session),
    specialty: str(raw?.specialty),
    specialtyCodes: arr(raw?.specialtyCodes ?? raw?.specialty_codes).filter((c) => typeof c === 'string'),
    subject: str(raw?.subject),
    subjectCode: str(raw?.subjectCode ?? raw?.subject_code),
    paperNumber: str(raw?.paperNumber ?? raw?.paper_number),
    paperType: str(raw?.paperType ?? raw?.paper_type),
    duration: str(raw?.duration),
    durationMinutes: num(raw?.durationMinutes ?? raw?.duration_minutes),
    totalMarks: num(raw?.totalMarks ?? raw?.total_marks),
    questionCount: num(raw?.questionCount ?? raw?.question_count) ?? 0,
    language: str(raw?.language),
  };
}

/** A part (or question) from the database's nested JSON, whichever spelling it uses, without storage paths. */
export function shapePart(raw: any, figureUrls?: ReadonlyMap<string, string>): HndPart {
  return {
    id: String(raw?.id ?? ''),
    label: str(raw?.label) ?? '',
    text: str(raw?.text ?? raw?.question_text) ?? '',
    marks: num(raw?.marks),
    marksText: str(raw?.marksText ?? raw?.marks_text),
    type: str(raw?.type ?? raw?.question_type) ?? 'other',
    options: arr(raw?.options).map((o) => ({ label: str(o?.label) ?? '', text: str(o?.text) ?? '' })),
    tables: arr(raw?.tables).map((t) => ({ caption: str(t?.caption), rows: arr(t?.rows).map((r) => arr(r).map((c) => String(c ?? ''))) })),
    figures: arr(raw?.diagrams).length,
    figureImages: arr(raw?.diagrams)
      .map((d) => ({ url: figureUrls?.get(String(d?.asset_id)) ?? '', caption: str(d?.caption) }))
      .filter((f) => f.url),
    parts: arr(raw?.subquestions).map((p) => shapePart(p, figureUrls)),
  };
}

export function shapeQuestion(raw: any, paper?: any, figureUrls?: ReadonlyMap<string, string>): HndQuestion {
  return {
    ...shapePart(raw, figureUrls),
    examId: String(raw?.examId ?? raw?.exam_id ?? ''),
    number: str(raw?.number ?? raw?.question_number) ?? '',
    position: num(raw?.position) ?? 0,
    sectionId: str(raw?.sectionId ?? raw?.section_id),
    sourcePage: num(raw?.sourcePage ?? raw?.source_page) ?? 0,
    ...(paper ? { paper: shapeSummary(paper) } : {}),
  };
}

/* ------------------------------------------------------------------------------------------------ reading */

export async function facets(config?: DbConfig | null) {
  const raw = await rpc<any>('hnd_facets', {}, config);
  return {
    specialties: arr(raw?.specialties).map((s) => ({ name: String(s.name), codes: arr(s.codes).map(String), papers: num(s.papers) ?? 0 })),
    subjects: arr(raw?.subjects).map((s) => ({ name: String(s.name), papers: num(s.papers) ?? 0 })),
    years: arr(raw?.years).map(Number).filter(Number.isInteger),
    sessions: arr(raw?.sessions).map(String),
  };
}

export async function searchPapers(filters: HndFilters, limit: number, cursor: string | null, config?: DbConfig | null) {
  const raw = await rpc<any>('hnd_search_exams', { p_filters: filters, p_limit: limit, p_cursor: decodeCursor(cursor) }, config);
  return { items: arr(raw?.items).map(shapeSummary), next: encodeCursor(raw?.next) };
}

export async function searchQuestions(filters: HndFilters, limit: number, cursor: string | null, config?: DbConfig | null) {
  const raw = await rpc<any>('hnd_search_questions', { p_filters: filters, p_limit: limit, p_cursor: decodeCursor(cursor) }, config);
  return { items: arr(raw?.items).map((q) => shapeQuestion(q, q?.exam)), next: encodeCursor(raw?.next) };
}

export async function getPaper(id: string, config?: DbConfig | null) {
  const raw = await rpc<any>('hnd_get_exam', { p_id: id }, config);
  if (!raw?.exam) return null;
  const e = raw.exam;
  const figureUrls = await signFigures(arr(raw.assets).map((a) => ({ id: String(a?.id), path: String(a?.path) })), config === undefined ? dbConfigFromEnv() : config);
  return {
    paper: {
      ...shapeSummary(e),
      authority: str(e.authority),
      title: str(e.exam_title),
      credit: str(e.credit),
      instructions: arr(e.general_instructions).map(String),
      sections: arr(e.sections).map((s) => ({ id: String(s.id), label: String(s.label), title: str(s.title), marks: num(s.marks), instructions: arr(s.instructions).map(String) })),
      source: { filename: str(e.source_filename), pages: arr(e.source_pages).map(Number) },
    },
    questions: arr(raw.questions).map((q) => shapeQuestion(q, undefined, figureUrls)),
  };
}

const FIGURE_LINK_SECONDS = 3600;
const BUCKET = process.env.HND_BUCKET?.trim() || 'hnd';

/**
 * Signed links (one hour) for a paper's figure crops in the private storage bucket, by asset id. A figure that cannot be
 * signed is simply left out: the app then says the figure is in the PDF. Paths come from our own database, never the app.
 */
export async function signFigures(assets: { id: string; path: string }[], config: DbConfig | null = dbConfigFromEnv()): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const wanted = assets.filter((a) => typeof a.path === 'string' && /^assets\/[a-z0-9_.-]+\/[a-z0-9_.-]+\.png$/.test(a.path));
  if (!config || !wanted.length) return out;
  const headers: Record<string, string> = { 'content-type': 'application/json', apikey: config.key };
  if (config.key.startsWith('eyJ')) headers.authorization = `Bearer ${config.key}`;
  try {
    const response = await fetch(`${config.url}/storage/v1/object/sign/${BUCKET}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ expiresIn: FIGURE_LINK_SECONDS, paths: wanted.map((a) => a.path) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return out;
    const rows = (await response.json()) as { path?: string; signedURL?: string | null; error?: string | null }[];
    const byPath = new Map(wanted.map((a) => [a.path, a.id]));
    for (const row of Array.isArray(rows) ? rows : []) {
      const id = row.path ? byPath.get(row.path) : undefined;
      if (id && row.signedURL && !row.error) out.set(id, row.signedURL.startsWith('/') ? `${config.url}/storage/v1${row.signedURL}` : row.signedURL);
    }
  } catch {
    // No figures this time; the questions still load.
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------ PDFs */

export type PdfRequest = { kind: 'original'; examId: string } | { kind: 'compilation' | 'selection'; questionIds: string[]; title?: string };

/** Checks a PDF request from the app. Returns the request to forward, or a message for the student. */
export function parsePdfRequest(body: any): PdfRequest | { error: string } {
  const kind = body?.kind;
  if (kind === 'original') {
    return typeof body.examId === 'string' && ID_RE.test(body.examId) ? { kind, examId: body.examId } : { error: 'Choose a paper first.' };
  }
  if (kind !== 'compilation' && kind !== 'selection') return { error: 'Choose what kind of PDF you want.' };
  const ids = body?.questionIds;
  if (!Array.isArray(ids) || ids.length === 0) return { error: 'Choose at least one question.' };
  if (ids.length > MAX_PDF_QUESTIONS) return { error: `At most ${MAX_PDF_QUESTIONS} questions in one PDF.` };
  if (!ids.every((i) => typeof i === 'string' && ID_RE.test(i))) return { error: 'Some of those questions are not valid.' };
  if (new Set(ids).size !== ids.length) return { error: 'The same question was chosen twice.' };
  const title = cleanText(body?.title, 80);
  return { kind, questionIds: ids, ...(title ? { title } : {}) };
}

export interface PdfServiceConfig {
  url: string;
  secret: string;
  requiresPremium: boolean;
}

export function pdfConfigFromEnv(env: Record<string, string | undefined> = process.env): PdfServiceConfig | null {
  const url = env.HND_PDF_SERVICE_URL?.trim().replace(/\/+$/, '');
  const secret = env.HND_SERVICE_SECRET?.trim();
  if (!url || !secret || secret.length < 32) return null;
  if (!/^https:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) return null;
  return { url, secret, requiresPremium: env.HND_PDF_REQUIRES_PREMIUM?.trim().toLowerCase() !== 'false' };
}

export class HndPdfError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export interface PdfLink {
  url: string;
  expiresAt: string;
  pages: number | null;
  filename: string;
  cached: boolean;
}

/** Asks the PDF service for the file, after checking Premium here (never trusting the app for it). */
export async function requestPdf(userId: string, request: PdfRequest, service: PdfServiceConfig, db?: DbConfig | null): Promise<PdfLink> {
  if (service.requiresPremium && !(await entitlementOf(userId, db)).premium) {
    throw new HndPdfError('premium_required', 'PDF downloads are part of BoshPlus Premium.', 402);
  }
  let response: Response;
  try {
    response = await fetch(`${service.url}/v1/render`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-hnd-service-key': service.secret },
      body: JSON.stringify({ userId, request }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new HndPdfError('unavailable', 'The PDF could not be made just now. Please try again.', 503);
  }
  const body = (await response.json().catch(() => null)) as any;
  if (!response.ok) {
    if (response.status === 404 && body?.error === 'not_found') {
      throw new HndPdfError('not_found', String(body.message ?? 'Some of those questions are not available any more.'), 404, body.details);
    }
    if (response.status === 400 && body?.error === 'bad_request') throw new HndPdfError('bad_request', String(body.message ?? 'That request was not valid.'), 400);
    // Anything else (a wrong secret, a crash) is our problem, not the student's: log it, say little.
    console.error(`[hnd] PDF service answered ${response.status}`, body?.error ?? '');
    throw new HndPdfError('unavailable', 'The PDF could not be made just now. Please try again.', 503);
  }
  if (typeof body?.url !== 'string' || !/^https?:\/\//.test(body.url)) throw new HndPdfError('unavailable', 'The PDF could not be made just now. Please try again.', 503);
  return { url: body.url, expiresAt: String(body.expiresAt ?? ''), pages: num(body.pages), filename: String(body.filename ?? 'BoshPlus-HND.pdf'), cached: body.cached === true };
}

/** Account deletion: forget which PDFs the student asked for. */
export const eraseHndPdfs = (userId: string, config?: DbConfig | null) => rpc<number>('hnd_pdf_delete_user', { p_user: userId }, config);
