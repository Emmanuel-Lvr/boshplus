import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { RatingState } from '@/lib/rating';
import { appStorage } from './storage';

interface RatingStore extends RatingState {
  /** "Not now" on the card or the sheet. */
  dismiss: (today: string) => void;
  /** They went to the store (4 or 5 stars). */
  markRated: () => void;
  /** They sent a private note (1 to 3 stars). */
  markSent: () => void;
}

/** Whether Home may still ask for a rating (see src/lib/rating.ts). Kept on this phone only. */
export const useRatingStore = create<RatingStore>()(
  persist(
    (set) => ({
      status: 'new',
      dismissals: 0,
      dismissedOn: null,
      dismiss: (today) => set((s) => ({ dismissals: s.dismissals + 1, dismissedOn: today })),
      markRated: () => set({ status: 'rated' }),
      markSent: () => set({ status: 'sent' }),
    }),
    { name: 'boshplus-rating', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ status: s.status, dismissals: s.dismissals, dismissedOn: s.dismissedOn }) },
  ),
);
