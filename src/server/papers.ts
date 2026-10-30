import { isAcademicPath, type AcademicPath } from '@/academic/types';

import { entitlementOf } from './entitlement';
import { decodeCursor, encodeCursor } from './hnd';
import { DbError, dbConfigFromEnv, rpc, type DbConfig } from './supabase';

/**
 * The past-paper PDF library, server side (supabase/migrations/0014_past_papers.sql).
 *
 * Students only ever see published papers of the academic path they ask for. A download is a short-lived signed link to
 * the private `boshplus-papers` bucket, made here with the secret key after checking the login and, for a Premium paper,
 * the student's Premium in our database. The app never learns where a file is stored and never holds a key.
 *
 * Environment (server only):
 *   PAPERS_BUCKET         the bucket, default `boshplus-papers`
 *   PAPERS_LINK_SECONDS   how long a download link works, default 900 (a link only has to START the download in time)
 */

export const PAPER_ID_RE = /^pp_[a-z0-9][a-z0-9_.-]{2,120}$/;
const SUBJECT_ID_RE = /^[a-z0-9][a-z0-9-]{1,59}$/;
const SPECIALTY_RE = /^(hnd|bts)-[a-z0-9-]{2,80}$/;
export const PAPER_KINDS = ['question_paper', 'marking_scheme', 'examiner_report', 'specimen'] as const;
export const PAPER_LANGUAGES = ['en', 'fr', 'bilingual'] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];
export type PaperLanguage = (typeof PAPER_LANGUAGES)[number];

export interface LibraryFilters {
  subject?: string;
  specialty?: string;
  year?: number;
  yearFrom?: number;
  yearTo?: number;
  session?: string;
  paperNumber?: string;
  kind?: PaperKind;
  language?: PaperLanguage;
  access?: 'free' | 'premium';
  q?: string;
}

/** A published paper as the app sees it. No storage path, ever. */
export interface LibraryPaper {
  id: string;
  academicPath: AcademicPath;
  subjectId: string | null;
  subject: string;
  subjectCode: string | null;
  specialtyIds: string[];
  year: number | null;
  session: string | null;
  paperNumber: string | null;
  kind: PaperKind;
  language: PaperLanguage;
  title: string;
  description: string | null;
  pages: number | null;
  bytes: number;
  md5: string;
  access: 'free' | 'premium';
  version: number;
  publishedAt: string | null;
  /** True when the file is BoshPlus's clearer, branded copy (services/paper-worker) rather than the original. */
  enhanced: boolean;
}

export interface LibraryFacets {
  total: number;
  subjects: { id: string | null; name: string; code: string | null; papers: number }[];
  years: number[];
  kinds: PaperKind[];
  languages: PaperLanguage[];
}

export interface DownloadLink {
  url: string;
  expiresAt: string;
  paper: LibraryPaper;
}

export interface PaperCheck {
  id: string;
  status: 'published' | 'gone';
  version?: number;
  md5?: string;
  access?: 'free' | 'premium';
}

const cleanText = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : undefined;
};

const year = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && /^\d{4}$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1980 && n <= 2100 ? n : undefined;
};

export const parsePath = (v: unknown): AcademicPath | null => (isAcademicPath(v) ? v : null);

/** Filters from the query string; unknown or malformed values are left out (never sent on). */
export function parseLibraryFilters(params: URLSearchParams): LibraryFilters {
  const f: LibraryFilters = {};
  const subject = params.get('subject');
  if (subject && SUBJECT_ID_RE.test(subject)) f.subject = subject;
  const specialty = params.get('specialty');
  if (specialty && SPECIALTY_RE.test(specialty)) f.specialty = specialty;
  for (const k of ['year', 'yearFrom', 'yearTo'] as const) {
    const y = year(params.get(k));
    if (y) f[k] = y;
  }
  if (f.yearFrom && f.yearTo && f.yearFrom > f.yearTo) [f.yearFrom, f.yearTo] = [f.yearTo, f.yearFrom];
  const session = cleanText(params.get('session'), 40);
  if (session) f.session = session;
  const paperNumber = params.get('paperNumber');
  if (paperNumber && /^[A-Za-z0-9 ]{1,10}$/.test(paperNumber)) f.paperNumber = paperNumber;
  const kind = params.get('kind');
  if ((PAPER_KINDS as readonly string[]).includes(kind ?? '')) f.kind = kind as PaperKind;
  const language = params.get('language');
  if ((PAPER_LANGUAGES as readonly string[]).includes(language ?? '')) f.language = language as PaperLanguage;
  const access = params.get('access');
  if (access === 'free' || access === 'premium') f.access = access;
  const q = cleanText(params.get('q'), 100);
  if (q) f.q = q;
  return f;
}

