import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic/types';
import { useAcademicStore } from '@/store/academic';
import { appStorage } from '@/store/storage';
import { useUserStore } from '@/store/user';

import type { QuizRoomApi } from './api';
import { isCountry, type Country } from './rules';
import type { QuickMatchInput, RewardsSummary } from './types';

/**
 * What quiz battles remember on this phone: whether the student shows their country's flag (off unless they turn it on),
 * their last Quick Match choices, and which rewards this phone has already added to their XP, so a retry, a refresh or a
 * second look at the results never pays twice.
 */

interface QuizRoomPrefs {
  /** Off by default: a flag is only ever shown when the student chose to show it. */
  showFlag: boolean;
  country: Country | null;
  lastQuick: QuickMatchInput | null;
  /** Reward ids already added to XP on this phone (the most recent ones). */
  claimed: string[];
  /** Games whose missed questions are already in Fix my mistakes (the most recent ones). */
  saved: string[];
  /** The last summary from the server (coins, games, achievements), shown before the next one arrives. Not saved. */
  summary: RewardsSummary | null;
  setFlag: (show: boolean, country?: Country | null) => void;
  setLastQuick: (q: QuickMatchInput) => void;
  markClaimed: (ids: string[]) => void;
  markSaved: (sessionId: string) => void;
  setSummary: (s: RewardsSummary) => void;
  reset: () => void;
}

const MAX_CLAIMED = 200;
const MAX_SAVED = 60;

export const useQuizRoomPrefs = create<QuizRoomPrefs>()(
  persist(
    (set) => ({
      showFlag: false,
      country: null,
      lastQuick: null,
      claimed: [],
      saved: [],
      summary: null,
      setFlag: (show, country) => set((s) => ({ showFlag: show, country: country === undefined ? s.country : country })),
      setLastQuick: (lastQuick) => set({ lastQuick }),
      markClaimed: (ids) => set((s) => ({ claimed: [...s.claimed, ...ids.filter((id) => !s.claimed.includes(id))].slice(-MAX_CLAIMED) })),
      markSaved: (id) => set((s) => ({ saved: [...s.saved.filter((x) => x !== id), id].slice(-MAX_SAVED) })),
      setSummary: (summary) => set({ summary }),
      reset: () => set({ showFlag: false, country: null, lastQuick: null, claimed: [], saved: [], summary: null }),
    }),
    {
      name: 'boshplus-quiz-rooms',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ showFlag: s.showFlag, country: s.country, lastQuick: s.lastQuick, claimed: s.claimed, saved: s.saved }),
    },
  ),
);

/** The country to send with a join or create: only when the student chose to show it. */
export function sharedCountry(): string | null {
  const { showFlag, country } = useQuizRoomPrefs.getState();
  return showFlag && isCountry(country) ? country : null;
}

/**
 * Adds the rewards the server holds for the student to their XP on this phone, then tells the server they are added. A
 * reward this phone already added is acknowledged again but never paid again; one the server has already marked is never
 * sent. Returns the XP and coins added now.
 */
export function claimRewards(api: QuizRoomApi): Promise<{ xp: number; coins: number; summary: RewardsSummary }> {
  // Two screens asking at once share one claim, so the same reward cannot be added twice in a race.
  if (!inflight) inflight = claimOnce(api).finally(() => (inflight = null));
  return inflight;
}

let inflight: Promise<{ xp: number; coins: number; summary: RewardsSummary }> | null = null;

async function claimOnce(api: QuizRoomApi): Promise<{ xp: number; coins: number; summary: RewardsSummary }> {
  const summary = await api.rewards();
  const prefs = useQuizRoomPrefs.getState();
  prefs.setSummary(summary);
  let xp = 0;
  let coins = 0;
  const fresh = summary.unclaimed.filter((r) => !prefs.claimed.includes(r.id));
  const user = useUserStore.getState();
  // Adding XP through a session sets the reward the feedback screen shows next: keep whatever it was showing.
  const prior = user.lastReward;
  const activePath = useAcademicStore.getState().profile?.path;
  for (const r of fresh) {
    if (r.kind === 'game') {
      const path: AcademicPath = r.level ?? activePath ?? 'GCE_OL';
      user.completeSession({ academicPath: path, xp: r.xp, answered: r.answered, correct: r.correct, source: 'quiz' });
    } else if (r.xp > 0) {
      user.grantXp(r.xp);
    }
    xp += r.xp;
    coins += r.coins;
  }
  if (fresh.length) {
    useUserStore.setState({ lastReward: prior });
    prefs.markClaimed(fresh.map((r) => r.id));
  }
  const ids = summary.unclaimed.map((r) => r.id);
  if (ids.length) {
    try {
      await api.ack(ids);
    } catch {
      // Added here already; the next look acknowledges them (and pays nothing).
    }
  }
  return { xp, coins, summary };
}
