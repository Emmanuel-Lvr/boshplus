import { appStorage } from './storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { dayKey } from '@/lib/progress';

/** A question kept whole, for ones that are not in a fixed bank (the AI writes new questions, so a reference could never be looked up again). */
export interface MistakeQuestion {
  prompt: string;
  options: string[];
  /** Index into `options`. */
  correct: number;
  explanation: string;
  hint?: string;
}

/** What is saved with a mistake when the question is not in a fixed bank. */
export interface MistakeSnapshot {
  question: MistakeQuestion;
  subjectId?: string;
  /** Where it came from, in words: a lesson's title, "Mixed practice", a practice paper. */
  label: string;
}

/** Most mistakes kept with a saved question (the oldest go first), so the synced document stays a sensible size. */
export const MAX_SAVED_MISTAKES = 300;

/** A question the student got wrong, remembered until they answer it correctly in review. */
export interface Mistake extends Partial<MistakeSnapshot> {
  /** `${paperId}:${questionId}` — unique across papers (question ids repeat between years). */
  key: string;
  /** A past paper's id, or for an AI-written question the key of the bank it came from (it starts with the academic path). */
  paperId: string;
  questionId: string;
  /** Option index of the most recent wrong answer. */
  lastPicked: number;
  /** How many times it has been answered wrongly. */
  wrongCount: number;
  addedAt: number;
}

export interface ReviewSummary {
  fixed: number;
  total: number;
  /** One of the questions just fixed, for the "mistake fixed" moment. */
  example?: { subject: string; question: string; was: string; now: string };
}

interface MistakesState {
  items: Record<string, Mistake>;
  /** Shown once on the Fix my mistakes screen after a review session. */
  lastReview: ReviewSummary | null;
  /** How many mistakes were fixed on the last day any was, for the Practice tab's goal-done card. This phone only. */
  fixedToday: { day: string; n: number } | null;
  /** Called when a question is answered wrongly (in a paper or in review). */
  record: (paperId: string, questionId: string, picked: number, snapshot?: MistakeSnapshot) => void;
  /** Called when a question is answered correctly in review: it is cleared from the bank. */
  clear: (key: string) => void;
  setLastReview: (summary: ReviewSummary | null) => void;
}

export const mistakeKey = (paperId: string, questionId: string) => `${paperId}:${questionId}`;

export const useMistakesStore = create<MistakesState>()(
  persist(
    (set) => ({
      items: {},
      lastReview: null,
      fixedToday: null,
      record: (paperId, questionId, picked, snapshot) =>
        set((s) => {
          const key = mistakeKey(paperId, questionId);
          const prev = s.items[key];
          const items: Record<string, Mistake> = {
            ...s.items,
            [key]: {
              key,
              paperId,
              questionId,
              lastPicked: picked,
              wrongCount: (prev?.wrongCount ?? 0) + 1,
              addedAt: prev?.addedAt ?? Date.now(),
              // A question that was saved whole stays saved whole.
              ...(snapshot ?? (prev?.question ? { question: prev.question, subjectId: prev.subjectId, label: prev.label } : {})),
            },
          };
          const saved = Object.values(items).filter((m) => m.question);
          if (saved.length > MAX_SAVED_MISTAKES) {
            for (const m of saved.sort((a, b) => a.addedAt - b.addedAt).slice(0, saved.length - MAX_SAVED_MISTAKES)) delete items[m.key];
          }
          return { items };
        }),
      clear: (key) =>
        set((s) => {
          if (!s.items[key]) return s;
          const { [key]: _removed, ...rest } = s.items;
          const today = dayKey();
          return { items: rest, fixedToday: { day: today, n: (s.fixedToday?.day === today ? s.fixedToday.n : 0) + 1 } };
        }),
      setLastReview: (lastReview) => set({ lastReview }),
    }),
    {
      name: 'boshplus-mistakes',
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ items: s.items, fixedToday: s.fixedToday }),
    },
  ),
);
