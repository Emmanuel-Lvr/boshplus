import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { NO_MOMENTS_SEEN, type MomentsSeen } from '@/lib/home-moments';
import { appStorage } from './storage';

interface HomeMomentsStore {
  seen: MomentsSeen;
  record: (seen: MomentsSeen) => void;
  /** The This Week flames lit up on `day`. */
  markWeek: (day: string) => void;
  reset: () => void;
}

/** What Home has already celebrated (see src/lib/home-moments.ts). Kept on this phone only; wiped with the account. */
export const useHomeMoments = create<HomeMomentsStore>()(
  persist(
    (set) => ({
      seen: NO_MOMENTS_SEEN,
      record: (seen) => set({ seen }),
      markWeek: (day) => set((s) => ({ seen: { ...s.seen, weekOn: day } })),
      reset: () => set({ seen: NO_MOMENTS_SEEN }),
    }),
    { name: 'boshplus-home-moments', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ seen: s.seen }) },
  ),
);
