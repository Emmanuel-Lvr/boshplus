import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { markAsked, mergeBank, type BankEntry, type BankQuestion } from '@/questions/bank';

import { useRevisionStore } from './revision';
import { appStorage } from './storage';

/** The ids, within one bank, of the questions the student's revision schedule is built on (card ids are `<bank key>#<question id>`). */
function scheduledIn(key: string): Set<string> {
  const prefix = `${key}#`;
  return new Set(Object.keys(useRevisionStore.getState().cards).filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length)));
}

interface QuestionBankState {
  /** Saved AI-written questions, by bank key (see `bankKey`). */
  banks: Record<string, BankEntry>;
  /** Adds a freshly written batch to a bank. */
  add: (key: string, incoming: readonly BankQuestion[]) => void;
  /** Records that the student was asked these questions. */
  asked: (key: string, ids: readonly string[]) => void;
  /** Forgets every saved question (when the phone forgets the student). */
  clear: () => void;
}

export const useQuestionBank = create<QuestionBankState>()(
  persist(
    (set) => ({
      banks: {},
      add: (key, incoming) => set((s) => ({ banks: { ...s.banks, [key]: mergeBank(s.banks[key], incoming, Date.now(), undefined, scheduledIn(key)) } })),
      asked: (key, ids) => set((s) => (s.banks[key] ? { banks: { ...s.banks, [key]: markAsked(s.banks[key], ids, Date.now()) } } : s)),
      clear: () => set({ banks: {} }),
    }),
    {
      name: 'boshplus-questions',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ banks: s.banks }),
    },
  ),
);
