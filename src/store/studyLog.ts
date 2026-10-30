import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { dayKey } from '@/lib/progress';
import { claimCelebration, NOTHING_CELEBRATED, type Celebrated, type Celebration } from '@/lib/goal-celebration';
import { clampGoal, DEFAULT_GOAL, minutesOf, type MinutesByDay } from '@/lib/study-time';
import { useUserStore } from './user';
import { appStorage } from './storage';

/**
 * Time is kept per phone, like XP (see `earnedLedger`): each phone only writes its own entry for a day, so two phones that
 * were studied on the same day add up when they sync instead of one hiding the other. An entry is `[seconds, savedAt]`;
 * when two copies of the same phone's entry meet (an older sync), the later `savedAt` wins, which is what lets "clear this
 * day" survive a sync.
 */
export type DeviceTime = [seconds: number, at: number];

/** What was recorded for one day. */
export interface StudyDay {
  by: Record<string, DeviceTime>;
  /** A short note the student wrote about the day, and when (the later one wins between phones). */
  note?: string;
  noteAt?: number;
}

interface StudyLogState {
  days: Record<string, StudyDay>;
  /** Weekly goal in minutes, and when it was set (the later one wins between phones). */
  weeklyGoal: number;
  goalAt: number;
  /** Which goal and best-day celebrations were already shown (synced, so a second phone does not show them again). */
  celebrated: Celebrated;
  /** Records a celebration as shown. */
  claim: (c: Celebration) => void;
  /** Adds time spent studying right now (to today, by the phone's clock). */
  addSeconds: (seconds: number, now?: Date) => void;
  /** Sets how much time a day has in total, by hand ("I studied 45 minutes with a friend"); this phone's entry takes up the difference. */
  setMinutes: (key: string, minutes: number) => void;
  setNote: (key: string, note: string) => void;
  setWeeklyGoal: (minutes: number) => void;
  reset: () => void;
}

/** About a year and a bit of days is kept; the heat map needs half of that. */
export const KEEP_DAYS = 400;
export const MAX_DAY_MINUTES = 16 * 60;
export const MAX_NOTE = 200;

/** Seconds a day holds across all phones. */
export const secOf = (day: StudyDay | undefined): number => (day ? Object.values(day.by).reduce((n, e) => n + e[0], 0) : 0);

const prune = (days: Record<string, StudyDay>): Record<string, StudyDay> => {
  const keys = Object.keys(days).sort();
  return keys.length <= KEEP_DAYS ? days : Object.fromEntries(keys.slice(-KEEP_DAYS).map((k) => [k, days[k]]));
};

const device = () => useUserStore.getState().deviceId;

export const useStudyLog = create<StudyLogState>()(
  persist(
    (set) => ({
      days: {},
      weeklyGoal: DEFAULT_GOAL,
      goalAt: 0,
      celebrated: NOTHING_CELEBRATED,
      claim: (c) => set((s) => ({ celebrated: claimCelebration(s.celebrated, c) })),
      addSeconds: (seconds, now = new Date()) => {
        const add = Math.floor(seconds);
        if (!(add > 0)) return;
        const key = dayKey(now);
        const me = device();
        set((s) => {
          const day = s.days[key] ?? { by: {} };
          const mine = day.by[me]?.[0] ?? 0;
          const room = MAX_DAY_MINUTES * 60 - secOf(day);
          if (room <= 0) return s;
          return { days: prune({ ...s.days, [key]: { ...day, by: { ...day.by, [me]: [mine + Math.min(add, room), now.getTime()] } } }) };
        });
      },
      setMinutes: (key, minutes) =>
        set((s) => {
          const me = device();
          const target = Math.min(Math.max(0, Math.round(minutes)), MAX_DAY_MINUTES) * 60;
          const day = s.days[key] ?? { by: {} };
          const others = Object.entries(day.by).reduce((n, [id, e]) => (id === me ? n : n + e[0]), 0);
          const mine = Math.max(0, target - others);
          // Time other phones recorded cannot be undone from here; this phone's share takes up what is left of the target.
          return { days: prune({ ...s.days, [key]: { ...day, by: { ...day.by, [me]: [mine, Date.now()] } } }) };
        }),
      setNote: (key, note) =>
        set((s) => {
          const text = note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);
          const { note: _old, noteAt: _at, ...rest } = s.days[key] ?? { by: {} };
          // An emptied note is kept as a dated blank, so it wins over an older note on another phone (and a cleared day stays as a
          // dated zero for the same reason): forgetting them would let the older copy come back when the phones sync.
          return { days: prune({ ...s.days, [key]: { ...rest, note: text, noteAt: Date.now() } }) };
        }),
      setWeeklyGoal: (minutes) => set({ weeklyGoal: clampGoal(minutes), goalAt: Date.now() }),
      reset: () => set({ days: {}, weeklyGoal: DEFAULT_GOAL, goalAt: 0, celebrated: NOTHING_CELEBRATED }),
    }),
    {
      name: 'boshplus-study-log',
      version: 2,
      storage: createJSONStorage(() => appStorage),
      // Version 1 (never released) kept one total per day with no phone in it; it cannot be merged, so it is dropped.
      migrate: () => ({ days: {}, weeklyGoal: DEFAULT_GOAL, goalAt: 0, celebrated: NOTHING_CELEBRATED }),
      partialize: (s) => ({ days: s.days, weeklyGoal: s.weeklyGoal, goalAt: s.goalAt, celebrated: s.celebrated }),
    },
  ),
);

/** Whole minutes by day, for the pure helpers. */
export const minutesByDay = (days: Record<string, StudyDay>): MinutesByDay => Object.fromEntries(Object.entries(days).map(([k, d]) => [k, minutesOf(secOf(d))]));
