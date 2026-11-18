import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import { studioApi, StudioError, type GenerateRequest, type StudioApi } from './studio-api';

/**
 * The owner's writing queue: the lessons chosen in "Plan a Subject", written one after the other while the app is open
 * (any screen). The queue is kept on the phone, so lessons not written yet wait for the next time the studio opens. A
 * lost connection or the AI's daily limit pauses it; a lesson the engine cannot write (no usable source) is skipped and
 * listed.
 */

export interface QueueItem extends GenerateRequest {
  /** For the "Writing A Level Biology" line. */
  label: string;
}

interface QueueState {
  items: QueueItem[];
  /** Written in this run (reset when a new plan is queued). */
  written: number;
  total: number;
  failed: { topic: string; message: string }[];
  /** Why the queue stopped, when it did not finish. */
  paused: string | null;
  running: boolean;
  current: string | null;
}

export const useStudioQueue = create<QueueState>()(
  persist(
    () => ({ items: [], written: 0, total: 0, failed: [], paused: null, running: false, current: null }) as QueueState,
    {
      name: 'boshplus-studio-queue',
      storage: createJSONStorage(() => appStorage),
      partialize: ({ running: _running, current: _current, ...kept }) => kept,
    },
  ),
);

/** Adds lessons to write and starts writing. */
export function enqueue(items: QueueItem[], api: StudioApi = studioApi): void {
  useStudioQueue.setState((s) => {
    const fresh = s.items.length === 0;
    return { items: [...s.items, ...items], total: (fresh ? 0 : s.total) + items.length, written: fresh ? 0 : s.written, failed: fresh ? [] : s.failed, paused: null };
  });
  void runQueue(api);
}

let running: Promise<void> | null = null;

/** Writes the queued lessons one by one. Safe to call again: only one run happens at a time. */
export function runQueue(api: StudioApi = studioApi): Promise<void> {
  if (running) return running;
  running = (async () => {
    useStudioQueue.setState({ running: true, paused: null });
    try {
      for (;;) {
        const next = useStudioQueue.getState().items[0];
        if (!next) break;
        useStudioQueue.setState({ current: next.topic });
        try {
          const { label: _label, ...req } = next;
          await api.generate(req);
          useStudioQueue.setState((s) => ({ items: s.items.slice(1), written: s.written + 1 }));
        } catch (error) {
          const e = error instanceof StudioError ? error : new StudioError(0, 'offline', 'Could not reach the server.');
          if (e.retryable) {
            // Keep the lesson in the queue: it is written when the studio opens again.
            useStudioQueue.setState({ paused: e.status === 0 ? 'No connection. Writing will continue when you open the studio again.' : e.message });
            break;
          }
          useStudioQueue.setState((s) => ({ items: s.items.slice(1), failed: [...s.failed, { topic: next.topic, message: e.message }].slice(-50) }));
        }
      }
    } finally {
      useStudioQueue.setState({ running: false, current: null });
      running = null;
    }
  })();
  return running;
}

/** Empties the queue (the lessons already written stay as drafts). */
export function clearQueue(): void {
  useStudioQueue.setState({ items: [], paused: null });
}
