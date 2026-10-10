import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { nextState, type CardState, type Grade } from '@/srs/schedule';

import { appStorage } from './storage';

interface RevisionState {
  /** What the student's answers have made of each card, by card id. A card with no entry has not been seen. */
  cards: Record<string, CardState>;
  /** Records an answer. `today` is a local `YYYY-MM-DD`. Returns the new state. */
  grade: (cardId: string, grade: Grade, today: string) => CardState;
  reset: () => void;
}

export const useRevisionStore = create<RevisionState>()(
  persist(
    (set, get) => ({
      cards: {},
      grade: (cardId, grade, today) => {
        const next = nextState(get().cards[cardId], grade, today);
        set((s) => ({ cards: { ...s.cards, [cardId]: next } }));
        return next;
      },
      reset: () => set({ cards: {} }),
    }),
    {
      name: 'boshplus-revision',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ cards: s.cards }),
    },
  ),
);
