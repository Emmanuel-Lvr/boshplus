import { create } from 'zustand';

import type { HndQuestion } from './api';

/**
 * The HND questions a student has ticked for their own revision PDF, across papers and searches, in the order picked.
 * Kept in memory only: a selection is a few minutes of work, and the PDF itself is what is kept.
 */

export const MAX_CHOSEN = 100;

export interface ChosenQuestion {
  id: string;
  examId: string;
  number: string;
  /** First line of the question, for the list in the builder. */
  preview: string;
  /** "Digital Electronics 2025": where it comes from. */
  source: string;
}

interface SelectionState {
  chosen: ChosenQuestion[];
  /** Adds or removes a question. Returns false when adding would go past the limit. */
  toggle: (q: ChosenQuestion) => boolean;
  remove: (id: string) => void;
  /** Moves a question one place up (towards the start of the PDF). */
  moveUp: (id: string) => void;
  clear: () => void;
}

export const useHndSelection = create<SelectionState>()((set, get) => ({
  chosen: [],
  toggle: (q) => {
    const { chosen } = get();
    if (chosen.some((c) => c.id === q.id)) {
      set({ chosen: chosen.filter((c) => c.id !== q.id) });
      return true;
    }
    if (chosen.length >= MAX_CHOSEN) return false;
    set({ chosen: [...chosen, q] });
    return true;
  },
  remove: (id) => set({ chosen: get().chosen.filter((c) => c.id !== id) }),
  moveUp: (id) => {
    const list = [...get().chosen];
    const i = list.findIndex((c) => c.id === id);
    if (i > 0) {
      [list[i - 1], list[i]] = [list[i], list[i - 1]];
      set({ chosen: list });
    }
  },
  clear: () => set({ chosen: [] }),
}));

/** How a ticked question is remembered: what the builder shows without asking the server again. */
export function toChosen(q: HndQuestion, paper: { subject: string | null; year: number | null }): ChosenQuestion {
  const firstLine = (q.text || q.parts[0]?.text || '').split('\n')[0].trim();
  return {
    id: q.id,
    examId: q.examId,
    number: q.number,
    preview: firstLine.length > 90 ? `${firstLine.slice(0, 87)}…` : firstLine,
    source: [paper.subject ?? 'HND paper', paper.year].filter(Boolean).join(' '),
  };
}

/** Number of different papers the chosen questions come from. */
export const paperCount = (chosen: readonly ChosenQuestion[]) => new Set(chosen.map((c) => c.examId)).size;
