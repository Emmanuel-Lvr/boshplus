import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { dayKey } from '@/lib/progress';
import { appStorage } from '@/store/storage';

/**
 * What the study rooms remember on this phone: minutes of focus by day, and which focus blocks already paid out, so coming
 * back to a room (or a second phone in it) never pays the same block twice.
 */

interface RoomStats {
  /** Minutes of completed focus blocks, by local day. */
  minutesByDay: Record<string, number>;
  /** Blocks completed, ever. */
  blocks: number;
  /** `roomId:blockIndex` keys already counted (the most recent ones only). */
  counted: string[];
  /** The block counted last, and when (this phone's clock): so the screen can say "block done" for a few seconds. Not saved. */
  last: { roomId: string; block: number; at: number } | null;

  /** Counts a finished focus block. Returns true the first time for that room and block. */
  countBlock: (roomId: string, block: number, minutes: number) => boolean;
  reset: () => void;
}

const MAX_COUNTED = 60;

export const useRoomStats = create<RoomStats>()(
  persist(
    (set, get) => ({
      minutesByDay: {},
      blocks: 0,
      counted: [],
      last: null,
      countBlock: (roomId, block, minutes) => {
        const key = `${roomId}:${block}`;
        if (get().counted.includes(key)) return false;
        const day = dayKey();
        set((s) => {
          // Keep two weeks of days, not the whole history.
          const days = Object.keys(s.minutesByDay).sort().slice(-14);
          const minutesByDay = Object.fromEntries(days.map((d) => [d, s.minutesByDay[d]]));
          minutesByDay[day] = (minutesByDay[day] ?? 0) + Math.max(0, Math.round(minutes));
          return { minutesByDay, blocks: s.blocks + 1, counted: [...s.counted, key].slice(-MAX_COUNTED), last: { roomId, block, at: Date.now() } };
        });
        return true;
      },
      reset: () => set({ minutesByDay: {}, blocks: 0, counted: [], last: null }),
    }),
    {
      name: 'boshplus-study-rooms',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ minutesByDay: s.minutesByDay, blocks: s.blocks, counted: s.counted }),
    },
  ),
);

/** Minutes studied in rooms today. */
export const minutesToday = (s: Pick<RoomStats, 'minutesByDay'>): number => s.minutesByDay[dayKey()] ?? 0;
