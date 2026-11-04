import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PastPaper } from '@/data/past-questions';
import { appStorage } from '@/store/storage';

import { localDeadline, markLocal, newClientId } from './rules';
import type { AttemptSnapshot, ExamMode, ExamResult } from './types';

/**
 * Exam attempts on this phone. Every answer and flag is kept here first, the moment it is given, so an attempt survives a lost
 * connection or a closed app; src/exams/sync.ts sends the changes to the server, which marks the attempt for good.
 */

export interface LocalAttempt {
  clientId: string;
  paperRef: string;
  mode: ExamMode;
  /** Exam mode's length. */
  minutes: number | null;
  startedAt: number;
  /** When time runs out, on the phone's clock: from the server once it has answered, from the start before that. */
  deadline: number | null;
  /** The server's id for the attempt, once it has been started there. */
  serverId: string | null;
  answers: (number | null)[];
  flags: boolean[];
  /** In Learning mode, the questions already checked (their answer is shown and can no longer change). */
  checked: boolean[];
  /** The change number of each question's latest change, and the highest the server has confirmed. */
  seqs: number[];
  seq: number;
  synced: number;
  current: number;
  /** 'handed_in' once the student hands in or time runs out on the phone; the server may still have to confirm it. */
  status: 'in_progress' | 'handed_in';
  handedInAt: number | null;
  by: 'student' | 'time' | null;
  result: ExamResult | null;
  /** The result came from the server. Until then it is the phone's own marking of the same answers. */
  confirmed: boolean;
  /** XP, the best score and the mistake bank have been updated for this attempt. */
  rewarded: boolean;
  /** The server cannot take this attempt (the paper changed, or it was deleted): it stays on the phone only. */
  localOnly: boolean;
}

interface ExamsState {
  attempts: Record<string, LocalAttempt>;
  begin: (paper: PastPaper, mode: ExamMode, now?: number, clientId?: string) => string;
  choose: (clientId: string, idx: number, choice: number | null) => void;
  toggleFlag: (clientId: string, idx: number) => void;
  check: (clientId: string, idx: number) => void;
  go: (clientId: string, idx: number) => void;
  handIn: (clientId: string, paper: PastPaper, by: 'student' | 'time', now?: number) => void;
  applyServer: (clientId: string, snap: AttemptSnapshot, receivedAt: number, sentSeq: number) => void;
  markRewarded: (clientId: string) => void;
  markLocalOnly: (clientId: string) => void;
  remove: (clientId: string) => void;
  clear: () => void;
}

/** Attempts kept on the phone; the oldest handed-in ones go first beyond this. */
export const MAX_KEPT = 60;

const update = (s: ExamsState, clientId: string, fn: (a: LocalAttempt) => Partial<LocalAttempt> | null) => {
  const a = s.attempts[clientId];
  if (!a) return s;
  const patch = fn(a);
  return patch ? { attempts: { ...s.attempts, [clientId]: { ...a, ...patch } } } : s;
};

/** A change to one question: it gets the next change number, so the server keeps it over anything older. */
const changed = (a: LocalAttempt, idx: number, patch: Partial<Pick<LocalAttempt, 'answers' | 'flags'>>): Partial<LocalAttempt> => {
  const seq = a.seq + 1;
  const seqs = [...a.seqs];
  seqs[idx] = seq;
  return { ...patch, seq, seqs };
};

function trim(attempts: Record<string, LocalAttempt>): Record<string, LocalAttempt> {
  const list = Object.values(attempts);
  if (list.length <= MAX_KEPT) return attempts;
  const drop = new Set(
    list
      .filter((a) => a.status === 'handed_in' && (a.confirmed || a.localOnly))
      .sort((a, b) => (a.handedInAt ?? 0) - (b.handedInAt ?? 0))
      .slice(0, list.length - MAX_KEPT)
      .map((a) => a.clientId),
  );
  return Object.fromEntries(Object.entries(attempts).filter(([id]) => !drop.has(id)));
}

