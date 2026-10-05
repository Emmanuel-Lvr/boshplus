import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface PaperResult {
  correct: number;
  total: number;
}

export interface PaperAttempt extends PaperResult {
  paperId: string;
  /** Selected option index per question, in order. */
  answers: number[];
  seconds: number;
}

/** A paper that has been started but not finished. Resuming restores these answers. */
export interface PaperSession {
  answers: number[];
  seconds: number;
  /** When the student last answered a question; picks the "Continue" paper. */
  at: number;
}

/** A generated PDF. The file lives at `papers/<paperId>.pdf` in the documents folder (see lib/pdf). */
export interface PaperDownload {
  bytes: number;
  at: number;
}

interface PapersState {
  /** Best result per paper id. */
  best: Record<string, PaperResult>;
  /** The most recent finished attempt, read by the results screen. */
  last: PaperAttempt | null;
  /** Unfinished papers, by paper id. */
  sessions: Record<string, PaperSession>;
  /** Paper ids the student bookmarked. */
  saved: string[];
  downloads: Record<string, PaperDownload>;
  finish: (attempt: PaperAttempt) => void;
  saveSession: (paperId: string, session: PaperSession) => void;
  toggleSaved: (paperId: string) => void;
  addDownload: (paperId: string, bytes: number) => void;
  removeDownload: (paperId: string) => void;
  /** Forgets unfinished attempts, bookmarks and downloads of papers that are not in `keep` (used when the academic path changes). Best scores are history and stay. */
  dropOutside: (keep: ReadonlySet<string>) => { removedDownloads: string[] };
}

export const usePapersStore = create<PapersState>()(
  persist(
    (set, get) => ({
      best: {},
      last: null,
      sessions: {},
      saved: [],
      downloads: {},
      finish: (attempt) =>
        set((s) => {
          const prev = s.best[attempt.paperId];
          const better = !prev || attempt.correct / attempt.total > prev.correct / prev.total;
          const { [attempt.paperId]: _done, ...sessions } = s.sessions;
          return {
            last: attempt,
            sessions,
            best: better ? { ...s.best, [attempt.paperId]: { correct: attempt.correct, total: attempt.total } } : s.best,
          };
        }),
      saveSession: (paperId, session) => set((s) => ({ sessions: { ...s.sessions, [paperId]: session } })),
      toggleSaved: (paperId) => set((s) => ({ saved: s.saved.includes(paperId) ? s.saved.filter((id) => id !== paperId) : [...s.saved, paperId] })),
      addDownload: (paperId, bytes) => set((s) => ({ downloads: { ...s.downloads, [paperId]: { bytes, at: Date.now() } } })),
      removeDownload: (paperId) =>
        set((s) => {
          const { [paperId]: _gone, ...downloads } = s.downloads;
          return { downloads };
        }),
      dropOutside: (keep) => {
        const removedDownloads = Object.keys(get().downloads).filter((id) => !keep.has(id));
        set((s) => ({
          last: null,
          sessions: Object.fromEntries(Object.entries(s.sessions).filter(([id]) => keep.has(id))),
          saved: s.saved.filter((id) => keep.has(id)),
          downloads: Object.fromEntries(Object.entries(s.downloads).filter(([id]) => keep.has(id))),
        }));
        return { removedDownloads };
      },
    }),
    {
      name: 'boshplus-papers',
      storage: createJSONStorage(() => AsyncStorage),
      // The last attempt is just a hand-off to the results screen; everything else is remembered.
      partialize: (s) => ({ best: s.best, sessions: s.sessions, saved: s.saved, downloads: s.downloads }),
    },
  ),
);
