import { rpc, type DbConfig } from './supabase';

/**
 * Where the paper worker (services/paper-worker) stands, for the owner: supabase/migrations/0015_paper_processing.sql.
 * Read and retried only through /api/papers-admin, which only the owner (ADMIN_USER_IDS) may call.
 */

export interface ProcessingSummary {
  papers: number;
  withoutJob: number;
  skipped: { rejected: number; withdrawn: number };
  byStatus: Record<'pending' | 'processing' | 'completed' | 'failed' | 'needs_review', number>;
  byLevel: Record<string, Record<string, number>>;
  bySubject: { path: string; subject: string; total: number; completed: number }[];
  serving: number;
  outputBytes: number;
  lastCompletedAt: string | null;
  errors: { paper: string; status: string; attempts: number; error: string | null }[];
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const obj = (v: unknown): Record<string, any> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {});
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export function shapeSummary(raw: any): ProcessingSummary {
  const s = obj(raw);
  const by = obj(s.byStatus);
  return {
    papers: num(s.papers),
    withoutJob: num(s.withoutJob),
    skipped: { rejected: num(obj(s.skipped).rejected), withdrawn: num(obj(s.skipped).withdrawn) },
    byStatus: { pending: num(by.pending), processing: num(by.processing), completed: num(by.completed), failed: num(by.failed), needs_review: num(by.needs_review) },
    byLevel: Object.fromEntries(Object.entries(obj(s.byLevel)).map(([k, v]) => [k, Object.fromEntries(Object.entries(obj(v)).map(([a, b]) => [a, num(b)]))])),
    bySubject: arr(s.bySubject).map((r) => ({ path: String(r?.path ?? ''), subject: String(r?.subject ?? ''), total: num(r?.total), completed: num(r?.completed) })),
    serving: num(s.serving),
    outputBytes: num(s.outputBytes),
    lastCompletedAt: typeof s.lastCompletedAt === 'string' ? s.lastCompletedAt : null,
    errors: arr(s.errors).slice(0, 25).map((e) => ({ paper: String(e?.paper ?? ''), status: String(e?.status ?? ''), attempts: num(e?.attempts), error: typeof e?.error === 'string' ? e.error.slice(0, 500) : null })),
  };
}

export const processingSummary = async (config?: DbConfig | null) => shapeSummary(await rpc<unknown>('paper_processing_summary', {}, config));

/** Failed and needs_review jobs (of one paper, or all) back in the queue. Returns how many. */
export const retryJobs = (paperId: string | null, config?: DbConfig | null) => rpc<number>('paper_jobs_retry', { p_paper: paperId }, config);
