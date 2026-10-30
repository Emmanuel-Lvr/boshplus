import type { AcademicProfile } from '@/academic/types';
import { fetchBank, type PracticeQuestion } from '@/lib/practice';
import { useQuestionBank } from '@/store/question-bank';

import { avoidList, bankKey, toBankQuestions, unseenCount, type BankEntry } from './bank';
import type { BankScope } from './scope';

/** How many questions one request asks for. Fewer come back, because the second solve drops any it disagrees with: from one to nine, depending on the topic. */
export const BATCH = 10;
/** Most batches asked for in one go: two are enough to fill a lesson, and a third would just be a longer wait. */
const MAX_BATCHES = 2;

export type EnsureStatus =
  /** Enough unasked questions were already saved. */
  | 'ready'
  /** New questions were written and saved. */
  | 'filled'
  /** Some were written, but not as many as needed. */
  | 'partial'
  /** The phone could not reach the server. */
  | 'offline'
  /** The student has not agreed to use AI, so nothing was asked. */
  | 'no-consent'
  /** The server could not write good questions right now (busy, over a limit, or nothing passed the check). */
  | 'failed';

export interface EnsureDeps {
  fetch: (profile: AcademicProfile, scope: BankScope, language: 'en' | 'fr', options: { count?: number; avoid?: string[] }) => Promise<PracticeQuestion[]>;
  /** Has the student agreed to use AI? Background work never asks. */
  consented: () => boolean;
  entry: (key: string) => BankEntry | undefined;
  add: (key: string, incoming: ReturnType<typeof toBankQuestions>) => void;
}

const defaults = (consented: () => boolean): EnsureDeps => ({
  fetch: fetchBank,
  consented,
  entry: (key) => useQuestionBank.getState().banks[key],
  add: (key, incoming) => useQuestionBank.getState().add(key, incoming),
});

/** One request per bank at a time, so a screen and the background top-up never write the same lesson twice. `need` is what it was asked for. */
const inflight = new Map<string, { need: number; job: Promise<EnsureStatus> }>();

/** Whether a failure was the phone being offline (the app's own offline error), rather than the server saying no. */
const isOffline = (error: unknown) => !!error && typeof error === 'object' && (error as { code?: unknown }).code === 'offline';

/**
 * Makes sure a bank holds at least `need` questions the student has not been asked yet, writing a batch (or two) when it
 * does not. It saves what it gets and says what happened; it never throws, so a quiz can always fall back to what is saved.
 */
export function ensureBank(
  profile: AcademicProfile,
  scope: BankScope,
  language: 'en' | 'fr',
  need: number,
  consented: () => boolean,
  deps: EnsureDeps = defaults(consented),
): Promise<EnsureStatus> {
  const key = bankKey(profile.path, language, scope);
  if (unseenCount(deps.entry(key)) >= need) return Promise.resolve('ready');
  const running = inflight.get(key);
  if (running) {
    // It was started for someone who needed no more than this caller: its result is this caller's too.
    if (running.need >= need) return running.job;
    // This caller needs more than the running request will write. Wait for it, then top up if it was not enough, unless it
    // failed (asking straight away again would only fail the same way).
    return running.job.then((status) => (status === 'filled' || status === 'partial' || status === 'ready' ? ensureBank(profile, scope, language, need, consented, deps) : status));
  }

  const job = (async (): Promise<EnsureStatus> => {
    if (!deps.consented()) return 'no-consent';
    let wrote = 0;
    for (let i = 0; i < MAX_BATCHES && unseenCount(deps.entry(key)) < need; i++) {
      const entry = deps.entry(key);
      let batch: PracticeQuestion[];
      try {
        batch = await deps.fetch(profile, scope.kind === 'mixed' ? { ...scope, round: entry?.batches ?? 0 } : scope, language, { count: BATCH, avoid: avoidList(entry) });
      } catch (error) {
        if (wrote > 0) break;
        return isOffline(error) ? 'offline' : 'failed';
      }
      const kept = toBankQuestions(batch);
      if (kept.length === 0) {
        if (wrote > 0) break;
        return 'failed';
      }
      deps.add(key, kept);
      wrote += kept.length;
    }
    return unseenCount(deps.entry(key)) >= need ? 'filled' : wrote > 0 ? 'partial' : 'failed';
  })().finally(() => inflight.delete(key));

  inflight.set(key, { need, job });
  return job;
}
