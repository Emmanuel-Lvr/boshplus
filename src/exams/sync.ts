import { getPaper } from '@/data/past-questions';
import type { AcademicPath } from '@/academic/types';
import { useAcademicStore } from '@/store/academic';

import { examsApi, ExamError, type ExamsApi } from './api';
import { examInput, pendingEvents } from './rules';
import { useExams } from './store';

/**
 * Sends an attempt's changes to the server: starts it there the first time, then saves the answers given since the last
 * reply, or hands it in. Safe to call as often as wanted (one call per attempt runs at a time) and with no connection (the
 * changes simply wait for the next call). The server's reply sets the deadline and, once handed in, the result.
 */

export interface SyncDeps {
  api: ExamsApi;
  /** The student's path, or null before they have chosen one. */
  path: () => AcademicPath | null;
  now: () => number;
}

const defaults = (): SyncDeps => ({ api: examsApi, path: () => useAcademicStore.getState().profile?.path ?? null, now: Date.now });

const running = new Map<string, Promise<SyncOutcome>>();

export type SyncOutcome = 'synced' | 'nothing' | 'offline' | 'local-only' | 'failed';

export function syncAttempt(clientId: string, deps: SyncDeps = defaults()): Promise<SyncOutcome> {
  const inFlight = running.get(clientId);
  if (inFlight) return inFlight;
  const job = run(clientId, deps).finally(() => running.delete(clientId));
  running.set(clientId, job);
  return job;
}

async function run(clientId: string, deps: SyncDeps): Promise<SyncOutcome> {
  const store = useExams.getState();
  let a = store.attempts[clientId];
  if (!a || a.localOnly || (a.status === 'handed_in' && a.confirmed)) return 'nothing';
  try {
    if (!a.serverId) {
      const path = deps.path();
      if (!path) return 'failed';
      const paper = getPaper(path, a.paperRef);
      if (!paper) {
        store.markLocalOnly(clientId);
        return 'local-only';
      }
      const snap = await deps.api.start({ ...examInput(paper), mode: a.mode, clientId, minutes: a.minutes });
      useExams.getState().applyServer(clientId, snap, deps.now(), 0);
      a = useExams.getState().attempts[clientId];
      if (!a?.serverId) return 'failed';
    }
    const sentSeq = a.seq;
    const events = pendingEvents(a.answers, a.flags, a.seqs, a.synced);
    if (a.status === 'handed_in') {
      const snap = await deps.api.submit(a.serverId!, events);
      useExams.getState().applyServer(clientId, snap, deps.now(), sentSeq);
      return 'synced';
    }
    if (events.length === 0) return 'nothing';
    const snap = await deps.api.save(a.serverId!, events);
    useExams.getState().applyServer(clientId, snap, deps.now(), sentSeq);
    return 'synced';
  } catch (error) {
    if (error instanceof ExamError) {
      if (error.code === 'offline') return 'offline';
      if (error.code === 'paper_changed' || error.code === 'not_found' || error.code === 'not_configured') {
        useExams.getState().markLocalOnly(clientId);
        return 'local-only';
      }
    }
    return 'failed';
  }
}

/** Every attempt that still has something to send (Home and the results screen call it when they open). */
export async function syncAll(deps: SyncDeps = defaults()): Promise<void> {
  const ids = Object.values(useExams.getState().attempts)
    .filter((a) => !a.localOnly && !(a.status === 'handed_in' && a.confirmed))
    .map((a) => a.clientId);
  for (const id of ids) await syncAttempt(id, deps);
}