export const useExams = create<ExamsState>()(
  persist(
    (set) => ({
      attempts: {},
      begin: (paper, mode, now = Date.now(), clientId = newClientId()) => {
        const n = paper.questions.length;
        const minutes = mode === 'exam' ? Math.max(1, Math.round(paper.durationMin)) : null;
        const attempt: LocalAttempt = {
          clientId, paperRef: paper.id, mode, minutes, startedAt: now, deadline: minutes ? now + minutes * 60_000 : null, serverId: null,
          answers: Array(n).fill(null), flags: Array(n).fill(false), checked: Array(n).fill(false), seqs: Array(n).fill(0), seq: 0, synced: 0, current: 0,
          status: 'in_progress', handedInAt: null, by: null, result: null, confirmed: false, rewarded: false, localOnly: false,
        };
        set((s) => ({ attempts: trim({ ...s.attempts, [clientId]: attempt }) }));
        return clientId;
      },
      choose: (clientId, idx, choice) =>
        set((s) =>
          update(s, clientId, (a) => {
            if (a.status !== 'in_progress' || a.checked[idx] || a.answers[idx] === choice) return null;
            const answers = [...a.answers];
            answers[idx] = choice;
            return changed(a, idx, { answers });
          }),
        ),
      toggleFlag: (clientId, idx) =>
        set((s) =>
          update(s, clientId, (a) => {
            if (a.status !== 'in_progress') return null;
            const flags = [...a.flags];
            flags[idx] = !flags[idx];
            return changed(a, idx, { flags });
          }),
        ),
      check: (clientId, idx) =>
        set((s) =>
          update(s, clientId, (a) => {
            if (a.mode !== 'learning' || a.answers[idx] === null || a.checked[idx]) return null;
            const checked = [...a.checked];
            checked[idx] = true;
            return { checked };
          }),
        ),
      go: (clientId, idx) => set((s) => update(s, clientId, (a) => (idx >= 0 && idx < a.answers.length && idx !== a.current ? { current: idx } : null))),
      handIn: (clientId, paper, by, now = Date.now()) =>
        set((s) => update(s, clientId, (a) => (a.status !== 'in_progress' ? null : { status: 'handed_in', handedInAt: now, by, result: markLocal(paper.questions, a.answers) }))),
      applyServer: (clientId, snap, receivedAt, sentSeq) =>
        set((s) =>
          update(s, clientId, (a) => {
            const patch: Partial<LocalAttempt> = { serverId: snap.id, synced: Math.max(a.synced, sentSeq) };
            // An attempt started offline reaches the server later than it began: the earlier deadline is the one that counts.
            const server = localDeadline(snap.deadlineAt, snap.serverNow, receivedAt);
            if (server !== null) patch.deadline = a.deadline !== null ? Math.min(a.deadline, server) : server;
            if (snap.status === 'submitted' && snap.result) {
              patch.result = snap.result;
              patch.confirmed = true;
              if (a.status === 'in_progress') {
                // Time ran out on the server before the phone noticed: what the server saved is what counts.
                patch.status = 'handed_in';
                patch.handedInAt = receivedAt;
                patch.by = snap.submittedBy ?? 'time';
              }
            }
            return patch;
          }),
        ),
      markRewarded: (clientId) => set((s) => update(s, clientId, (a) => (a.rewarded ? null : { rewarded: true }))),
      markLocalOnly: (clientId) => set((s) => update(s, clientId, (a) => (a.localOnly ? null : { localOnly: true }))),
      remove: (clientId) =>
        set((s) => {
          const { [clientId]: _gone, ...rest } = s.attempts;
          return { attempts: rest };
        }),
      clear: () => set({ attempts: {} }),
    }),
    { name: 'boshplus-exams', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ attempts: s.attempts }) },
  ),
);

/** The unfinished attempt at a paper, if there is one (the newest). */
export const openAttemptFor = (attempts: Record<string, LocalAttempt>, paperRef: string): LocalAttempt | undefined =>
  Object.values(attempts)
    .filter((a) => a.paperRef === paperRef && a.status === 'in_progress')
    .sort((a, b) => b.startedAt - a.startedAt)[0];

/** Every unfinished attempt, newest first (Home's "Continue your exam"). */
export const openAttempts = (attempts: Record<string, LocalAttempt>): LocalAttempt[] =>
  Object.values(attempts)
    .filter((a) => a.status === 'in_progress')
    .sort((a, b) => b.startedAt - a.startedAt);
