import type { AcademicPath } from '@/academic/types';

import { entitlementOf } from './entitlement';
import { linkSeconds, PAPER_ID_RE } from './papers';
import { DbError, dbConfigFromEnv, rpc, type DbConfig } from './supabase';

/**
 * SmartScan, server side (supabase/migrations/0020_smartscan.sql): the questions the paper worker found in a past paper.
 *
 * Students only see published papers of their own path, and only questions that were checked or found with enough
 * confidence. Diagrams are short-lived signed links to the private bucket, made here; a Premium paper's questions need
 * Premium, checked in our database. The app never learns a storage path.
 *
 * Environment (server only):
 *   SMARTSCAN_DAILY_PER_USER   new scans one student may start in a day, default 5 (a paper already read costs nothing)
 *   SMARTSCAN_DAILY_TOTAL      new scans for everyone in a day, default 200 (the worker's AI budget)
 */

export const SCAN_STATUSES = ['queued', 'reading', 'structuring', 'ready', 'partial', 'empty', 'failed'] as const;
export type ScanStatus = (typeof SCAN_STATUSES)[number];
export const SCAN_STEPS = ['analysing', 'text', 'ocr', 'questions', 'diagrams', 'structuring', 'saving'] as const;
export type ScanStep = (typeof SCAN_STEPS)[number];

export interface ScanDoc {
  id: number;
  status: ScanStatus;
  step: ScanStep | null;
  pagesTotal: number | null;
  pagesDone: number;
  pagesFailed: number[];
  pagesScanned: number;
  /** Questions students can see. */
  questions: number;
  /** Questions held back until someone checks them. */
  held: number;
  updatedAt: string | null;
  finishedAt: string | null;
}

export interface ScanPaper {
  id: string;
  title: string;
  subjectId: string | null;
  subject: string;
  year: number | null;
  paperNumber: string | null;
  kind: string;
  academicPath: AcademicPath;
  access: 'free' | 'premium';
}

export interface ScanPart {
  label: string;
  text: string;
  marks: number | null;
}

export interface ScanAsset {
  id: number;
  kind: 'figure' | 'table';
  page: number;
  caption: string | null;
  /** A signed link that works for a few minutes, or null when it could not be made. */
  url: string | null;
}

export interface ScanQuestion {
  id: number;
  ord: number;
  number: string | null;
  section: string | null;
  /** As printed. LaTeX between $...$ when hasMath. */
  text: string;
  marks: number | null;
  pageStart: number;
  pageEnd: number;
  hasMath: boolean;
  /** checked: compared with the paper by BoshPlus; auto: found with good confidence, not checked yet. */
  status: 'auto' | 'checked' | 'review' | 'removed';
  parts: ScanPart[];
  assets: ScanAsset[];
}

export interface ScanMeta {
  title?: string;
  instructions?: string;
  sections?: { name: string; instructions?: string }[];
}

export interface PaperQuestions {
  doc: ScanDoc | null;
  paper: ScanPaper;
  meta: ScanMeta;
  questions: ScanQuestion[];
}

export interface SearchHit {
  question: ScanQuestion;
  paper: ScanPaper;
}

export interface SearchResult {
  items: SearchHit[];
  total: number;
  years: number[];
  papers: number;
}

