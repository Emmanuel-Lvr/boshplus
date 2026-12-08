import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from './storage';

/** Days kept: enough for any run the week strip and its counter can show without growing for ever. */
const KEEP = 120;

interface DailyQuestionStore {
  /** The days (`YYYY-MM-DD`) a daily question was answered on this phone, oldest first. */
  days: string[];
  /** Records that today's question was answered (once a day, whatever the answer). */
  markAnswered: (day: string) => void;
  reset: () => void;
}

/** Ollie's question of the day: which days it was answered, for the "in a row" count. Phone only; wiped with the account. */
export const useDailyQuestion = create<DailyQuestionStore>()(
  persist(
    (set) => ({
      days: [],
      markAnswered: (day) => set((s) => (s.days.includes(day) ? s : { days: [...s.days, day].sort().slice(-KEEP) })),
      reset: () => set({ days: [] }),
    }),
    { name: 'boshplus-daily-question', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ days: s.days }) },
  ),
);
