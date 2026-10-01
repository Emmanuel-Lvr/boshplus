import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** A question the student got wrong, remembered until they answer it correctly in review. */
export interface Mistake {
  /** `${paperId}:${questionId}` — unique across papers (question ids repeat between years). */
  key: string;
  paperId: string;
  questionId: string;
  /** Option index of the most recent wrong answer. */
  lastPicked: number;
  /** How many times it has been answered wrongly. */
  wrongCount: number;
  addedAt: number;
}

export interface ReviewSummary {
  fixed: number;
  total: number;
}

interface MistakesState {
  items: Record<string, Mistake>;
  /** Shown once on the My Mistakes screen after a review session. */
  lastReview: ReviewSummary | null;
  /** Called when a question is answered wrongly (in a paper or in review). */
  record: (paperId: string, questionId: string, picked: number) => void;
  /** Called when a question is answered correctly in review: it is cleared from the bank. */
  clear: (key: string) => void;
  setLastReview: (summary: ReviewSummary | null) => void;
}

export const mistakeKey = (paperId: string, questionId: string) => `${paperId}:${questionId}`;

export const useMistakesStore = create<MistakesState>()(
  persist(
    (set) => ({
      items: {},
      lastReview: null,
      record: (paperId, questionId, picked) =>
        set((s) => {
          const key = mistakeKey(paperId, questionId);
          const prev = s.items[key];
          return {
            items: {
              ...s.items,
              [key]: {
                key,
                paperId,
                questionId,
                lastPicked: picked,
                wrongCount: (prev?.wrongCount ?? 0) + 1,
                addedAt: prev?.addedAt ?? Date.now(),
              },
            },
          };
        }),
      clear: (key) =>
        set((s) => {
          if (!s.items[key]) return s;
          const { [key]: _removed, ...rest } = s.items;
          return { items: rest };
        }),
      setLastReview: (lastReview) => set({ lastReview }),
    }),
    {
      name: 'boshplus-mistakes',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items }),
    },
  ),
);
