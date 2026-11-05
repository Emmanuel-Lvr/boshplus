import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

/** A question the student starred, with enough to show it in a list without the network. */
export interface FavouriteQuestion {
  id: number;
  paperId: string;
  paperTitle: string;
  number: string | null;
  text: string;
  savedAt: string;
}

interface FavouritesState {
  items: FavouriteQuestion[];
  toggle: (item: Omit<FavouriteQuestion, 'savedAt'>) => void;
  has: (id: number) => boolean;
}

const MAX = 300;

export const useScanFavourites = create<FavouritesState>()(
  persist(
    (set, get) => ({
      items: [],
      toggle: (item) =>
        set((s) =>
          s.items.some((f) => f.id === item.id)
            ? { items: s.items.filter((f) => f.id !== item.id) }
            : { items: [{ ...item, text: item.text.slice(0, 400), savedAt: new Date().toISOString() }, ...s.items].slice(0, MAX) },
        ),
      has: (id) => get().items.some((f) => f.id === id),
    }),
    { name: 'boshplus-smartscan-favourites', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ items: s.items }) },
  ),
);
