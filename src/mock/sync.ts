import { StudentApiError } from '@/lib/student-api';
import { useAcademicStore } from '@/store/academic';

import { mockApi, type MockApi } from './api';
import { myPapers, pendingAnswers } from './rules';
import { serverNow, useMock } from './store';

export type MockOutcome = 'ok' | 'offline' | 'signed-out' | 'unavailable' | 'failed';

export const outcomeOf = (error: unknown): MockOutcome => {
  if (!(error instanceof StudentApiError)) return 'failed';
  return error.code === 'offline' ? 'offline' : error.status === 401 ? 'signed-out' : error.code === 'not_configured' || error.code === 'rejected' ? 'unavailable' : 'failed';
};

/** Asks the server for the day, then saves the locked papers of the ticket that are not on the phone yet. */
export async function refreshDay(api: MockApi = mockApi): Promise<MockOutcome> {
  const path = useAcademicStore.getState().profile?.path;
  if (!path) return 'failed';
  try {
    useMock.getState().setDay(await api.day(path));
  } catch (error) {
    return outcomeOf(error);
  }
  await savePapers(api);
  return 'ok';
}

/** Downloads the locked papers still missing. True when every paper of the ticket is on the phone. */
export async function savePapers(api: MockApi = mockApi): Promise<boolean> {
  const { day, packs, sits } = useMock.getState();
  if (!day) return false;
  let all = true;
  for (const p of myPapers(day)) {
    if (packs[p.id] || sits[p.id]) continue;
    try {
      useMock.getState().setPack(p.id, await api.pack(p.id));
    } catch {
      all = false;
    }
  }
  return all;
}

export type OpenOutcome = 'opened' | 'early' | 'doors_closed' | 'no_seat' | 'not_yet' | MockOutcome;

/** Opens the paper: a moment of signal is needed here, for the key. Everything after that works without. */
export async function openPaper(paper: string, late: boolean, api: MockApi = mockApi): Promise<OpenOutcome> {
  try {
    if (!useMock.getState().packs[paper]) useMock.getState().setPack(paper, await api.pack(paper));
    const opened = await api.open(paper, late);
    if (useMock.getState().begin(paper, opened)) return 'opened';
    // The saved copy cannot be read (a damaged file, or the paper was corrected since): a fresh one, once.
    useMock.getState().setPack(paper, await api.pack(paper));
    return useMock.getState().begin(paper, opened) ? 'opened' : 'failed';
  } catch (error) {
    if (error instanceof StudentApiError && ['early', 'doors_closed', 'no_seat', 'not_yet'].includes(error.code)) return error.code as OpenOutcome;
    return outcomeOf(error);
  }
}

const running = new Map<string, Promise<MockOutcome>>();

/** Sends what the server has not confirmed yet, and the hand-in. One call per paper at a time; safe to call as often as wanted. */
export function syncSit(paper: string, api: MockApi = mockApi): Promise<MockOutcome> {
  const busy = running.get(paper);
  if (busy) return busy;
  const job = run(paper, api).finally(() => running.delete(paper));
  running.set(paper, job);
  return job;
}

async function run(paper: string, api: MockApi): Promise<MockOutcome> {
  // Something answered or handed in while a call was on its way goes with the next one.
  for (let i = 0; i < 3; i++) {
    const s = useMock.getState().sits[paper];
    if (!s || s.receivedAt) return 'ok';
    const events = pendingAnswers(s);
    const finished = s.status === 'finished' ? s.finishedAt : null;
    if (events.length === 0 && finished === null) return 'ok';
    try {
      const sit = await api.save(paper, events, finished);
      useMock.getState().applyServer(paper, sit, Date.now(), s.seq);
    } catch (error) {
      return outcomeOf(error);
    }
  }
  return 'ok';
}

/** Time that ran out while the app was closed, and anything not sent yet. */
export async function syncAllSits(api: MockApi = mockApi): Promise<void> {
  for (const s of Object.values(useMock.getState().sits)) {
    if (s.receivedAt) continue;
    if (s.status === 'open' && serverNow() >= s.deadline) useMock.getState().finish(s.paper);
    await syncSit(s.paper, api);
  }
}

/** One paper's result: the phone's copy when there is one, else the server's. `not_yet` before the results hour. */
export async function fetchResult(paper: string, api: MockApi = mockApi): Promise<MockOutcome | 'not_yet' | 'none'> {
  try {
    useMock.getState().setResult(await api.result(paper));
    return 'ok';
  } catch (error) {
    if (error instanceof StudentApiError && (error.code === 'not_yet' || error.code === 'none')) return error.code;
    return outcomeOf(error);
  }
}
