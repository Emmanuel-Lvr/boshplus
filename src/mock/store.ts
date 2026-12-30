import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import { unlock } from './cipher';
import type { LockedPack, MockDay, MockOpened, MockQuestion, MockResult, MockSit } from './types';

/**
 * Mock Exam Day on this phone. The locked papers wait here before the day; every answer is written here first, the moment it is
 * given, so a paper survives a lost signal or a closed app. src/mock/sync.ts talks to the server.
 */

export interface LocalSit {
  paper: string;
  event: string;
  late: boolean;
  questions: MockQuestion[];
  /** On the server's clock, in milliseconds. */
  openedAt: number;
  deadline: number;
  answers: (number | null)[];
  flags: boolean[];
  seqs: number[];
  /** When each answer was given (server's clock). */
  ats: number[];
  seq: number;
  synced: number;
  current: number;
  /** 'finished' once handed in or time ran out on the phone; `receivedAt` is when the server had it. */
  status: 'open' | 'finished';
  finishedAt: number | null;
  receivedAt: number | null;
  /** The server's word on whether it arrived in time to be ranked. */
  ranked: boolean | null;
}

interface MockState {
  day: MockDay | null;
  /** Server clock minus phone clock, from the last reply: a wrong phone clock changes nothing. */
  offset: number;
  packs: Record<string, LockedPack>;
  sits: Record<string, LocalSit>;
  results: Record<string, MockResult>;
  /** Papers whose envelope was opened here (the mistakes are in the pile). */
  rewarded: string[];
  /** One token per envelope opened here, until the server says whether its XP is ours: then '' when it was, 'no' when it was not. */
  claims: Record<string, string>;
  /** "Get ready": the day the student started, and the day they last checked this phone. */
  ready: { event: string; from: string; checkedOn: string | null } | null;
  /** "My plan after the mock", for each paper it was added for: the day it began and the minutes a day chosen. */
  plans: Record<string, { from: string; minutes: number }>;
  setDay: (day: MockDay | null, receivedAt?: number) => void;
  setPack: (paper: string, pack: LockedPack) => void;
  /** Unlocks the paper with the key the server gave. False when it cannot be read. */
  begin: (paper: string, opened: MockOpened, receivedAt?: number) => boolean;
  choose: (paper: string, idx: number, choice: number | null, now?: number) => void;
  toggleFlag: (paper: string, idx: number) => void;
  go: (paper: string, idx: number) => void;
  finish: (paper: string, now?: number) => void;
  applyServer: (paper: string, sit: MockSit, receivedAt: number, sentSeq: number) => void;
  setResult: (result: MockResult) => void;
  markRewarded: (paper: string) => void;
  setClaim: (paper: string, token: string) => void;
  startReady: (event: string, today: string) => void;
  markChecked: (event: string, today: string) => void;
  setPlan: (paper: string, from: string, minutes: number) => void;
  reset: () => void;
}

const EMPTY = { day: null, offset: 0, packs: {}, sits: {}, results: {}, rewarded: [], claims: {}, ready: null, plans: {} };

