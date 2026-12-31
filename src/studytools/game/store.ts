import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { translate, type Translate } from '@/i18n';
import { dayKey, levelFor } from '@/lib/progress';
import { useSettingsStore } from '@/store/settings';
import { appStorage } from '@/store/storage';
import { useUserStore } from '@/store/user';

import { getElement } from '../chemistry/elements';
import { getFormula } from '../formulas/data';
import type { ToolId } from '../tools';
import { UNIT_CATEGORIES } from '../units/data';
import { categoryName, elementName, formulaIn } from '../words';

import {
  applyAction,
  applyChest,
  applyToolOpened,
  applyTrial,
  BADGE_XP,
  CHEST_XP,
  celebrationsBetween,
  dayFor,
  earnedBadges,
  initialLabState,
  questDone,
  questsFor,
  type Celebration,
  type CheerNames,
  type LabAction,
  type LabState,
} from './lab';

/**
 * What the Lab remembers, on this phone. It is a small ledger of things the student did in the tools; the badges, ranks and quests
 * are all worked out from it by the pure rules in `lab.ts`.
 */

interface LabStore extends LabState {
  /** Waiting to be shown as toasts, oldest first. Not saved. */
  celebrations: Celebration[];
  /** The latest everyday-action XP, for the small "+2 XP" pop. Not saved. */
  lastGain: { id: number; xp: number } | null;

  /** A thing done in a tool. `key` names it (so a repeat is not counted twice); `discovery` is what it adds to a collection. */
  record: (action: LabAction, key: string, discovery?: string | number) => void;
  openTool: (tool: ToolId) => void;
  /** A finished trial round. `firstToday` says whether it is the one that pays. */
  finishTrial: (score: number) => { firstToday: boolean };
  /** Opens today's chest when every quest is done. Returns false when it cannot be opened. */
  openChest: () => boolean;
  dismissCelebration: () => void;
  reset: () => void;
}

/** The cheers' words and names, in the language the app is in at that moment. */
function speech() {
  const { language } = useSettingsStore.getState();
  const t: Translate = (key, vars) => translate(language, key, vars);
  const names: CheerNames = {
    element: (n) => {
      const el = getElement(n);
      return el && elementName(el, language);
    },
    formula: (id) => {
      const f = getFormula(id);
      return f && formulaIn(f, language).name;
    },
    unit: (id) => {
      const c = UNIT_CATEGORIES.find((x) => x.id === id);
      return c && categoryName(c, language);
    },
  };
  return { t, names };
}

const labPart = (s: LabStore): LabState => ({
  toolsOpened: s.toolsOpened,
  seenElements: s.seenElements,
  seenFormulas: s.seenFormulas,
  convertedCategories: s.convertedCategories,
  totals: s.totals,
  chests: s.chests,
  bestTrial: s.bestTrial,
  perfectTrials: s.perfectTrials,
  activeDays: s.activeDays,
  day: s.day,
  badges: s.badges,
});

/**
 * Hands out what a change earned: badges (with their XP), and cheers for everything new. Returns the state with the badges
 * recorded and the cheers to queue.
 */
function settle(before: LabState, after: LabState, today: string): { state: LabState; cheers: Celebration[]; actionXp: number } {
  const { t, names } = speech();
  const cheers = celebrationsBetween(before, after, today, names, t);
  const actionXp = Math.max(0, dayFor(after, today).xp - dayFor(before, today).xp);
  const fresh = earnedBadges(after);
  if (fresh.length === 0 && actionXp === 0) return { state: after, cheers, actionXp };

  const now = Date.now();
  const badges = { ...after.badges };
  fresh.forEach((b) => {
    badges[b.id] = now;
  });
  const user = useUserStore.getState();
  const levelBefore = levelFor(user.totalXp);
  user.grantXp(fresh.length * BADGE_XP + actionXp);
  const levelAfter = levelFor(useUserStore.getState().totalXp);
  if (levelAfter > levelBefore) cheers.push({ id: `level:${levelAfter}`, kind: 'level', title: t('tl.ch.level', { n: levelAfter }), detail: t('tl.ch.levelTool'), icon: 'military_tech' });
  return { state: { ...after, badges }, cheers, actionXp };
}

let gainCounter = 0;

export const useLabStore = create<LabStore>()(
  persist(
    (set, get) => {
      /** Applies `change` to the saved state, then settles badges and queues the cheers. */
      const commit = (change: (state: LabState, today: string) => LabState) => {
        const today = dayKey();
        const before = labPart(get());
        const { state, cheers, actionXp } = settle(before, change(before, today), today);
        gainCounter += 1;
        set({
          ...state,
          celebrations: [...get().celebrations, ...cheers].slice(-6),
          ...(actionXp > 0 ? { lastGain: { id: gainCounter, xp: actionXp } } : {}),
        });
      };

      return {
        ...initialLabState(dayKey()),
        celebrations: [],
        lastGain: null,
        record: (action, key, discovery) => commit((s, today) => applyAction(s, action, key, discovery, today)),
        openTool: (tool) => commit((s, today) => applyToolOpened(s, tool, today)),
        finishTrial: (score) => {
          let firstToday = false;
          commit((s, today) => {
            const result = applyTrial(s, score, today);
            firstToday = result.firstToday;
            return result.state;
          });
          return { firstToday };
        },
        openChest: () => {
          const today = dayKey();
          const state = labPart(get());
          const day = dayFor(state, today);
          const quests = questsFor(today);
          if (day.chestOpened || !quests.every((q) => questDone(day, q))) return false;

          const user = useUserStore.getState();
          const levelBefore = levelFor(user.totalXp);
          user.grantXp(CHEST_XP);
          const levelAfter = levelFor(useUserStore.getState().totalXp);
          commit((s, at) => applyChest(s, at));
          const { t } = speech();
          const extra: Celebration[] = [{ id: `chest:${today}`, kind: 'chest', title: t('tl.ch.chest', { n: CHEST_XP }), detail: t('tl.ch.chestNote'), icon: 'redeem' }];
          if (levelAfter > levelBefore) extra.push({ id: `level:${levelAfter}`, kind: 'level', title: t('tl.ch.level', { n: levelAfter }), detail: t('tl.ch.levelChest'), icon: 'military_tech' });
          set({ celebrations: [...get().celebrations, ...extra].slice(-6) });
          return true;
        },
        dismissCelebration: () => set((s) => ({ celebrations: s.celebrations.slice(1) })),
        reset: () => set({ ...initialLabState(dayKey()), celebrations: [], lastGain: null }),
      };
    },
    {
      name: 'boshplus-study-lab',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => labPart(s),
    },
  ),
);

/** Tells the Lab something was done in a tool (from an event handler or an effect, anywhere). */
export const recordLab = (action: LabAction, key: string, discovery?: string | number): void => useLabStore.getState().record(action, key, discovery);

/** The saved state as plain data (for the pure rules). */
export const labStateOf = labPart;
