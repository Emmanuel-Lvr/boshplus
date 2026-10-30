import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from './storage';

export interface ScanItem {
  id: string;
  text: string;
  topic: string;
  /** Epoch milliseconds. */
  at: number;
}

const KEEP = 12;

interface ScanState {
  /** The last scans, newest first, kept on the device. */
  history: ScanItem[];
  /** A question handed to the tutor screen, which sends it and clears this. Not persisted. */
  pending: string | null;
  addScan: (text: string, topic: string) => ScanItem;
  removeScan: (id: string) => void;
  setPending: (text: string | null) => void;
}

export const useScanStore = create<ScanState>()(
  persist(
    (set) => ({
      history: [],
      pending: null,
      addScan: (text, topic) => {
        const item: ScanItem = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text, topic, at: Date.now() };
        set((s) => ({ history: [item, ...s.history.filter((h) => h.text !== text)].slice(0, KEEP) }));
        return item;
      },
      removeScan: (id) => set((s) => ({ history: s.history.filter((h) => h.id !== id) })),
      setPending: (pending) => set({ pending }),
    }),
    { name: 'boshplus-scans', storage: createJSONStorage(() => appStorage), partialize: (s) => ({ history: s.history }) },
  ),
);
