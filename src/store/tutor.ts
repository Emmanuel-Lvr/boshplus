import { appStorage } from './storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic';
import { dayKey } from '@/lib/progress';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Epoch milliseconds. */
  at: number;
  /** A failed request shown in the chat. Never sent back to the tutor as history. */
  error?: boolean;
  /** The student's verdict on a reply, kept on the phone. */
  rating?: 'up' | 'down';
}

/**
 * The free daily limits (tutor questions and practice sets) are switched off for now: while the app is being tried
 * out, nothing stops a student. Set this to `true` to bring them back; the counters keep running either way.
 */
export const FREE_LIMITS_ENABLED = false;

/** Free students get this many tutor questions a day; Premium is unlimited. */
export const FREE_TUTOR_QUESTIONS_PER_DAY = 10;
/** Free students can start this many AI practice sets a day; Premium is unlimited. */
export const FREE_PRACTICE_SETS_PER_DAY = 3;
const KEEP_MESSAGES = 40;

interface TutorState {
  /** One conversation per academic path: the tutor never mixes paths. */
  threads: Partial<Record<AcademicPath, ChatMessage[]>>;
  usage: { day: string; count: number };
  /** AI practice sets started today. */
  practice: { day: string; count: number };
  add: (path: AcademicPath, message: Omit<ChatMessage, 'id' | 'at'>) => ChatMessage;
  /** Removes the trailing failed reply, so a retry does not stack error bubbles. */
  dropTrailingError: (path: AcademicPath) => void;
  clear: (path: AcademicPath) => void;
  /** Forgets every conversation on this phone. */
  clearAll: () => void;
  rate: (path: AcademicPath, id: string, rating: 'up' | 'down' | undefined) => void;
  /** Forgets every conversation except the one for `path` (used when the academic path changes). */
  keepOnly: (path: AcademicPath) => void;
  /** Counts one answered question against today's allowance. */
  consume: () => void;
  /** Counts one practice set against today's allowance. */
  consumePractice: () => void;
}

export const useTutorStore = create<TutorState>()(
  persist(
    (set) => ({
      threads: {},
      usage: { day: dayKey(), count: 0 },
      practice: { day: dayKey(), count: 0 },
      add: (path, message) => {
        const full: ChatMessage = { ...message, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: Date.now() };
        set((s) => ({ threads: { ...s.threads, [path]: [...(s.threads[path] ?? []), full].slice(-KEEP_MESSAGES) } }));
        return full;
      },
      dropTrailingError: (path) =>
        set((s) => {
          const thread = s.threads[path] ?? [];
          return thread.at(-1)?.error ? { threads: { ...s.threads, [path]: thread.slice(0, -1) } } : s;
        }),
      clear: (path) => set((s) => ({ threads: { ...s.threads, [path]: [] } })),
      clearAll: () => set({ threads: {} }),
      rate: (path, id, rating) => set((s) => ({ threads: { ...s.threads, [path]: (s.threads[path] ?? []).map((m) => (m.id === id ? { ...m, rating } : m)) } })),
      keepOnly: (path) => set((s) => ({ threads: s.threads[path] ? { [path]: s.threads[path] } : {} })),
      consume: () =>
        set((s) => {
          const today = dayKey();
          return { usage: { day: today, count: (s.usage.day === today ? s.usage.count : 0) + 1 } };
        }),
      consumePractice: () =>
        set((s) => {
          const today = dayKey();
          return { practice: { day: today, count: (s.practice.day === today ? s.practice.count : 0) + 1 } };
        }),
    }),
    { name: 'boshplus-tutor', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ threads: s.threads, usage: s.usage, practice: s.practice }) },
  ),
);

/** Questions left today; Infinity for Premium. */
export const questionsLeft = (usage: { day: string; count: number }, premium: boolean): number =>
  premium || !FREE_LIMITS_ENABLED ? Infinity : Math.max(0, FREE_TUTOR_QUESTIONS_PER_DAY - (usage.day === dayKey() ? usage.count : 0));

/** Practice sets left today; Infinity for Premium. */
export const practiceLeft = (practice: { day: string; count: number } | undefined, premium: boolean): number =>
  premium || !FREE_LIMITS_ENABLED ? Infinity : Math.max(0, FREE_PRACTICE_SETS_PER_DAY - (practice && practice.day === dayKey() ? practice.count : 0));
