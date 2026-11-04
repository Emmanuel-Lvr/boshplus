import { rpc, type DbConfig } from './supabase';

/**
 * "Report a problem" with a paper or a question (supabase/migrations/0019_paper_reports.sql). Students send reports; only the
 * owner (ADMIN_USER_IDS) reads and resolves them.
 */

export const REPORT_SOURCES = ['official', 'typed', 'ai'] as const;
export const REPORT_REASONS = ['missing_pages', 'wrong_details', 'rights', 'broken_file', 'wrong_answer', 'unclear', 'other'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface ReportInput {
  source: ReportSource;
  ref: string;
  reason: ReportReason;
  note: string;
  title: string;
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function parseReport(raw: any): ReportInput | null {
  const source = REPORT_SOURCES.includes(raw?.source) ? (raw.source as ReportSource) : null;
  const reason = REPORT_REASONS.includes(raw?.reason) ? (raw.reason as ReportReason) : null;
  const ref = typeof raw?.ref === 'string' && /^[A-Za-z0-9._:#-]{1,200}$/.test(raw.ref) ? raw.ref : null;
  if (!source || !reason || !ref) return null;
  return { source, ref, reason, note: clean(raw.note, 500), title: clean(raw.title, 200) };
}

export interface OpenReport {
  id: string;
  source: ReportSource;
  ref: string;
  title: string;
  reason: ReportReason;
  students: number;
  lastAt: string;
  notes: string[] | null;
}

export const reportsDb = {
  send: async (userId: string, r: ReportInput, config?: DbConfig | null): Promise<{ ok: true; already: boolean } | { error: 'slow_down' | 'bad_request' }> => {
    const raw = await rpc<any>('pr_report', { p_user: userId, p_source: r.source, p_ref: r.ref, p_reason: r.reason, p_note: r.note, p_title: r.title }, config);
    if (raw?.ok === true) return { ok: true, already: raw.already === true };
    return { error: raw?.error === 'slow_down' ? 'slow_down' : 'bad_request' };
  },
  open: async (limit = 100, config?: DbConfig | null): Promise<OpenReport[]> => {
    const raw = await rpc<unknown>('pr_reports_open', { p_limit: limit }, config);
    return Array.isArray(raw) ? (raw as OpenReport[]) : [];
  },
  resolve: (source: ReportSource, ref: string, reason: ReportReason, config?: DbConfig | null) => rpc<number>('pr_resolve', { p_source: source, p_ref: ref, p_reason: reason }, config),
};

/** Account deletion (0019). */
export const eraseReports = (userId: string, config?: DbConfig | null) => rpc<number>('pr_delete_user', { p_user: userId }, config);
