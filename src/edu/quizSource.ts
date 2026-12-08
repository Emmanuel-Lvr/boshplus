import { eduGet } from './client';
import type { SourceCredit, TriviaQuestion } from './types';

/**
 * Where the Quiz Centre gets its questions. Today there is one source: general-knowledge trivia from the Open Trivia
 * Database. It is NOT examination material and is never shown as such.
 *
 * A native bank of Cameroon examination questions (GCE, BAC, BEPC, HND, BTS) plugs in here later as a second `QuizSource`
 * with `official: true`: the screen only knows this interface, so nothing else has to change.
 */

export interface QuizTopic {
  id: string;
  label: string;
  icon: string;
}

export interface QuizRequest {
  topic: string;
  level: 'any' | 'easy' | 'medium' | 'hard';
  kind: 'any' | 'multiple' | 'boolean';
  count: number;
}

export interface QuizSource {
  id: string;
  name: string;
  /** true only for real past examination questions. Trivia is false, and the screen says so. */
  official: boolean;
  /** One plain sentence shown with every quiz from this source. */
  notice: string;
  topics: QuizTopic[];
  load: (request: QuizRequest, signal?: AbortSignal) => Promise<{ questions: TriviaQuestion[]; credit: SourceCredit }>;
}

export const TRIVIA_SOURCE: QuizSource = {
  id: 'openTrivia',
  name: 'General knowledge',
  official: false,
  notice: 'General-knowledge trivia for fun. These are not examination questions.',
  topics: [
    { id: 'general', label: 'General knowledge', icon: 'lightbulb' },
    { id: 'science', label: 'Science', icon: 'science' },
    { id: 'maths', label: 'Mathematics', icon: 'calculate' },
    { id: 'history', label: 'History', icon: 'history_edu' },
    { id: 'geography', label: 'Geography', icon: 'public' },
    { id: 'computers', label: 'Computers', icon: 'terminal' },
  ],
  load: async (request, signal) => {
    const answer = await eduGet<{ questions: TriviaQuestion[] }>('openTrivia.quiz', { ...request }, { signal, fresh: true });
    return { questions: answer.data.questions, credit: answer.source };
  },
};

/** Every source the Quiz Centre can use. The Cameroon examination bank joins this list when it exists. */
export const QUIZ_SOURCES: readonly QuizSource[] = [TRIVIA_SOURCE];

/** Marks one finished quiz: how many of the chosen answers were right. */
export function markQuiz(questions: Pick<TriviaQuestion, 'answer'>[], chosen: (number | null)[]): { correct: number; total: number } {
  let correct = 0;
  questions.forEach((q, i) => {
    if (chosen[i] === q.answer) correct += 1;
  });
  return { correct, total: questions.length };
}
