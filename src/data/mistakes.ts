import { getSubject, getSubjectsForAcademicPath, type AcademicPath, type Subject } from '@/academic';
import type { QuizQuestion } from '@/data/quiz';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import type { Mistake, MistakeSnapshot } from '@/store/mistakes';

/** Where a mistake came from: the id it is recorded under, and what the student is told. */
export interface MistakeOrigin {
  id: string;
  label: string;
}

/** A stored mistake joined with the question and subject it came from. */
export interface MistakeEntry {
  mistake: Mistake;
  origin: MistakeOrigin;
  subject: Subject;
  question: QuizQuestion;
}

/** How many questions one review session covers. */
export const REVIEW_BATCH = 10;

/** The question as the quiz asks it, from the copy saved with an AI-written mistake. */
const fromSnapshot = (m: Mistake & MistakeSnapshot): QuizQuestion => ({
  id: m.questionId,
  prompt: m.question.prompt,
  options: m.question.options,
  correct: m.question.correct,
  explanation: [{ text: m.question.explanation }],
  xp: 10,
  ...(m.question.hint ? { tip: m.question.hint } : {}),
});

/**
 * Joins stored mistakes with their content. A question saved whole (an AI-written one) carries its own copy; an older mistake is
 * looked up in the paper it came from. Entries that belong to another academic path, or that cannot be found, are skipped.
 */
export function resolveMistakes(path: AcademicPath, items: Record<string, Mistake>): MistakeEntry[] {
  const entries: MistakeEntry[] = [];
  for (const mistake of Object.values(items)) {
    if (mistake.question && mistake.label !== undefined) {
      // An AI question's bank key starts with the path it was written for.
      if (!mistake.paperId.startsWith(`${path}|`)) continue;
      const own = mistake.subjectId ? getSubject(mistake.subjectId) : undefined;
      const subject = own && own.academicPath === path ? own : getSubjectsForAcademicPath(path)[0];
      if (!subject) continue;
      entries.push({ mistake, origin: { id: mistake.paperId, label: mistake.label }, subject, question: fromSnapshot(mistake as Mistake & MistakeSnapshot) });
      continue;
    }
    const paper = getPaper(path, mistake.paperId);
    const question = paper?.questions.find((q) => q.id === mistake.questionId);
    if (!paper || !question) continue;
    entries.push({ mistake, origin: { id: paper.id, label: paper.label }, subject: getPaperSubject(paper), question });
  }
  return entries;
}

/** What to save with a wrong answer to an AI-written question, so it can be asked again whatever the AI writes later. */
export function snapshotOf(question: QuizQuestion, origin: { label: string; subjectId?: string }): MistakeSnapshot {
  return {
    question: { prompt: question.prompt, options: question.options, correct: question.correct, explanation: question.explanation.map((e) => e.text).join(''), ...(question.tip ? { hint: question.tip } : {}) },
    subjectId: origin.subjectId,
    label: origin.label,
  };
}

/** Most-missed first, then oldest first, so the shakiest questions come up early. */
export function prioritise(entries: MistakeEntry[]): MistakeEntry[] {
  return [...entries].sort((a, b) => b.mistake.wrongCount - a.mistake.wrongCount || a.mistake.addedAt - b.mistake.addedAt);
}

/** The questions for one review session, optionally of a single subject; or, with `paperId`, everything missed in that one paper. */
export function reviewBatch(path: AcademicPath, items: Record<string, Mistake>, subjectId?: string, paperId?: string): MistakeEntry[] {
  if (paperId) return resolveMistakes(path, items).filter((e) => e.mistake.paperId === paperId);
  const all = resolveMistakes(path, items).filter((e) => !subjectId || e.subject.id === subjectId);
  return prioritise(all).slice(0, REVIEW_BATCH);
}