export class SmartScanError extends Error {
  constructor(
    readonly code: 'not_found' | 'quota' | 'busy' | 'premium_required' | 'bad_request',
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------------------------------------ shapes */

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export function shapeDoc(raw: any): ScanDoc | null {
  if (!raw || typeof raw !== 'object' || num(raw.id) === null) return null;
  return {
    id: num(raw.id)!,
    status: (SCAN_STATUSES as readonly string[]).includes(raw.status) ? raw.status : 'queued',
    step: (SCAN_STEPS as readonly string[]).includes(raw.step) ? raw.step : null,
    pagesTotal: num(raw.pagesTotal),
    pagesDone: num(raw.pagesDone) ?? 0,
    pagesFailed: arr(raw.pagesFailed).map(Number).filter(Number.isInteger),
    pagesScanned: num(raw.pagesScanned) ?? 0,
    questions: num(raw.questions) ?? 0,
    held: num(raw.held) ?? 0,
    updatedAt: str(raw.updatedAt),
    finishedAt: str(raw.finishedAt),
  };
}

export function shapePaper(raw: any): ScanPaper {
  return {
    id: String(raw?.id ?? ''),
    title: String(raw?.title ?? ''),
    subjectId: str(raw?.subjectId),
    subject: String(raw?.subject ?? ''),
    year: num(raw?.year),
    paperNumber: str(raw?.paperNumber),
    kind: String(raw?.kind ?? 'question_paper'),
    academicPath: raw?.academicPath,
    access: raw?.access === 'free' ? 'free' : 'premium',
  };
}

/** A question as the app gets it. Storage paths are swapped for signed links (`links`), never passed on. */
export function shapeQuestion(raw: any, links: Map<string, string> = new Map()): ScanQuestion {
  return {
    id: num(raw?.id) ?? 0,
    ord: num(raw?.ord) ?? 0,
    number: str(raw?.number),
    section: str(raw?.section),
    text: String(raw?.text ?? ''),
    marks: num(raw?.marks),
    pageStart: num(raw?.pageStart) ?? 1,
    pageEnd: num(raw?.pageEnd) ?? num(raw?.pageStart) ?? 1,
    hasMath: raw?.hasMath === true,
    status: (['auto', 'checked', 'review', 'removed'] as const).find((s) => s === raw?.status) ?? 'auto',
    parts: arr(raw?.parts).map((p) => ({ label: String(p?.label ?? ''), text: String(p?.text ?? ''), marks: num(p?.marks) })),
    assets: arr(raw?.assets).map((a) => ({
      id: num(a?.id) ?? 0,
      kind: a?.kind === 'table' ? 'table' : 'figure',
      page: num(a?.page) ?? 1,
      caption: str(a?.caption),
      url: (typeof a?.path === 'string' && links.get(a.path)) || null,
    })),
  };
}

function shapeMeta(raw: any): ScanMeta {
  const meta: ScanMeta = {};
  if (typeof raw?.title === 'string') meta.title = raw.title.slice(0, 200);
  if (typeof raw?.instructions === 'string') meta.instructions = raw.instructions.slice(0, 2000);
  const sections = arr(raw?.sections).filter((s) => typeof s?.name === 'string').map((s) => ({ name: String(s.name).slice(0, 60), ...(typeof s.instructions === 'string' ? { instructions: String(s.instructions).slice(0, 600) } : {}) }));
  if (sections.length) meta.sections = sections;
  return meta;
}

function raise(raw: any): void {
  switch (raw?.error) {
    case 'not_found':
      throw new SmartScanError('not_found', 'That paper is not in the library any more.', 404);
    case 'quota':
      throw new SmartScanError('quota', 'You have started the most scans for today. Papers other students already scanned still open.', 429);
    case 'busy':
      throw new SmartScanError('busy', 'SmartScan is very busy today. Please try again tomorrow.', 503);
    case 'bad_request':
      throw new SmartScanError('bad_request', 'That request was not valid.', 400);
    case undefined:
    case null:
      return;
    default:
      throw new SmartScanError('bad_request', 'That request was not valid.', 400);
  }
}

/* ------------------------------------------------------------------------------------------------ signed links */

const BUCKET = (env: Record<string, string | undefined> = process.env) => env.PAPERS_BUCKET?.trim() || 'boshplus-papers';
export const SCAN_IMAGE_RE = /^smartscan\/[0-9]+\/[a-z0-9_.-]+\.(png|jpg)$/;

/** Signed links for SmartScan images (page images, diagram crops), in one request. Paths that fail are left out. */
export async function signImages(paths: string[], config: DbConfig, seconds = linkSeconds()): Promise<Map<string, string>> {
  const wanted = [...new Set(paths.filter((p) => SCAN_IMAGE_RE.test(p) && !p.includes('..')))].slice(0, 400);
  const links = new Map<string, string>();
  if (!wanted.length) return links;
  const headers: Record<string, string> = { 'content-type': 'application/json', apikey: config.key };
  if (config.key.startsWith('eyJ')) headers.authorization = `Bearer ${config.key}`;
  try {
    const response = await fetch(`${config.url}/storage/v1/object/sign/${encodeURIComponent(BUCKET())}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ expiresIn: seconds, paths: wanted }),
      signal: AbortSignal.timeout(8000),
    });
    const body = (await response.json().catch(() => null)) as { path?: string; signedURL?: string; signedUrl?: string; error?: string | null }[] | null;
    if (!response.ok || !Array.isArray(body)) {
      console.error(`[smartscan] signing images failed with ${response.status}`);
      return links;
    }
    for (const item of body) {
      const signed = item.signedURL ?? item.signedUrl;
      if (typeof item.path === 'string' && typeof signed === 'string' && !item.error) {
        links.set(item.path, signed.startsWith('http') ? signed : `${config.url}/storage/v1${signed.startsWith('/') ? '' : '/'}${signed}`);
      }
    }
  } catch {
    console.warn('[smartscan] the bucket could not be reached to sign images');
  }
  return links;
}

const assetPaths = (questions: any[]): string[] => questions.flatMap((q) => arr(q?.assets).map((a) => a?.path).filter((p): p is string => typeof p === 'string'));

/* ------------------------------------------------------------------------------------------------ students */

const limit = (raw: string | undefined, fallback: number, max: number) => {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
};

const need = (config: DbConfig | null): DbConfig => {
  if (!config) throw new DbError('not_configured', 'The database is not set up on the server.', 503);
  return config;
};

async function premiumGate(userId: string, paper: ScanPaper, config: DbConfig): Promise<void> {
  if (paper.access === 'premium' && !(await entitlementOf(userId, config)).premium) {
    throw new SmartScanError('premium_required', 'This paper is part of BoshPlus Premium.', 402);
  }
}

/** A student asks for a paper's questions: starts a scan unless one exists (or is under way) for the paper's current file. */
export async function requestScan(userId: string, path: AcademicPath, paperId: string, config: DbConfig | null = dbConfigFromEnv(), env = process.env): Promise<{ doc: ScanDoc; paper: ScanPaper }> {
  const db = need(config);
  const raw = await rpc<any>('ss_request', { p_user: userId, p_path: path, p_paper: paperId, p_daily: limit(env.SMARTSCAN_DAILY_PER_USER, 5, 100), p_total: limit(env.SMARTSCAN_DAILY_TOTAL, 200, 100000) }, db);
  raise(raw);
  const paper = shapePaper(raw?.paper);
  await premiumGate(userId, paper, db);
  return { doc: shapeDoc(raw?.doc)!, paper };
}

export async function scanStatus(path: AcademicPath, paperId: string, config: DbConfig | null = dbConfigFromEnv()): Promise<{ doc: ScanDoc | null; paper: ScanPaper }> {
  const raw = await rpc<any>('ss_status', { p_path: path, p_paper: paperId }, need(config));
  raise(raw);
  return { doc: shapeDoc(raw?.doc), paper: shapePaper(raw?.paper) };
}

export async function paperQuestions(userId: string, path: AcademicPath, paperId: string, config: DbConfig | null = dbConfigFromEnv()): Promise<PaperQuestions> {
  const db = need(config);
  const raw = await rpc<any>('ss_questions', { p_path: path, p_paper: paperId }, db);
  raise(raw);
  const paper = shapePaper(raw?.paper);
  await premiumGate(userId, paper, db);
  const questions = arr(raw?.questions);
  const links = await signImages(assetPaths(questions), db);
  return { doc: shapeDoc(raw?.doc), paper, meta: shapeMeta(raw?.meta), questions: questions.map((q) => shapeQuestion(q, links)) };
}

/** One question with its paper, for the details screen and the AI helper. */
export async function oneQuestion(userId: string, path: AcademicPath, questionId: number, config: DbConfig | null = dbConfigFromEnv()): Promise<{ question: ScanQuestion; paper: ScanPaper; meta: ScanMeta }> {
  const db = need(config);
  const raw = await rpc<any>('ss_question', { p_path: path, p_question: questionId }, db);
  if (raw?.error) throw new SmartScanError('not_found', 'That question is not available any more.', 404);
  const paper = shapePaper(raw?.paper);
  await premiumGate(userId, paper, db);
  const links = await signImages(assetPaths([raw?.question]), db);
  return { question: shapeQuestion(raw?.question, links), paper, meta: shapeMeta(raw?.meta) };
}

export interface SearchFilters {
  subject?: string;
  year?: number;
  section?: string;
  paper?: string;
}

/** The search filters from a query string; anything malformed is dropped. */
export function searchFilters(params: URLSearchParams): SearchFilters {
  const f: SearchFilters = {};
  const subject = params.get('subject');
  if (subject && /^[a-z0-9][a-z0-9-]{1,59}$/.test(subject)) f.subject = subject;
  const year = Number.parseInt(params.get('year') ?? '', 10);
  if (Number.isInteger(year) && year >= 1980 && year <= 2100) f.year = year;
  const section = params.get('section')?.trim();
  if (section && section.length <= 40) f.section = section;
  const paper = params.get('paper');
  if (paper && PAPER_ID_RE.test(paper)) f.paper = paper;
  return f;
}

/** Search hits carry no image links: the list shows text; the details screen signs its own. */
export async function searchQuestions(path: AcademicPath, q: string, filters: SearchFilters, max = 30, config: DbConfig | null = dbConfigFromEnv()): Promise<SearchResult> {
  const raw = await rpc<any>('ss_search', { p_path: path, p_q: q.slice(0, 200), p_filters: filters, p_limit: max }, need(config));
  return {
    items: arr(raw?.items).map((h) => ({ question: shapeQuestion(h?.question), paper: shapePaper(h?.paper) })),
    total: num(raw?.total) ?? 0,
    years: arr(raw?.years).map(Number).filter(Number.isInteger),
    papers: num(raw?.papers) ?? 0,
  };
}

export async function relatedQuestions(path: AcademicPath, questionId: number, max = 5, config: DbConfig | null = dbConfigFromEnv()): Promise<SearchHit[]> {
  const raw = await rpc<any>('ss_related', { p_path: path, p_question: questionId, p_limit: max }, need(config));
  if (raw?.error) throw new SmartScanError('not_found', 'That question is not available any more.', 404);
  return arr(raw?.items).map((h) => ({ question: shapeQuestion(h?.question), paper: shapePaper(h?.paper) }));
}

export const REPORT_REASONS = ['wrong_text', 'wrong_figure', 'missing_part'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const isReportReason = (v: unknown): v is ReportReason => typeof v === 'string' && (REPORT_REASONS as readonly string[]).includes(v);

/** A student says something is wrong with a question: it is flagged for the admin review (it stays shown). */
export async function reportQuestion(path: AcademicPath, questionId: number, reason: ReportReason, config: DbConfig | null = dbConfigFromEnv()): Promise<void> {
  if (!(await rpc<boolean>('ss_report', { p_path: path, p_question: questionId, p_reason: reason }, need(config)))) {
    throw new SmartScanError('not_found', 'That question is not available any more.', 404);
  }
}

/** Account deletion: forget which papers the student asked to be scanned. */
export const eraseScanRequests = (userId: string, config?: DbConfig | null) => rpc<number>('ss_delete_user', { p_user: userId }, config);

/* ------------------------------------------------------------------------------------------------ admins */

export interface AdminDoc extends ScanDoc {
  paper: ScanPaper;
  current: boolean;
  checked: number;
  /** Questions students said something is wrong with. */
  reported: number;
  lastError: string | null;
}

export interface AdminQuestion extends ScanQuestion {
  confidence: number;
  flags: string[];
  reports: number;
  bbox: { page: number; b: [number, number, number, number] } | null;
  editedBy: string | null;
  checkedBy: string | null;
}

export interface AdminPage {
  page: number;
  kind: 'digital' | 'scanned' | null;
  status: 'pending' | 'done' | 'failed';
  source: 'text' | 'tesseract' | 'vision' | null;
  confidence: number | null;
  rotation: number | null;
  imageUrl: string | null;
  error: string | null;
}

export interface AdminDocDetail {
  doc: ScanDoc & { lastError: string | null; meta: ScanMeta };
  paper: ScanPaper;
  pages: AdminPage[];
  questions: AdminQuestion[];
}

const box = (v: unknown): [number, number, number, number] | null => (Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === 'number' && x >= 0 && x <= 1) ? (v as [number, number, number, number]) : null);

export const adminDocs = async (config: DbConfig | null = dbConfigFromEnv()): Promise<AdminDoc[]> =>
  arr(await rpc<any>('ss_admin_docs', { p_limit: 100 }, need(config))).map((d) => ({
    ...shapeDoc(d)!,
    paper: shapePaper(d?.paper),
    current: d?.current !== false,
    checked: num(d?.checked) ?? 0,
    reported: num(d?.reported) ?? 0,
    lastError: str(d?.lastError),
  }));

export async function adminDoc(docId: number, config: DbConfig | null = dbConfigFromEnv()): Promise<AdminDocDetail> {
  const db = need(config);
  const raw = await rpc<any>('ss_admin_doc', { p_doc: docId }, db);
  if (raw?.error) throw new SmartScanError('not_found', 'That document is not there any more.', 404);
  const pages = arr(raw?.pages);
  const questions = arr(raw?.questions);
  const links = await signImages([...pages.map((p) => p?.imagePath).filter((p): p is string => typeof p === 'string'), ...assetPaths(questions)], db);
  return {
    doc: { ...shapeDoc(raw?.doc)!, lastError: str(raw?.doc?.lastError), meta: shapeMeta(raw?.doc?.meta) },
    paper: shapePaper(raw?.paper),
    pages: pages.map((p) => ({
      page: num(p?.page) ?? 1,
      kind: p?.kind === 'digital' || p?.kind === 'scanned' ? p.kind : null,
      status: p?.status === 'done' || p?.status === 'failed' ? p.status : 'pending',
      source: (['text', 'tesseract', 'vision'] as const).find((s) => s === p?.source) ?? null,
      confidence: num(p?.confidence),
      rotation: num(p?.rotation),
      imageUrl: (typeof p?.imagePath === 'string' && links.get(p.imagePath)) || null,
      error: str(p?.error),
    })),
    questions: questions.map((q) => {
      const b = box(q?.bbox?.b);
      return {
        ...shapeQuestion(q, links),
        confidence: num(q?.confidence) ?? 0,
        flags: arr(q?.flags).filter((f): f is string => typeof f === 'string'),
        reports: num(q?.reports) ?? 0,
        bbox: b ? { page: num(q?.bbox?.page) ?? num(q?.pageStart) ?? 1, b } : null,
        editedBy: str(q?.editedBy),
        checkedBy: str(q?.checkedBy),
      };
    }),
  };
}

export interface QuestionPatch {
  number?: string | null;
  section?: string | null;
  text?: string;
  marks?: number | null;
  hasMath?: boolean;
  parts?: ScanPart[];
}

/** Only the fields an admin may change, each checked; anything else in the request is dropped. */
export function cleanPatch(raw: any): QuestionPatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const patch: QuestionPatch = {};
  const short = (v: unknown, max: number) => (v === null || v === '' ? null : typeof v === 'string' && v.trim().length <= max ? v.trim() : undefined);
  if ('number' in raw) {
    const v = short(raw.number, 12);
    if (v === undefined) return null;
    patch.number = v;
  }
  if ('section' in raw) {
    const v = short(raw.section, 40);
    if (v === undefined) return null;
    patch.section = v;
  }
  if ('text' in raw) {
    if (typeof raw.text !== 'string' || !raw.text.trim() || raw.text.length > 8000) return null;
    patch.text = raw.text;
  }
  if ('marks' in raw) {
    if (raw.marks !== null && !(Number.isInteger(raw.marks) && raw.marks >= 0 && raw.marks <= 200)) return null;
    patch.marks = raw.marks;
  }
  if ('hasMath' in raw) {
    if (typeof raw.hasMath !== 'boolean') return null;
    patch.hasMath = raw.hasMath;
  }
  if ('parts' in raw) {
    if (!Array.isArray(raw.parts) || raw.parts.length > 30) return null;
    const parts: ScanPart[] = [];
    for (const p of raw.parts) {
      if (typeof p?.label !== 'string' || !p.label.trim() || p.label.length > 12 || typeof p?.text !== 'string' || !p.text.trim() || p.text.length > 4000) return null;
      if (p.marks !== null && p.marks !== undefined && !(Number.isInteger(p.marks) && p.marks >= 0 && p.marks <= 200)) return null;
      parts.push({ label: p.label.trim(), text: p.text.trim(), marks: p.marks ?? null });
    }
    patch.parts = parts;
  }
  return patch;
}

export async function adminSave(questionId: number, by: string, patch: QuestionPatch, check: boolean, config: DbConfig | null = dbConfigFromEnv()): Promise<void> {
  const raw = await rpc<any>('ss_admin_save', { p_question: questionId, p_by: by, p_patch: patch, p_check: check }, need(config));
  raise(raw);
}

export const adminRemove = (questionId: number, by: string, config: DbConfig | null = dbConfigFromEnv()) => rpc<boolean>('ss_admin_remove', { p_question: questionId, p_by: by }, need(config));
export const adminRetry = (docId: number, pages: number[] | null, config: DbConfig | null = dbConfigFromEnv()) => rpc<number>('ss_admin_retry', { p_doc: docId, p_pages: pages }, need(config));
export const adminReprocess = (docId: number, config: DbConfig | null = dbConfigFromEnv()) => rpc<boolean>('ss_admin_reprocess', { p_doc: docId }, need(config));

export async function adminQueue(paperId: string, by: string, config: DbConfig | null = dbConfigFromEnv()): Promise<ScanDoc> {
  const raw = await rpc<any>('ss_admin_queue', { p_paper: paperId, p_by: by }, need(config));
  raise(raw);
  return shapeDoc(raw)!;
}

export const adminUnscanned = async (q: string | null, config: DbConfig | null = dbConfigFromEnv()): Promise<ScanPaper[]> =>
  arr(await rpc<any>('ss_admin_unscanned', { p_q: q, p_limit: 40 }, need(config))).map(shapePaper);
