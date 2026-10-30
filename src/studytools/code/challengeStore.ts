import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import type { Challenge } from './challenges';
import { clampFile } from './edit';

/** What the coding challenges remember between visits, on this phone only: the student's draft and what they have solved. */

interface ChallengeState {
  /** The code the student has written for each challenge (the starter is used until they type). */
  drafts: Record<string, string>;
  /** Challenge id -> when it was first solved. */
  solved: Record<string, number>;
  /** Checks that did not solve it yet, per challenge (to offer a worked answer after a few tries). */
  misses: Record<string, number>;
  /** Puzzles put in order (challenge id -> when), and "what does it print" questions answered right (question id -> when). */
  arranged: Record<string, number>;
  answered: Record<string, number>;
  /** Questions answered wrong and not yet right again (id -> when), so they come back first. */
  missed: Record<string, number>;
  /** Challenges the AI wrote for this student (each one was checked against its own worked answer first), newest first. */
  generated: Challenge[];

  setDraft: (id: string, code: string) => void;
  /** A check that failed. */
  recordMiss: (id: string) => void;
  /** A check that passed. Returns true the first time only (that is when it pays XP). */
  recordSolved: (id: string) => boolean;
  /** Starts again from the starter. */
  clearDraft: (id: string) => void;
  /** A puzzle put in order. Returns true the first time only (that is when it pays XP). */
  recordArranged: (id: string) => boolean;
  /** A question answered right. Returns true the first time only (and clears it from the ones to review). */
  recordAnswered: (id: string) => boolean;
  /** A question answered wrong: it is asked again soon. */
  recordMissed: (id: string) => void;
  /** Keeps a challenge the AI wrote. */
  addGenerated: (challenge: Challenge) => void;
  removeGenerated: (id: string) => void;
  reset: () => void;
}

/** Failed checks before a worked answer is offered. */
export const MISSES_FOR_ANSWER = 3;
/** How many written-for-you challenges are kept (the oldest go first). */
export const MAX_GENERATED = 24;

export const useChallengeStore = create<ChallengeState>()(
  persist(
    (set, get) => ({
      drafts: {},
      solved: {},
      misses: {},
      generated: [],
      arranged: {},
      answered: {},
      missed: {},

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
      recordArranged: (id) => {
        const first = get().arranged[id] === undefined;
        if (first) set((s) => ({ arranged: { ...s.arranged, [id]: Date.now() } }));
        return first;
      },
      recordAnswered: (id) => {
        const first = get().answered[id] === undefined;
        set((s) => {
          const { [id]: _cleared, ...missed } = s.missed;
          return { answered: first ? { ...s.answered, [id]: Date.now() } : s.answered, missed };
        });
        return first;
      },
      recordMissed: (id) => set((s) => ({ missed: { ...s.missed, [id]: Date.now() } })),
      addGenerated: (challenge) => set((s) => ({ generated: [challenge, ...s.generated.filter((c) => c.id !== challenge.id)].slice(0, MAX_GENERATED) })),
      removeGenerated: (id) => set((s) => ({ generated: s.generated.filter((c) => c.id !== id) })),
      reset: () => set({ drafts: {}, solved: {}, misses: {}, generated: [], arranged: {}, answered: {}, missed: {} }),
    }),
    {
      name: 'boshplus-code-challenges',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ drafts: s.drafts, solved: s.solved, misses: s.misses, generated: s.generated, arranged: s.arranged, answered: s.answered, missed: s.missed }),
    },
  ),
);
