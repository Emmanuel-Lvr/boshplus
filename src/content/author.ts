import type { QuizQuestion } from '@/data/quiz';

/** Compact question builder so a lesson's bank reads as a table. `correct` is the index of the right option. */
export function question(lessonId: string, n: number, prompt: string, options: string[], correct: number, explanation: string, tip?: string): QuizQuestion {
  return {
    id: `${lessonId}-q${n}`,
    prompt,
    options,
    correct,
    xp: 10,
    tip,
    explanation: [{ text: explanation }],
  };
}

/** Builds a lesson's question list from `[prompt, options, correct, explanation, tip?]` rows. */
export function questions(lessonId: string, rows: [string, string[], number, string, string?][]): QuizQuestion[] {
  return rows.map(([prompt, options, correct, explanation, tip], i) => question(lessonId, i + 1, prompt, options, correct, explanation, tip));
}
