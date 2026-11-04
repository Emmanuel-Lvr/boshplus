import { t } from '@/i18n';
import { currentToken } from '@/sync/auth';

import type { AnswerEvent, AttemptSnapshot, ExamMode, ExamPaperInput, ExamQuestionInput, HistoryItem } from './types';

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
  start(input: { paper: ExamPaperInput; questions: ExamQuestionInput[]; mode: ExamMode; clientId: string; minutes: number | null }): Promise<AttemptSnapshot>;
  save(attempt: string, answers: AnswerEvent[]): Promise<AttemptSnapshot>;
  submit(attempt: string, answers: AnswerEvent[]): Promise<AttemptSnapshot>;
  attempt(id: string): Promise<AttemptSnapshot>;
  history(): Promise<HistoryItem[]>;
}

const TIMEOUT_MS = 15_000;

/** The client of our own `/api/exams` route. `getToken` supplies the signed-in student's session token. */
export function createExamsApi(getToken: () => Promise<string | null> = currentToken, fetchImpl: typeof fetch = fetch): ExamsApi {
  async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const token = await getToken();
    if (!token) throw new ExamError(401, 'unauthorized', t('library.signIn'));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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
  const post = <T>(body: unknown) => call<T>('/api/exams', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return {
    start: (input) => post({ action: 'start', ...input }),
    save: (attempt, answers) => post({ action: 'save', attempt, answers }),
    submit: (attempt, answers) => post({ action: 'submit', attempt, answers }),
    attempt: (id) => call(`/api/exams?view=attempt&id=${encodeURIComponent(id)}`),
    history: async () => (await call<{ items: HistoryItem[] }>('/api/exams?view=history')).items,
  };
}

export const examsApi = createExamsApi();
