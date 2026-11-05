import type { PastPaper } from '@/data/past-questions';
import type { PaperResult } from '@/store/papers';

/**
 * What the Exam Centre's Progress part can say today from the student's own results: the best score kept for each finished paper
 * (src/store/papers.ts). Nothing here is estimated; a subject with no finished paper is simply left out. Readiness, trends and
 * topic breakdowns need the attempt history that later phases save on the server.
 */

export interface SubjectScore {
  subjectId: string;
  subject: string;
  /** Finished papers in this subject. */
  papers: number;
  /** Marks across the best attempt of each, as a whole percentage. */
  pct: number;
}

export interface ScoreSummary {
  papers: number;
  pct: number;
  subjects: SubjectScore[];
}

const percent = (correct: number, total: number) => (total > 0 ? Math.round((correct / total) * 100) : 0);

export function scoreSummary(papers: readonly PastPaper[], best: Readonly<Record<string, PaperResult>>): ScoreSummary {
  const bySubject = new Map<string, { subject: string; papers: number; correct: number; total: number }>();
  let correct = 0;
  let total = 0;
  for (const paper of papers) {
    const result = best[paper.id];
    if (!result || result.total <= 0) continue;
    correct += result.correct;
    total += result.total;
    const cur = bySubject.get(paper.subjectId) ?? { subject: paper.subject, papers: 0, correct: 0, total: 0 };
    cur.papers += 1;
    cur.correct += result.correct;
    cur.total += result.total;
    bySubject.set(paper.subjectId, cur);
  }
  const subjects = [...bySubject.entries()]
    .map(([subjectId, s]) => ({ subjectId, subject: s.subject, papers: s.papers, pct: percent(s.correct, s.total) }))
    // Weakest first: that is where the next paper helps most.
    .sort((a, b) => a.pct - b.pct || a.subject.localeCompare(b.subject));
  return { papers: subjects.reduce((n, s) => n + s.papers, 0), pct: percent(correct, total), subjects };
}

/** Revision is not here: it lives on the Practice tab, so the two never show the same thing. */
export const EXAM_SECTIONS = ['home', 'exams', 'progress'] as const;
export type ExamSection = (typeof EXAM_SECTIONS)[number];

/** The part to open from a link's `section` parameter; anything else opens Home. */
export const sectionFrom = (value: unknown): ExamSection => (EXAM_SECTIONS.includes(value as ExamSection) ? (value as ExamSection) : 'home');
