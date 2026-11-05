import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic';
import { plainMaths } from '@/lib/maths-text';
import type { Card, CardKind } from '@/srs/cards';

import { appStorage } from './storage';

/** A revision card the student saved from one of Professor Ollie's answers. */
export interface SavedCard {
  id: string;
  kind: CardKind;
  /** The prompt side: a term, a question, a formula's name. */
  front: string;
  /** The answer side, as Ollie wrote it (maths as LaTeX between dollar signs). */
  back: string;
  subjectId?: string;
  subjectName?: string;
  topic?: string;
  /** The chat it came from. */
  chatId?: string;
  createdAt: number;
}

interface SavedCardsState {
  cards: Partial<Record<AcademicPath, SavedCard[]>>;
  add: (path: AcademicPath, card: Omit<SavedCard, 'id' | 'createdAt'>) => SavedCard;
  remove: (path: AcademicPath, id: string) => void;
}

const MAX = 500;

/** Cards saved from Ollie, per academic path, kept on the phone. They join the revision deck (src/srs/deck.ts). */
export const useSavedCards = create<SavedCardsState>()(
  persist(
    (set) => ({
      cards: {},
      add: (path, card) => {
        const saved: SavedCard = { ...card, id: `ollie-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, createdAt: Date.now() };
        set((s) => ({ cards: { ...s.cards, [path]: [saved, ...(s.cards[path] ?? [])].slice(0, MAX) } }));
        return saved;
      },
      remove: (path, id) => set((s) => ({ cards: { ...s.cards, [path]: (s.cards[path] ?? []).filter((c) => c.id !== id) } })),
    }),
    { name: 'boshplus-saved-cards', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ cards: s.cards }) },
  ),
);

/** The saved cards as revision cards (the revision screen shows plain text, so LaTeX becomes readable maths). */
export function savedRevisionCards(saved: readonly SavedCard[] | undefined): Card[] {
  return (saved ?? []).map((c) => ({
    id: c.id,
    lessonId: 'ollie',
    lessonTitle: c.topic ? `From Ollie · ${c.topic}` : c.subjectName ? `From Ollie · ${c.subjectName}` : 'From Professor Ollie',
    kind: c.kind,
    front: plainMaths(c.front),
    back: plainMaths(c.back),
  }));
}
