import type { PastPaper } from '@/data/past-questions';

import type { AnswerEvent, ExamPaperInput, ExamQuestionInput, ExamResult } from './types';

/**
 * The exam engine's rules, with no screen or network in them. Marking mirrors `ex_mark` in
 * supabase/migrations/0017_exam_attempts.sql: the phone shows this result straight away (marked "not confirmed" until the
 * server has marked the same answers), so the two must agree. Change both together.
 */

export type CellState = 'answered' | 'open';

/** How an exam paper is sent the first time it is sat: the paper and its questions as they are now, never changed after. */
export function examInput(paper: PastPaper): { paper: ExamPaperInput; questions?: ExamQuestionInput[] } {
  const head: ExamPaperInput = { ref: paper.id, source: 'ai', path: paper.academicPath, subjectId: paper.subjectId || null, subject: paper.subject, label: paper.label, durationMin: Math.max(1, Math.min(600, Math.round(paper.durationMin))) };
  // A paper the server wrote is already stored there, exactly as it is: only its name is sent.
  if (paper.stored) return { paper: head };
  return { paper: head, questions: paper.questions.map((q) => ({ ref: q.id, prompt: q.prompt, options: q.options, correct: q.correct, explanation: q.explanation.map((s) => s.text).join('') })) };
}

export function counts(answers: readonly (number | null)[], flags: readonly boolean[]) {
  const answered = answers.filter((a) => a !== null).length;
  return { answered, unanswered: answers.length - answered, flagged: flags.filter(Boolean).length };
}

/** The same marking as the server: one mark per question unless it says otherwise; a blank scores nothing. */
export function markLocal(questions: readonly { correct: number; topic?: string; marks?: number }[], answers: readonly (number | null)[]): ExamResult {
  let score = 0;
  let max = 0;
  const topics = new Map<string, { right: number; total: number }>();
  const marked = questions.map((q, idx) => {
    const choice = answers[idx] ?? null;
    const right = choice !== null && choice === q.correct;
    const marks = q.marks ?? 1;
    max += marks;
    if (right) score += marks;
    if (q.topic) {
      const t = topics.get(q.topic) ?? { right: 0, total: 0 };
      t.total += 1;
      if (right) t.right += 1;
      topics.set(q.topic, t);
    }
    return { idx, choice, correct: q.correct, right };
  });
  return {
    score,
    max,
    right: marked.filter((m) => m.right).length,
    wrong: marked.filter((m) => m.choice !== null && !m.right).length,
    blank: marked.filter((m) => m.choice === null).length,
    answers: marked,
    topics: [...topics.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([topic, t]) => ({ topic, ...t })),
  };
}

export const percent = (r: Pick<ExamResult, 'score' | 'max'>) => (r.max > 0 ? Math.round((r.score / r.max) * 100) : 0);

/** Seconds left before a deadline (on the phone's clock), never below zero. */
export const secondsLeft = (deadline: number | null, now: number) => (deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000)));

/** "38:12", or "1:05:00" past an hour. */
export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** The timer turns to a warning with this little time left. */
export const LOW_TIME_S = 5 * 60;

/** The server's deadline on the phone's clock: the server sends its own clock with every reply, so a wrong phone clock does not matter. */
export const localDeadline = (deadlineAt: string | null, serverNow: string, receivedAt: number): number | null =>
  deadlineAt ? Date.parse(deadlineAt) - (Date.parse(serverNow) - receivedAt) : null;

/** Changes the server has not confirmed yet, one event per question with its newest value. */
export function pendingEvents(answers: readonly (number | null)[], flags: readonly boolean[], seqs: readonly number[], synced: number): AnswerEvent[] {
  return seqs.flatMap((seq, idx) => (seq > synced ? [{ idx, choice: answers[idx] ?? null, flagged: !!flags[idx], seq }] : []));
}

/** A new attempt id, made on the phone so starting twice (a lost reply) never makes two attempts. */
export function newClientId(random: () => number = Math.random, now: number = Date.now()): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let tail = '';
  for (let i = 0; i < 10; i++) tail += chars[Math.floor(random() * chars.length)];
  return `ex_${now.toString(36)}_${tail}`;
}

/** XP for a handed-in exam: the same as a practice paper today, ten per right answer. */
export const examXp = (r: Pick<ExamResult, 'right'>) => r.right * 10;
