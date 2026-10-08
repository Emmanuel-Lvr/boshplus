import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PastPaper } from '@/data/past-questions';

import { appStorage } from './storage';

/** The practice papers the AI has written for this student. Each is fixed once written, so it can be resumed, scored and downloaded. */
interface AiPapersState {
  papers: Record<string, PastPaper>;
  add: (paper: PastPaper) => void;
  /** Forgets every written paper (when the phone forgets the student). */
  clear: () => void;
}

export const useAiPapers = create<AiPapersState>()(
  persist(
    (set) => ({
      papers: {},
      add: (paper) => set((s) => ({ papers: { ...s.papers, [paper.id]: paper } })),
      clear: () => set({ papers: {} }),
    }),
    {
      name: 'boshplus-papers-ai',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ papers: s.papers }),
    },
  ),
);
