import { t } from '@/i18n';
import { currentToken } from '@/sync/auth';

import type { AcademicProfile } from '@/academic/types';

import type { AnswerEvent, AttemptSnapshot, ExamMode, ExamPaperInput, ExamQuestionInput, HistoryItem, JobSnapshot, NewPaperInput, OpenReport, ReportInput, StoredPaper } from './types';

/** A failed call to /api/exams. `status` 0 means the network itself failed; 'paper_changed' and 'not_found' are final. */
export class ExamError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ExamsApi {
  /** `questions` is left out for a paper the server wrote. */
  start(input: { paper: ExamPaperInput; questions?: ExamQuestionInput[]; mode: ExamMode; clientId: string; minutes: number | null }): Promise<AttemptSnapshot>;
  save(attempt: string, answers: AnswerEvent[]): Promise<AttemptSnapshot>;
  submit(attempt: string, answers: AnswerEvent[]): Promise<AttemptSnapshot>;
  attempt(id: string): Promise<AttemptSnapshot>;
  history(): Promise<HistoryItem[]>;
  create(input: NewPaperInput, profile: AcademicProfile): Promise<JobSnapshot>;
  write(job: string, profile: AcademicProfile): Promise<JobSnapshot>;
  job(job: string): Promise<JobSnapshot>;
  cancel(job: string): Promise<JobSnapshot>;
  paper(ref: string): Promise<StoredPaper>;
  report(input: ReportInput): Promise<{ ok: true; already: boolean }>;
  /** The owner only. */
  reports(): Promise<OpenReport[]>;
  resolve(r: Pick<OpenReport, 'source' | 'ref' | 'reason'>): Promise<number>;
}

const TIMEOUT_MS = 15_000;
/** Writing a batch is one AI write and two checks, sometimes twice: it can take a while. */
const WRITE_TIMEOUT_MS = 100_000;

const profileBody = (p: AcademicProfile) => ({ path: p.path, subjects: p.subjects, specialization: p.specialization, examDate: p.examDate });

/** The client of our own `/api/exams` route. `getToken` supplies the signed-in student's session token. */
export function createExamsApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): ExamsApi {
  async function call<T>(url: string, init: RequestInit = {}, timeout = TIMEOUT_MS): Promise<T> {
    const token = await getToken();
    if (!token) throw new ExamError(401, 'unauthorized', t('library.signIn'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` }, signal: controller.signal });
    } catch {
      throw new ExamError(0, 'offline', t('library.unreachable'));
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = await response.json();
    } catch {
      // handled below
    }
    if (!response.ok) throw new ExamError(response.status, typeof data?.error === 'string' ? data.error : 'server', typeof data?.message === 'string' ? data.message : t('library.wentWrong'));
    return data as T;
  }
  const post = <T>(body: unknown, timeout?: number) => call<T>('/api/exams', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, timeout);
  return {
    start: (input) => post({ action: 'start', ...input }),
    save: (attempt, answers) => post({ action: 'save', attempt, answers }),
    submit: (attempt, answers) => post({ action: 'submit', attempt, answers }),
    attempt: (id) => call(`/api/exams?view=attempt&id=${encodeURIComponent(id)}`),
    history: async () => (await call<{ items: HistoryItem[] }>('/api/exams?view=history')).items,
    create: (input, profile) => post({ action: 'create', ...input, profile: profileBody(profile) }),
    write: (job, profile) => post({ action: 'write', job, profile: profileBody(profile) }, WRITE_TIMEOUT_MS),
    job: (job) => call(`/api/exams?view=job&id=${encodeURIComponent(job)}`),
    cancel: (job) => post({ action: 'cancel', job }),
    paper: (ref) => call(`/api/exams?view=paper&ref=${encodeURIComponent(ref)}`),
    report: (input) => post({ action: 'report', ...input }),
    reports: async () => (await call<{ items: OpenReport[] }>('/api/exams?view=reports')).items,
    resolve: async (r) => (await post<{ resolved: number }>({ action: 'resolve', source: r.source, ref: r.ref, reason: r.reason })).resolved,
  };
}

export const examsApi = createExamsApi();