export const useMock = create<MockState>()(
  persist(
    (set, get) => {
      const patch = (paper: string, fn: (s: LocalSit) => Partial<LocalSit> | null) =>
        set((st) => {
          const s = st.sits[paper];
          const p = s ? fn(s) : null;
          return p ? { sits: { ...st.sits, [paper]: { ...s, ...p } } } : st;
        });
      return {
        ...EMPTY,
        setDay: (day, receivedAt = Date.now()) =>
          set((s) => {
            if (!day) return { day: null };
            // A new day: the papers and answers of the one before are no longer needed (their results are kept by the server).
            const fresh = s.day !== null && s.day.id !== day.id;
            return { day, offset: Date.parse(day.serverNow) - receivedAt, ...(fresh ? { packs: {}, sits: {}, results: {} } : {}) };
          }),
        setPack: (paper, pack) => set((s) => ({ packs: { ...s.packs, [paper]: pack } })),
        begin: (paper, opened, receivedAt = Date.now()) => {
          const { packs, day, sits } = get();
          const offset = Date.parse(opened.sit.serverNow) - receivedAt;
          if (sits[paper]) {
            get().applyServer(paper, opened.sit, receivedAt, 0);
            return true;
          }
          const questions = packs[paper] ? unlock<MockQuestion[]>(packs[paper], opened.key) : null;
          if (!questions || !Array.isArray(questions) || questions.length === 0) return false;
          const n = questions.length;
          const answers: (number | null)[] = Array(n).fill(null);
          const seqs: number[] = Array(n).fill(0);
          // The same paper opened on another phone: what was already saved comes along.
          for (const a of opened.answers) if (a.idx < n) [answers[a.idx], seqs[a.idx]] = [a.choice, a.seq];
          const seq = Math.max(0, ...seqs);
          const sit: LocalSit = {
            paper, event: day?.id ?? '', late: opened.sit.late, questions, openedAt: Date.parse(opened.sit.openedAt), deadline: Date.parse(opened.sit.deadline),
            answers, flags: Array(n).fill(false), seqs, ats: Array(n).fill(0), seq, synced: seq, current: 0,
            status: opened.sit.receivedAt ? 'finished' : 'open', finishedAt: opened.sit.finishedAt ? Date.parse(opened.sit.finishedAt) : null,
            receivedAt: opened.sit.receivedAt ? Date.parse(opened.sit.receivedAt) : null, ranked: opened.sit.receivedAt ? opened.sit.ranked : null,
          };
          set((s) => ({ offset, sits: { ...s.sits, [paper]: sit } }));
          return true;
        },
        choose: (paper, idx, choice, now = Date.now()) =>
          patch(paper, (s) => {
            const at = now + get().offset;
            if (s.status !== 'open' || at > s.deadline || s.answers[idx] === choice) return null;
            const seq = s.seq + 1;
            const put = <T>(list: T[], v: T) => list.map((x, i) => (i === idx ? v : x));
            return { answers: put(s.answers, choice), seqs: put(s.seqs, seq), ats: put(s.ats, at), seq };
          }),
        toggleFlag: (paper, idx) => patch(paper, (s) => (s.status === 'open' ? { flags: s.flags.map((f, i) => (i === idx ? !f : f)) } : null)),
        go: (paper, idx) => patch(paper, (s) => (idx >= 0 && idx < s.questions.length && idx !== s.current ? { current: idx } : null)),
        finish: (paper, now = Date.now()) => patch(paper, (s) => (s.status === 'open' ? { status: 'finished', finishedAt: Math.min(now + get().offset, s.deadline) } : null)),
        applyServer: (paper, sit, receivedAt, sentSeq) => {
          set({ offset: Date.parse(sit.serverNow) - receivedAt });
          patch(paper, (s) => ({
            deadline: Date.parse(sit.deadline),
            synced: Math.max(s.synced, sentSeq),
            // Handed in on another phone: this one follows.
            ...(sit.receivedAt ? { status: 'finished' as const, finishedAt: s.finishedAt ?? Date.parse(sit.finishedAt ?? sit.receivedAt), receivedAt: Date.parse(sit.receivedAt), ranked: sit.ranked } : {}),
          }));
        },
        setResult: (result) => set((s) => ({ results: { ...s.results, [result.paper]: result } })),
        markRewarded: (paper) => set((s) => (s.rewarded.includes(paper) ? s : { rewarded: [...s.rewarded, paper].slice(-60) })),
        setClaim: (paper, token) => set((s) => ({ claims: { ...s.claims, [paper]: token } })),
        startReady: (event, today) => set((s) => (s.ready?.event === event ? s : { ready: { event, from: today, checkedOn: null } })),
        markChecked: (event, today) => set((s) => ({ ready: { event, from: s.ready?.event === event ? s.ready.from : today, checkedOn: today } })),
        setPlan: (paper, from, minutes) => set((s) => ({ plans: { ...s.plans, [paper]: { from, minutes } } })),
        reset: () => set(EMPTY),
      };
    },
    {
      name: 'boshplus-mock-day',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: ({ day, offset, packs, sits, results, rewarded, claims, ready, plans }) => ({ day, offset, packs, sits, results, rewarded, claims, ready, plans }),
    },
  ),
);

/** The server's time, as this phone knows it. */
export const serverNow = (now = Date.now()) => now + useMock.getState().offset;