export const parseLimit = (v: string | null) => Math.min(50, Math.max(1, Number.parseInt(v ?? '', 10) || 20));

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** A paper from the database, made safe for the app. Returns null for anything that is not a well-formed published paper. */
export function shapePaper(raw: any): LibraryPaper | null {
  const id = str(raw?.id);
  const path = raw?.academicPath;
  if (!id || !PAPER_ID_RE.test(id) || !isAcademicPath(path)) return null;
  const md5 = str(raw?.md5);
  const bytes = num(raw?.bytes);
  if (!md5 || !/^[a-f0-9]{32}$/.test(md5) || !bytes || bytes <= 0) return null;
  return {
    id,
    academicPath: path,
    subjectId: str(raw?.subjectId),
    subject: str(raw?.subject) ?? '',
    subjectCode: str(raw?.subjectCode),
    specialtyIds: arr(raw?.specialtyIds).filter((s): s is string => typeof s === 'string'),
    year: num(raw?.year),
    session: str(raw?.session),
    paperNumber: str(raw?.paperNumber),
    kind: (PAPER_KINDS as readonly string[]).includes(raw?.kind) ? raw.kind : 'question_paper',
    language: (PAPER_LANGUAGES as readonly string[]).includes(raw?.language) ? raw.language : 'en',
    title: str(raw?.title) ?? '',
    description: str(raw?.description),
    pages: num(raw?.pages),
    bytes,
    md5,
    access: raw?.access === 'free' ? 'free' : 'premium',
    version: num(raw?.version) ?? 1,
    publishedAt: str(raw?.publishedAt),
    enhanced: raw?.enhanced === true,
  };
}

/* ------------------------------------------------------------------------------------------------ reading */

export async function libraryFacets(path: AcademicPath, config?: DbConfig | null): Promise<LibraryFacets> {
  const raw = await rpc<any>('paper_facets', { p_path: path }, config);
  return {
    total: num(raw?.total) ?? 0,
    subjects: arr(raw?.subjects).map((s) => ({ id: str(s?.id), name: String(s?.name ?? ''), code: str(s?.code), papers: num(s?.papers) ?? 0 })),
    years: arr(raw?.years).map(Number).filter(Number.isInteger),
    kinds: arr(raw?.kinds).filter((k): k is PaperKind => (PAPER_KINDS as readonly string[]).includes(k)),
    languages: arr(raw?.languages).filter((l): l is PaperLanguage => (PAPER_LANGUAGES as readonly string[]).includes(l)),
  };
}

export async function searchLibrary(path: AcademicPath, filters: LibraryFilters, limit: number, cursor: string | null, config?: DbConfig | null) {
  const raw = await rpc<any>('paper_search', { p_path: path, p_filters: filters, p_limit: limit, p_cursor: decodeCursor(cursor) }, config);
  return { items: arr(raw?.items).map(shapePaper).filter((p): p is LibraryPaper => !!p), next: encodeCursor(raw?.next) };
}

/** Which of the papers on a phone are still published, and at which version (at most 500 ids). */
export async function checkPapers(path: AcademicPath, ids: string[], config?: DbConfig | null): Promise<PaperCheck[]> {
  const wanted = [...new Set(ids.filter((i) => PAPER_ID_RE.test(i)))].slice(0, 500);
  if (!wanted.length) return [];
  const raw = await rpc<any>('paper_check', { p_path: path, p_ids: wanted }, config);
  return arr(raw).map((r) => ({
    id: String(r?.id ?? ''),
    status: r?.status === 'published' ? 'published' : 'gone',
    ...(r?.status === 'published' ? { version: num(r.version) ?? 1, md5: str(r.md5) ?? '', access: r.access === 'free' ? 'free' : 'premium' } : {}),
  }));
}

