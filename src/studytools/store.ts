import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import type { AngleMode } from './math/expression';
import type { ToolId } from './tools';
import { sameConversion, type ConversionRecord } from './units/convert';

/** What the Study Tools remember between visits, on this phone only. */

export interface HistoryEntry {
  id: string;
  expression: string;
  /** The full-precision result, so reusing it is exact. */
  result: number;
  /** Local time it was calculated. */
  at: number;
}

export const MAX_HISTORY = 50;
export const MAX_RECENT_TOOLS = 4;
export const MAX_RECENT_CONVERSIONS = 10;
export const MAX_RECENT_FORMULAS = 8;

interface StudyToolsState {
  favoriteTools: ToolId[];
  recentTools: ToolId[];
  calcAngle: AngleMode;
  /** Which keys the calculator opens with. */
  calcMode: 'basic' | 'scientific';
  /** The calculator's memory (M+, M−, MR, MC). Zero means empty. */
  calcMemory: number;
  graphAngle: AngleMode;
  history: HistoryEntry[];
  recentConversions: ConversionRecord[];
  favoriteConversions: ConversionRecord[];
  favoriteFormulas: string[];
  recentFormulas: string[];
  favoriteElements: number[];
  /** Entrances already played ("wall", "cards"…) and the day they last did, so each plays once a day. */
  shown: Record<string, string>;

  toggleFavoriteTool: (id: ToolId) => void;
  markToolUsed: (id: ToolId) => void;
  setCalcAngle: (mode: AngleMode) => void;
  setCalcMode: (mode: 'basic' | 'scientific') => void;
  setCalcMemory: (value: number) => void;
  setGraphAngle: (mode: AngleMode) => void;
  addHistory: (expression: string, result: number) => void;
  clearHistory: () => void;
  addRecentConversion: (record: ConversionRecord) => void;
  clearRecentConversions: () => void;
  toggleFavoriteConversion: (record: ConversionRecord) => void;
  toggleFavoriteFormula: (id: string) => void;
  markFormulaViewed: (id: string) => void;
  toggleFavoriteElement: (number: number) => void;
  markShown: (key: string, day: string) => void;
  /** Puts a torn-off roll of sums back. */
  restoreHistory: (history: HistoryEntry[]) => void;
  reset: () => void;
}

const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const toFront = <T,>(list: T[], item: T, max: number): T[] => [item, ...list.filter((x) => x !== item)].slice(0, max);

const initial = {
  favoriteTools: [] as ToolId[],
  recentTools: [] as ToolId[],
  calcAngle: 'deg' as AngleMode,
  calcMode: 'basic' as 'basic' | 'scientific',
  calcMemory: 0,
  graphAngle: 'rad' as AngleMode,
  history: [] as HistoryEntry[],
  recentConversions: [] as ConversionRecord[],
  favoriteConversions: [] as ConversionRecord[],
  favoriteFormulas: [] as string[],
  recentFormulas: [] as string[],
  favoriteElements: [] as number[],
  shown: {} as Record<string, string>,
};

let counter = 0;

export const useStudyToolsStore = create<StudyToolsState>()(
  persist(
    (set) => ({
      ...initial,
      toggleFavoriteTool: (id) => set((s) => ({ favoriteTools: toggle(s.favoriteTools, id) })),
      markToolUsed: (id) => set((s) => ({ recentTools: toFront(s.recentTools, id, MAX_RECENT_TOOLS) })),
      setCalcAngle: (calcAngle) => set({ calcAngle }),
      setCalcMode: (calcMode) => set({ calcMode }),
      setCalcMemory: (calcMemory) => set({ calcMemory: Number.isFinite(calcMemory) ? calcMemory : 0 }),
      setGraphAngle: (graphAngle) => set({ graphAngle }),
      addHistory: (expression, result) =>
        set((s) => {
          // The same calculation twice in a row is one entry.
          const last = s.history[0];
          if (last && last.expression === expression && last.result === result) return s;
          counter += 1;
          const entry: HistoryEntry = { id: `${Date.now().toString(36)}-${counter}`, expression, result, at: Date.now() };
          return { history: [entry, ...s.history].slice(0, MAX_HISTORY) };
        }),
      clearHistory: () => set({ history: [] }),
      clearRecentConversions: () => set({ recentConversions: [] }),
      addRecentConversion: (record) =>
        set((s) => {
          const rest = s.recentConversions.filter((r) => !(sameConversion(r, record) && r.input === record.input));
          return { recentConversions: [record, ...rest].slice(0, MAX_RECENT_CONVERSIONS) };
        }),
      toggleFavoriteConversion: (record) =>
        set((s) => {
          const has = s.favoriteConversions.some((r) => sameConversion(r, record));
          return { favoriteConversions: has ? s.favoriteConversions.filter((r) => !sameConversion(r, record)) : [record, ...s.favoriteConversions] };
        }),
      toggleFavoriteFormula: (id) => set((s) => ({ favoriteFormulas: toggle(s.favoriteFormulas, id) })),
      markFormulaViewed: (id) => set((s) => ({ recentFormulas: toFront(s.recentFormulas, id, MAX_RECENT_FORMULAS) })),
      toggleFavoriteElement: (number) => set((s) => ({ favoriteElements: toggle(s.favoriteElements, number) })),
      markShown: (key, day) => set((s) => ({ shown: { ...s.shown, [key]: day } })),
      restoreHistory: (history) => set((s) => ({ history: [...s.history, ...history].slice(0, MAX_HISTORY) })),
      reset: () => set({ ...initial }),
    }),
    {
      name: 'boshplus-study-tools',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({
        favoriteTools: s.favoriteTools,
        recentTools: s.recentTools,
        calcAngle: s.calcAngle,
        calcMode: s.calcMode,
        calcMemory: s.calcMemory,
        graphAngle: s.graphAngle,
        history: s.history,
        recentConversions: s.recentConversions,
        favoriteConversions: s.favoriteConversions,
        favoriteFormulas: s.favoriteFormulas,
        recentFormulas: s.recentFormulas,
        favoriteElements: s.favoriteElements,
        shown: s.shown,
      }),
    },
  ),
);
