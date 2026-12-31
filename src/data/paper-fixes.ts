import type { QuizQuestion } from './quiz';

/** What a finished practice paper leaves to work on: the questions missed, how each topic went, and how many to fix now. */

export interface Missed {
  question: QuizQuestion;
  /** Its place in the paper, from 0. */
  index: number;
  /** The option chosen, or undefined when it was left empty. */
  picked: number | undefined;
}

const chosen = (q: QuizQuestion, answer: number | undefined) => (answer !== undefined && q.options[answer] !== undefined ? answer : undefined);

export function missedOf(questions: readonly QuizQuestion[], answers: readonly number[]): Missed[] {
  return questions.flatMap((question, index) => {
    const picked = chosen(question, answers[index]);
    return picked === question.correct ? [] : [{ question, index, picked }];
  });
}

/** Right answers by topic, in the paper's order. Empty unless every question names its topic: half a picture would mislead. */
export function topicsOf(questions: readonly QuizQuestion[], answers: readonly number[]): { topic: string; right: number; total: number }[] {
  if (!questions.length || questions.some((q) => !q.topic)) return [];
  const by = new Map<string, { topic: string; right: number; total: number }>();
  questions.forEach((q, i) => {
    const row = by.get(q.topic!) ?? { topic: q.topic!, right: 0, total: 0 };
    row.total += 1;
    if (answers[i] === q.correct) row.right += 1;
    by.set(q.topic!, row);
  });
  // One topic says nothing the score does not.
  return by.size > 1 ? [...by.values()] : [];
}

/** After a hard paper only the first five are asked for: a pile of fourteen is a reason to stop. */
export const toFixNow = (missed: number, pct: number) => (pct < 50 ? Math.min(missed, 5) : missed);
