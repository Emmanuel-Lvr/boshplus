import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';
import type { SyncMemory } from './engine';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'signedOut' | 'error';

interface SyncState {
  /** The account this phone's data was last synced with. A different account signing in means a clean slate first. */
  userId: string | null;
  /** The last copy of each document that matched the account, and its version (what the next merge is measured against). */
  memory: SyncMemory;
  lastSyncedAt: number | null;
  status: SyncStatus;
  setUserId: (userId: string | null) => void;
  setMemory: (memory: SyncMemory) => void;
  setStatus: (status: SyncStatus) => void;
  markSynced: () => void;
  /** Forgets everything the phone knows about the account (used when signing out, or switching account). */
  forget: () => void;
}

const EMPTY: SyncMemory = { base: {}, versions: {} };

export const useSyncStore = create<SyncState>()(
  persist(
    (set) => ({
      userId: null,
      memory: EMPTY,
      lastSyncedAt: null,
      status: 'idle',
      setUserId: (userId) => set({ userId }),
      setMemory: (memory) => set({ memory }),
      setStatus: (status) => set({ status }),
      markSynced: () => set({ lastSyncedAt: Date.now(), status: 'idle' }),
      forget: () => set({ userId: null, memory: EMPTY, lastSyncedAt: null, status: 'idle' }),
    }),
    {
      name: 'boshplus-sync',
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ userId: s.userId, memory: s.memory, lastSyncedAt: s.lastSyncedAt }),
    },
  ),
);
