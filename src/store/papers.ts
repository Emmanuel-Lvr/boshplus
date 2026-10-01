import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface PaperResult {
  correct: number;
  total: number;
}

export interface PaperAttempt extends PaperResult {
  paperId: string;
  /** Selected option index per question, in order. */
  answers: number[];
  seconds: number;
}

interface PapersState {
  /** Best result per paper id. */
  best: Record<string, PaperResult>;
  /** The most recent finished attempt, read by the results screen. */
  last: PaperAttempt | null;
  finish: (attempt: PaperAttempt) => void;
}

export const usePapersStore = create<PapersState>()(
  persist(
    (set) => ({
      best: {},
      last: null,
      finish: (attempt) =>
        set((s) => {
          const prev = s.best[attempt.paperId];
          const better = !prev || attempt.correct / attempt.total > prev.correct / prev.total;
          return {
            last: attempt,
            best: better ? { ...s.best, [attempt.paperId]: { correct: attempt.correct, total: attempt.total } } : s.best,
          };
        }),
    }),
    {
      name: 'boshplus-papers',
      storage: createJSONStorage(() => AsyncStorage),
      // Only best scores are remembered; the last attempt is just a hand-off to the results screen.
      partialize: (s) => ({ best: s.best }),
    },
  ),
);
