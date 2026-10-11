import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import { clampFile } from './edit';

/** What the coding challenges remember between visits, on this phone only: the student's draft and what they have solved. */

interface ChallengeState {
  /** The code the student has written for each challenge (the starter is used until they type). */
  drafts: Record<string, string>;
  /** Challenge id -> when it was first solved. */
  solved: Record<string, number>;
  /** Checks that did not solve it yet, per challenge (to offer a worked answer after a few tries). */
  misses: Record<string, number>;

  setDraft: (id: string, code: string) => void;
  /** A check that failed. */
  recordMiss: (id: string) => void;
  /** A check that passed. Returns true the first time only (that is when it pays XP). */
  recordSolved: (id: string) => boolean;
  /** Starts again from the starter. */
  clearDraft: (id: string) => void;
  reset: () => void;
}

/** Failed checks before a worked answer is offered. */
export const MISSES_FOR_ANSWER = 3;

export const useChallengeStore = create<ChallengeState>()(
  persist(
    (set, get) => ({
      drafts: {},
      solved: {},
      misses: {},

      setDraft: (id, code) => set((s) => (s.drafts[id] === code ? s : { drafts: { ...s.drafts, [id]: clampFile(code) } })),
      recordMiss: (id) => set((s) => ({ misses: { ...s.misses, [id]: (s.misses[id] ?? 0) + 1 } })),
      recordSolved: (id) => {
        const first = get().solved[id] === undefined;
        if (first) set((s) => ({ solved: { ...s.solved, [id]: Date.now() }, misses: { ...s.misses, [id]: 0 } }));
        return first;
      },
      clearDraft: (id) =>
        set((s) => {
          const { [id]: _gone, ...rest } = s.drafts;
          return { drafts: rest, misses: { ...s.misses, [id]: 0 } };
        }),
      reset: () => set({ drafts: {}, solved: {}, misses: {} }),
    }),
    {
      name: 'boshplus-code-challenges',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ drafts: s.drafts, solved: s.solved, misses: s.misses }),
    },
  ),
);
