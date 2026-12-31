import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

/**
 * What a student has done with a past paper, on this phone only: the questions they ticked, the ones they found hard, the
 * clock they sat it with and the day they finished. It is kept apart from the download (db.ts), so getting a broken file
 * again, or a corrected copy, loses none of it. It leaves with the account (sync/documents.ts).
 */

/** A question of a paper as the tick list shows it, kept so the list also opens with no connection. */
export interface WorkQuestion {
  /** Stays the same when the paper is read again: the printed number, not a database id. */
  key: string;
  /** The number as printed ("3"), or null when the paper gives none. */
  number: string | null;
  text: string;
  marks: number | null;
  page: number | null;
  /** The question SmartScan found, for Ollie's help. Null for a question of a typed paper. */
  scanId: number | null;
  /** How the text writes its maths: scanned questions use $...$. */
  math: boolean;
}

export interface PaperWork {
  questions: WorkQuestion[];
  ticks: string[];
  hard: string[];
  /** A sitting under way: when the seal was broken (ms) and how long the student gave themselves (s). */
  sitting: { startedAt: number; limit: number } | null;
  /** How long the last finished sitting took (s), or null when it was done with no clock. */
  took: number | null;
  doneAt: number | null;
}

export const NO_WORK: PaperWork = { questions: [], ticks: [], hard: [], sitting: null, took: null, doneAt: null };

/** The text kept for each question: enough to know it again. */
const CLIP = 400;
const MAX_QUESTIONS = 150;

interface WorkState {
  papers: Record<string, PaperWork>;
  setQuestions: (paperId: string, questions: WorkQuestion[]) => void;
  tick: (paperId: string, key: string) => void;
  toggleHard: (paperId: string, key: string) => void;
  start: (paperId: string, limit: number, now?: number) => void;
  stop: (paperId: string) => void;
  finish: (paperId: string, now?: number) => void;
  reset: () => void;
}

const flip = (list: readonly string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

export const usePaperWork = create<WorkState>()(
  persist(
    (set) => {
      const change = (paperId: string, fn: (w: PaperWork) => Partial<PaperWork>) =>
        set((s) => {
          const before = s.papers[paperId] ?? NO_WORK;
          return { papers: { ...s.papers, [paperId]: { ...before, ...fn(before) } } };
        });
      return {
        papers: {},
        setQuestions: (id, questions) =>
          change(id, () => ({ questions: questions.slice(0, MAX_QUESTIONS).map((q) => ({ ...q, text: q.text.length > CLIP ? `${q.text.slice(0, CLIP - 1).trimEnd()}…` : q.text })) })),
        tick: (id, key) => change(id, (w) => ({ ticks: flip(w.ticks, key) })),
        toggleHard: (id, key) => change(id, (w) => ({ hard: flip(w.hard, key) })),
        // Sitting a finished paper again starts it clean; ticks made while only reading stay.
        start: (id, limit, now = Date.now()) => change(id, (w) => ({ sitting: { startedAt: now, limit }, doneAt: null, took: null, ...(w.doneAt ? { ticks: [], hard: [] } : {}) })),
        stop: (id) => change(id, () => ({ sitting: null })),
        finish: (id, now = Date.now()) => change(id, (w) => ({ doneAt: now, took: w.sitting ? Math.max(0, Math.round((now - w.sitting.startedAt) / 1000)) : null, sitting: null })),
        reset: () => set({ papers: {} }),
      };
    },
    { name: 'boshplus-paper-work', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ papers: s.papers }) },
  ),
);

export const useWorkOf = (paperId: string | null | undefined): PaperWork => usePaperWork((s) => (paperId ? s.papers[paperId] : undefined) ?? NO_WORK);

/** How many of the questions we know are ticked (a tick on a question that is no longer in the list does not count). */
export const ticked = (w: PaperWork) => w.questions.filter((q) => w.ticks.includes(q.key)).length;

/** Seconds left on the clock (0 once the time is up). */
export const timeLeft = (sitting: NonNullable<PaperWork['sitting']>, now: number) => Math.max(0, Math.round(sitting.limit - (now - sitting.startedAt) / 1000));

/** "1:59:58", or "12:05" once under an hour. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

/** "1 h 38", "2 h", "45 min". */
export function spoken(seconds: number): string {
  const m = Math.max(1, Math.round(seconds / 60));
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m / 60} h`;
}

/** Question keys from printed numbers. Two questions numbered 1 (sections A and B) stay apart. */
export function questionKeys(items: readonly { number: string | null; section?: string | null }[]): string[] {
  const seen = new Map<string, number>();
  return items.map((q, i) => {
    const base = `${q.section ? `${q.section.trim().toLowerCase()}/` : ''}${q.number?.trim().toLowerCase() || `#${i + 1}`}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n > 1 ? `${base}~${n}` : base;
  });
}
