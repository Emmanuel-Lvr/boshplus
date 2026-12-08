/**
 * What the Practical Lab keeps on this phone: the practical notebook, how each practical skill is going, the XP it has given,
 * and whether today's lab challenge is done. Wiped on sign-out with the rest of the student's study data.
 */

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';
import { dayKey } from '@/lib/progress';
import { useUserStore } from '@/store/user';

export type PracticalKind = 'titration' | 'qualitative' | 'circuit' | 'pendulum' | 'food' | 'plan' | 'stations' | 'plot' | 'tests' | 'scope' | 'steps';
export type LabSubject = 'chemistry' | 'physics' | 'biology';
export type PracticalSkill = 'reading' | 'tables' | 'graphs' | 'errors';

export interface NotebookEntry {
  id: string;
  kind: PracticalKind;
  title: string;
  subject: LabSubject;
  at: number;
  score: number;
  max: number;
  /** One line: "mean titre 24.13 cm³". */
  summary: string;
  /** The results, line by line, for the shared PDF. */
  details: string[];
}

/** How many of the latest tries count for a skill. */
export const SKILL_WINDOW = 12;
/** The most XP the lab gives in one day, so it cannot be farmed. */
export const DAILY_XP_CAP = 200;
export const CHALLENGE_XP = 40;
const MAX_ENTRIES = 60;

interface PracticalState {
  entries: NotebookEntry[];
  skills: Record<PracticalSkill, number[]>;
  xpTotal: number;
  xpDay: { day: string; xp: number };
  challengeDay: string | null;
  /** The last mean titre (for the uncertainty screen). */
  lastTitre: number | null;
  /** The practical opened last (a catalogue id) and a line on how far it got, for "Pick up where you left off". */
  lastOpened: { id: string; at: number; line: string } | null;
  markOpened: (id: string, line: string) => void;
  addEntry: (entry: Omit<NotebookEntry, 'id' | 'at'>) => void;
  recordSkill: (skill: PracticalSkill, ok: boolean) => void;
  setLastTitre: (titre: number) => void;
  reset: () => void;
}

const initial = {
  entries: [] as NotebookEntry[],
  skills: { reading: [], tables: [], graphs: [], errors: [] } as Record<PracticalSkill, number[]>,
  xpTotal: 0,
  xpDay: { day: '', xp: 0 },
  challengeDay: null as string | null,
  lastTitre: null as number | null,
  lastOpened: null as { id: string; at: number; line: string } | null,
};

let counter = 0;

export const usePracticalStore = create<PracticalState>()(
  persist(
    (set) => ({
      ...initial,
      addEntry: (entry) =>
        set((s) => {
          counter += 1;
          const full: NotebookEntry = { ...entry, id: `${Date.now().toString(36)}-${counter}`, at: Date.now() };
          return { entries: [full, ...s.entries].slice(0, MAX_ENTRIES) };
        }),
      recordSkill: (skill, ok) => set((s) => ({ skills: { ...s.skills, [skill]: [...(s.skills[skill] ?? []), ok ? 1 : 0].slice(-SKILL_WINDOW) } })),
      setLastTitre: (lastTitre) => set({ lastTitre: Number.isFinite(lastTitre) ? lastTitre : null }),
      markOpened: (id, line) => set({ lastOpened: { id, at: Date.now(), line } }),
      reset: () => set({ ...initial, skills: { reading: [], tables: [], graphs: [], errors: [] } }),
    }),
    {
      name: 'boshplus-practical-lab',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ entries: s.entries, skills: s.skills, xpTotal: s.xpTotal, xpDay: s.xpDay, challengeDay: s.challengeDay, lastTitre: s.lastTitre, lastOpened: s.lastOpened }),
    },
  ),
);

/** A skill as a percentage of its latest tries, or null before the first try. */
export function skillPercent(results: number[] | undefined): number | null {
  if (!results || results.length === 0) return null;
  return Math.round((results.reduce((a, b) => a + b, 0) / results.length) * 100);
}

/**
 * Gives lab XP to the student (it counts towards their total XP), up to the daily cap. Returns what was actually given, so
 * a screen never claims more than was added.
 */
export function awardLabXp(xp: number, today: string = dayKey()): number {
  if (!(xp > 0)) return 0;
  const s = usePracticalStore.getState();
  const used = s.xpDay.day === today ? s.xpDay.xp : 0;
  const given = Math.max(0, Math.min(Math.round(xp), DAILY_XP_CAP - used));
  if (given === 0) return 0;
  usePracticalStore.setState({ xpTotal: s.xpTotal + given, xpDay: { day: today, xp: used + given } });
  useUserStore.getState().grantXp(given);
  return given;
}

/** Marks today's lab challenge done and gives its XP, once a day. Returns the XP given (0 when already done today). */
export function claimLabChallenge(today: string = dayKey()): number {
  if (usePracticalStore.getState().challengeDay === today) return 0;
  usePracticalStore.setState({ challengeDay: today });
  return awardLabXp(CHALLENGE_XP, today);
}