/* ------------------------------------------------------------------------------------------------ downloads */

export class PaperError extends Error {
  constructor(
    readonly code: 'not_found' | 'premium_required' | 'unavailable',
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const bucket = (env: Record<string, string | undefined> = process.env) => env.PAPERS_BUCKET?.trim() || 'boshplus-papers';
export const linkSeconds = (env: Record<string, string | undefined> = process.env) => {
  const n = Number.parseInt(env.PAPERS_LINK_SECONDS ?? '', 10);
  return Number.isInteger(n) && n >= 60 && n <= 3600 ? n : 900;
};

/** A signed, time-limited link to one object in the private bucket. The path comes from our database, never the app. */
export async function signObject(path: string, seconds: number, config: DbConfig, bucketName = bucket()): Promise<string> {
  // An original (papers/...) or the paper worker's enhanced copy (enhanced/...); never a path that climbs out.
  const safe = /^papers\/[a-z0-9][a-z0-9_.-]{2,200}\.pdf$/.test(path) || (/^enhanced\/[A-Za-z0-9][A-Za-z0-9_./-]{2,300}\.pdf$/.test(path) && !path.includes('..'));
  if (!safe) throw new PaperError('unavailable', 'This paper cannot be downloaded just now.', 503);
  const headers: Record<string, string> = { 'content-type': 'application/json', apikey: config.key };
  if (config.key.startsWith('eyJ')) headers.authorization = `Bearer ${config.key}`;
  let response: Response;
  try {
    response = await fetch(`${config.url}/storage/v1/object/sign/${encodeURIComponent(bucketName)}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ expiresIn: seconds }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new PaperError('unavailable', 'The library could not be reached. Please try again.', 503);
  }
  const body = (await response.json().catch(() => null)) as { signedURL?: string; signedUrl?: string } | null;
  const signed = body?.signedURL ?? body?.signedUrl;
  if (!response.ok || typeof signed !== 'string') {
    // Usually: the bucket or the file is missing on Supabase. Our problem, not the student's.
    console.error(`[papers] signing failed with ${response.status}`);
    throw new PaperError('unavailable', 'This paper cannot be downloaded just now. Please try again later.', 503);
  }
  return signed.startsWith('http') ? signed : `${config.url}/storage/v1${signed.startsWith('/') ? '' : '/'}${signed}`;
}

/**
 * A download link for one published paper of the student's path, after checking Premium here (never trusting the app).
 * The download is logged for abuse checks; a failure to log never blocks the student.
 */
export async function downloadLink(userId: string, path: AcademicPath, paperId: string, config: DbConfig | null = dbConfigFromEnv(), now = Date.now()): Promise<DownloadLink> {
  if (!config) throw new DbError('not_configured', 'The database is not set up on the server.', 503);
  const raw = await rpc<any>('paper_get', { p_path: path, p_id: paperId }, config);
  const paper = shapePaper(raw?.paper);
  const storagePath = str(raw?.storagePath);
  if (!paper || !storagePath) throw new PaperError('not_found', 'That paper is not in the library any more.', 404);
  if (paper.access === 'premium' && !(await entitlementOf(userId, config)).premium) {
    throw new PaperError('premium_required', 'This paper is part of BoshPlus Premium.', 402);
  }
  const seconds = linkSeconds();
  const url = await signObject(storagePath, seconds, config);
  try {
    await rpc('paper_log_download', { p_user: userId, p_paper: paper.id }, config);
  } catch {
    console.warn('[papers] could not log a download');
  }
  return { url, expiresAt: new Date(now + seconds * 1000).toISOString(), paper };
}

/** Account deletion: forget which papers the student downloaded. */
export const erasePaperDownloads = (userId: string, config?: DbConfig | null) => rpc<number>('paper_delete_user', { p_user: userId }, config);
