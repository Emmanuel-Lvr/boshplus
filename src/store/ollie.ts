import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { dayKey } from '@/lib/progress';
import { endOfDay, type NudgeHistory, type NudgeId } from '@/lib/nudges';
import { appStorage } from './storage';

interface OllieState {
  lastShown: Partial<Record<NudgeId, number>>;
  snoozedUntil: Partial<Record<NudgeId, number>>;
  lastAnyAt: number;
  /** The local day `count` was counted for. */
  day: string;
  /** Tips shown on `day`. */
  count: number;
  markShown: (id: NudgeId, now: number) => void;
  /** The student closed this tip: today for most, for good for the welcome. */
  dismiss: (id: NudgeId, now: number) => void;
}

/** What Professor Ollie has already said to this student (kept on the phone), so the same tip is not repeated and the day's limit holds. */
export const useOllieStore = create<OllieState>()(
  persist(
    (set) => ({
      lastShown: {},
      snoozedUntil: {},
      lastAnyAt: 0,
      day: '',
      count: 0,
      markShown: (id, now) =>
        set((s) => {
          const today = dayKey(new Date(now));
          return { lastShown: { ...s.lastShown, [id]: now }, lastAnyAt: now, day: today, count: (s.day === today ? s.count : 0) + 1 };
        }),
      dismiss: (id, now) => set((s) => ({ snoozedUntil: { ...s.snoozedUntil, [id]: id === 'welcome' ? Number.MAX_SAFE_INTEGER : endOfDay(now) } })),
    }),
    { name: 'boshplus-ollie', storage: createJSONStorage(() => appStorage) },
  ),
);

/** The store as the rules in src/lib/nudges.ts want it. */
export function nudgeHistory(now: number): NudgeHistory {
  const s = useOllieStore.getState();
  return { lastShown: s.lastShown, snoozedUntil: s.snoozedUntil, lastAnyAt: s.lastAnyAt, shownToday: s.day === dayKey(new Date(now)) ? s.count : 0 };
}
