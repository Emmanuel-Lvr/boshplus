import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import type { Book, Paper } from './types';

/**
 * What a student keeps from the Explore area: saved books and papers, and the scores of the trivia quizzes they took.
 * Kept on this phone only.
 */

export interface QuizRecord {
  id: string;
  /** When it was finished (ms). */
  at: number;
  topic: string;
  level: string;
  kind: string;
  total: number;
  correct: number;
  /** Seconds it took. */
  seconds: number;
  timed: boolean;
}

const MAX_SAVED = 200;
const MAX_HISTORY = 100;

interface EduStore {
  books: Book[];
  papers: Paper[];
  quizzes: QuizRecord[];
  toggleBook: (book: Book) => void;
  togglePaper: (paper: Paper) => void;
  addQuiz: (record: Omit<QuizRecord, 'id' | 'at'>, now?: number) => void;
  clearQuizzes: () => void;
}

const bookKey = (book: Pick<Book, 'source' | 'id'>) => `${book.source}:${book.id}`;
const paperKey = (paper: Pick<Paper, 'source' | 'id'>) => `${paper.source}:${paper.id}`;

export const useEduStore = create<EduStore>()(
  persist(
    (set) => ({
      books: [],
      papers: [],
      quizzes: [],
      toggleBook: (book) =>
        set((state) => {
          const key = bookKey(book);
          const without = state.books.filter((b) => bookKey(b) !== key);
          return { books: without.length < state.books.length ? without : [book, ...state.books].slice(0, MAX_SAVED) };
        }),
      togglePaper: (paper) =>
        set((state) => {
          const key = paperKey(paper);
          const without = state.papers.filter((p) => paperKey(p) !== key);
          return { papers: without.length < state.papers.length ? without : [paper, ...state.papers].slice(0, MAX_SAVED) };
        }),
      addQuiz: (record, now = Date.now()) => set((state) => ({ quizzes: [{ ...record, id: `${now}-${state.quizzes.length}`, at: now }, ...state.quizzes].slice(0, MAX_HISTORY) })),
      clearQuizzes: () => set({ quizzes: [] }),
    }),
    { name: 'boshplus-explore', version: 1, storage: createJSONStorage(() => appStorage) },
  ),
);

export const isBookSaved = (books: Book[], book: Pick<Book, 'source' | 'id'>) => books.some((b) => bookKey(b) === bookKey(book));
export const isPaperSaved = (papers: Paper[], paper: Pick<Paper, 'source' | 'id'>) => papers.some((p) => paperKey(p) === paperKey(paper));

/** Best score (as a share of 1) and how many quizzes, for the Quiz Centre's summary. */
export function quizSummary(quizzes: QuizRecord[]): { taken: number; best: number; average: number } {
  if (quizzes.length === 0) return { taken: 0, best: 0, average: 0 };
  const shares = quizzes.map((q) => (q.total > 0 ? q.correct / q.total : 0));
  return { taken: quizzes.length, best: Math.max(...shares), average: shares.reduce((a, b) => a + b, 0) / shares.length };
}
