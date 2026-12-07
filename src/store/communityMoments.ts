import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from './storage';

interface CommunityMomentsStore {
  /** The unread count the bell last showed (null before the server ever answered on this phone). */
  unreadSeen: number | null;
  /** The rank you last saw on each weekly board ("path:week" → rank). */
  ranks: Record<string, number>;
  /** The day the podium last did its crown moment. */
  podiumDay: string | null;
  setUnreadSeen: (n: number) => void;
  setRank: (key: string, rank: number) => void;
  setPodiumDay: (day: string) => void;
  reset: () => void;
}

/** What the Community screens already celebrated (canvas "BoshPlus Community redesign", animation boards). Phone only; wiped with the account. */
export const useCommunityMoments = create<CommunityMomentsStore>()(
  persist(
    (set) => ({
      unreadSeen: null,
      ranks: {},
      podiumDay: null,
      setUnreadSeen: (unreadSeen) => set({ unreadSeen }),
      // Only the last few weeks are kept.
      setRank: (key, rank) => set((s) => ({ ranks: Object.fromEntries([...Object.entries(s.ranks).filter(([k]) => k !== key).slice(-7), [key, rank]]) })),
      setPodiumDay: (podiumDay) => set({ podiumDay }),
      reset: () => set({ unreadSeen: null, ranks: {}, podiumDay: null }),
    }),
    { name: 'boshplus-community-moments', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ unreadSeen: s.unreadSeen, ranks: s.ranks, podiumDay: s.podiumDay }) },
  ),
);
