import type { AcademicPath, Subject } from '@/academic';
import type { QuizQuestion } from '@/data/quiz';
import { getPaper, getPaperSubject, type PastPaper } from '@/data/past-questions';
import type { Mistake } from '@/store/mistakes';

/** A stored mistake joined with the question, paper and subject it came from. */
export interface MistakeEntry {
  mistake: Mistake;
  paper: PastPaper;
  subject: Subject;
  question: QuizQuestion;
}

/** How many questions one review session covers. */
export const REVIEW_BATCH = 10;

/** Joins stored mistakes with their content. Entries whose paper is not on `path` (or no longer exists) are skipped. */
export function resolveMistakes(path: AcademicPath, items: Record<string, Mistake>): MistakeEntry[] {
  const entries: MistakeEntry[] = [];
  for (const mistake of Object.values(items)) {
    const paper = getPaper(path, mistake.paperId);
    const question = paper?.questions.find((q) => q.id === mistake.questionId);
    if (!paper || !question) continue;
    entries.push({ mistake, paper, subject: getPaperSubject(paper), question });
  }
  return entries;
}

/** Most-missed first, then oldest first, so the shakiest questions come up early. */
export function prioritise(entries: MistakeEntry[]): MistakeEntry[] {
  return [...entries].sort((a, b) => b.mistake.wrongCount - a.mistake.wrongCount || a.mistake.addedAt - b.mistake.addedAt);
}

/** The questions for one review session, optionally limited to a single subject. */
export function reviewBatch(path: AcademicPath, items: Record<string, Mistake>, subjectId?: string): MistakeEntry[] {
  const all = resolveMistakes(path, items).filter((e) => !subjectId || e.subject.id === subjectId);
  return prioritise(all).slice(0, REVIEW_BATCH);
}
