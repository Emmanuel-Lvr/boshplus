import type { AnswerEvent, AttemptSnapshot, ExamMode, ExamPaperInput, ExamQuestionInput, HistoryItem } from '@/exams/types';

import { rpc, type DbConfig } from './supabase';

/**
 * The Exam Centre's attempts on the server: checks what the app sends, then hands it to the database functions of
 * supabase/migrations/0017_exam_attempts.sql, which keep the time and mark the answers.
 */

export const MAX_QUESTIONS = 100;
export const MAX_OPTIONS = 6;
export const MAX_MINUTES = 600;
export const MAX_BATCH = 200;

const PATHS = ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isAttemptId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
/** The name of a paper the server wrote (0018). */
export const isStoredRef = (v: unknown): v is string => typeof v === 'string' && /^job-[0-9a-f]{32}$/.test(v);
export const isClientId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v);

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = (v: unknown, min: number, max: number): number | null => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null);

export function parsePaper(raw: any): ExamPaperInput | null {
  const ref = typeof raw?.ref === 'string' && /^[A-Za-z0-9._:-]{1,120}$/.test(raw.ref) ? raw.ref : null;
  const path = PATHS.includes(raw?.path) ? (raw.path as ExamPaperInput['path']) : null;
  const subjectId = raw?.subjectId === null || raw?.subjectId === undefined ? null : typeof raw.subjectId === 'string' && /^[a-z0-9-]{1,80}$/.test(raw.subjectId) ? raw.subjectId : undefined;
  const subject = text(raw?.subject, 120);
  const label = text(raw?.label, 120);
  const durationMin = int(raw?.durationMin, 1, MAX_MINUTES);
  if (!ref || !path || subjectId === undefined || !subject || !label || !durationMin || raw?.source !== 'ai') return null;
  return { ref, source: 'ai', path, subjectId, subject, label, durationMin };
}

export function parseQuestions(raw: unknown): ExamQuestionInput[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_QUESTIONS) return null;
  const out: ExamQuestionInput[] = [];
  for (const q of raw as any[]) {
    const ref = text(q?.ref, 120);
    const prompt = text(q?.prompt, 4000);
    const options = Array.isArray(q?.options) && q.options.length >= 2 && q.options.length <= MAX_OPTIONS && q.options.every((o: unknown) => typeof o === 'string') ? (q.options as string[]).map((o) => o.slice(0, 1000)) : null;
    const correct = options ? int(q?.correct, 0, options.length - 1) : null;
    if (!ref || !prompt || !options || correct === null) return null;
    const topic = text(q?.topic, 120);
    const marks = int(q?.marks, 1, 20);
    out.push({ ref, prompt, options, correct, explanation: typeof q?.explanation === 'string' ? q.explanation.slice(0, 6000) : '', ...(topic ? { topic } : {}), ...(marks ? { marks } : {}) });
  }
  return out;
}

export function parseAnswers(raw: unknown): AnswerEvent[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_BATCH) return null;
  const out: AnswerEvent[] = [];
  for (const a of raw as any[]) {
    const idx = int(a?.idx, 0, MAX_QUESTIONS - 1);
    const seq = int(a?.seq, 0, Number.MAX_SAFE_INTEGER);
    const choice = a?.choice === null ? null : int(a?.choice, 0, MAX_OPTIONS - 1);
    if (idx === null || seq === null || (a?.choice !== null && choice === null)) return null;
    out.push({ idx, choice, flagged: a?.flagged === true, seq });
  }
  return out;
}

export const parseMode = (v: unknown): ExamMode | null => (v === 'learning' || v === 'exam' ? v : null);

export type ExamRefusal = 'bad_request' | 'not_found' | 'paper_changed';

const refusalOf = (raw: any): ExamRefusal | null => (raw && typeof raw.error === 'string' ? (['not_found', 'paper_changed'].includes(raw.error) ? raw.error : 'bad_request') : null);

type Reply = { attempt: AttemptSnapshot } | { refusal: ExamRefusal };
const reply = (raw: any): Reply => {
  const refusal = refusalOf(raw);
  return refusal ? { refusal } : { attempt: raw as AttemptSnapshot };
};

export const examsDb = {
  start: async (userId: string, paper: ExamPaperInput, questions: ExamQuestionInput[], mode: ExamMode, clientId: string, minutes: number | null, config?: DbConfig | null) =>
    reply(await rpc('ex_start', { p_user: userId, p_paper: paper, p_questions: questions, p_mode: mode, p_client: clientId, p_minutes: mode === 'exam' ? minutes : null }, config)),
  /** An attempt at a paper the server wrote (0018): its questions are already stored. */
  startStored: async (userId: string, ref: string, mode: ExamMode, clientId: string, minutes: number | null, config?: DbConfig | null) =>
    reply(await rpc('ex_start_stored', { p_user: userId, p_ref: ref, p_mode: mode, p_client: clientId, p_minutes: mode === 'exam' ? minutes : null }, config)),
  save: async (userId: string, attempt: string, answers: AnswerEvent[], config?: DbConfig | null) => reply(await rpc('ex_save', { p_user: userId, p_attempt: attempt, p_answers: answers }, config)),
  submit: async (userId: string, attempt: string, answers: AnswerEvent[], config?: DbConfig | null) => reply(await rpc('ex_submit', { p_user: userId, p_attempt: attempt, p_answers: answers }, config)),
  attempt: async (userId: string, attempt: string, config?: DbConfig | null) => reply(await rpc('ex_attempt', { p_user: userId, p_attempt: attempt }, config)),
  history: async (userId: string, limit = 50, config?: DbConfig | null): Promise<HistoryItem[]> => {
    const raw = await rpc<unknown>('ex_history', { p_user: userId, p_limit: limit }, config);
    return Array.isArray(raw) ? (raw as HistoryItem[]) : [];
  },
};

/** Account deletion (0017): the student's exam papers, attempts and answers. */
export const eraseExams = (userId: string, config?: DbConfig | null) => rpc<number>('ex_delete_user', { p_user: userId }, config);
