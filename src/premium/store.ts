import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

/**
 * What the server last said about this student's Premium (src/app/api/premium+api.ts). It is only ever set from the server's
 * answer, never by a button in the app. It is kept on the phone so Premium keeps working offline, and it ends by itself on its
 * `expiresAt` even if the phone never hears from the server again.
 */
interface PremiumState {
  premium: boolean;
  source: 'manual' | 'payment' | 'invite' | null;
  /** ISO time the Premium ends, or null for no end date. */
  expiresAt: string | null;
  /** When the server was last asked successfully. */
  checkedAt: number | null;
  setFromServer: (answer: { premium: boolean; source: 'manual' | 'payment' | 'invite' | null; expiresAt: string | null }, now?: number) => void;
  /** Forgets it (another student signed in on this phone). */
  reset: () => void;
}

export const usePremiumStore = create<PremiumState>()(
  persist(
    (set) => ({
      premium: false,
      source: null,
      expiresAt: null,
      checkedAt: null,
      setFromServer: (answer, now = Date.now()) => set({ premium: answer.premium, source: answer.premium ? answer.source : null, expiresAt: answer.premium ? answer.expiresAt : null, checkedAt: now }),
      reset: () => set({ premium: false, source: null, expiresAt: null, checkedAt: null }),
    }),
    {
      name: 'boshplus-premium',
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ premium: s.premium, source: s.source, expiresAt: s.expiresAt, checkedAt: s.checkedAt }),
    },
  ),
);

type Snapshot = Pick<PremiumState, 'premium' | 'expiresAt'>;

/** Premium right now: the server said yes, and its end date (if any) has not passed. */
export function isPremiumNow(state: Snapshot, now: number = Date.now()): boolean {
  if (!state.premium) return false;
  if (!state.expiresAt) return true;
  const end = Date.parse(state.expiresAt);
  return Number.isNaN(end) || end > now;
}

/** Whether the student has Premium. Reads the stored answer, so it works offline. */
export const usePremium = (): boolean => usePremiumStore((s) => isPremiumNow(s));
