import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from './storage';

interface AppMomentsStore {
  /** The next lesson each course's Learn path last showed as "now" (course key → lesson id). */
  pathNow: Record<string, string>;
  /** True once this phone has played the Premium unlock for the account's current Premium. */
  premiumCelebrated: boolean;
  /** One-off moments already played on this phone ("exam:<id>", "plan:<day>"…), newest last. */
  seen: string[];
  markSeen: (key: string) => void;
  setPathNow: (key: string, lesson: string) => void;
  setPremiumCelebrated: (on: boolean) => void;
  reset: () => void;
}

/** What the app's big moments (canvas "BoshPlus app animations") already played. Phone only; wiped with the account. */
export const useAppMoments = create<AppMomentsStore>()(
  persist(
    (set) => ({
      pathNow: {},
      premiumCelebrated: false,
      seen: [],
      markSeen: (key) => set((s) => (s.seen.includes(key) ? s : { seen: [...s.seen, key].slice(-80) })),
      // Only a handful of courses are kept.
      setPathNow: (key, lesson) => set((s) => ({ pathNow: Object.fromEntries([...Object.entries(s.pathNow).filter(([k]) => k !== key).slice(-11), [key, lesson]]) })),
      setPremiumCelebrated: (premiumCelebrated) => set({ premiumCelebrated }),
      reset: () => set({ pathNow: {}, premiumCelebrated: false, seen: [] }),
    }),
    { name: 'boshplus-app-moments', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ pathNow: s.pathNow, premiumCelebrated: s.premiumCelebrated, seen: s.seen }) },
  ),
);

/**
 * A one-off moment: true when the moment with this key has not played on this phone yet (it is then recorded as played), with
 * a way to put it away when it is done. A null key never plays.
 */
export function useOnceMoment(key: string | null): [boolean, () => void] {
  const [on, setOn] = useState(() => !!key && !useAppMoments.getState().seen.includes(key));
  useEffect(() => {
    if (key && on) useAppMoments.getState().markSeen(key);
  }, [key, on]);
  return [on, () => setOn(false)];
}
