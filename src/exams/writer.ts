import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicProfile } from '@/academic/types';
import type { PastPaper } from '@/data/past-questions';
import { useAcademicStore } from '@/store/academic';
import { useAiPapers } from '@/store/ai-papers';
import { appStorage } from '@/store/storage';

import { examsApi, ExamError, type ExamsApi } from './api';
import { newClientId } from './rules';
import type { JobSnapshot, NewPaperInput, StoredPaper } from './types';

/**
 * Papers Professor Ollie writes on the server, as this phone follows them. The server keeps the job (0018_exam_writer.sql);
 * the phone keeps its id and how far it had got, asks for the next batch while the "writing" screen is open, and once the paper
 * is ready keeps a copy of it with the other practice papers, so it opens and can be sat offline.
 */

export interface LocalJob {
  clientId: string;
  /** The server's id, once the job exists there. */
  serverId: string | null;
  input: NewPaperInput;
  subject: string;
  snapshot: JobSnapshot | null;
  /** The paper is on this phone. */
  paperRef: string | null;
  /** A refusal that needs the student (Premium, today's limit) rather than a retry. */
  refusal: { code: string; message: string } | null;
  createdAt: number;
}

interface JobsState {
  jobs: Record<string, LocalJob>;
  add: (job: LocalJob) => void;
  patch: (clientId: string, patch: Partial<LocalJob>) => void;
  remove: (clientId: string) => void;
  clear: () => void;
}

export const useExamJobs = create<JobsState>()(
  persist(
    (set) => ({
      jobs: {},
      add: (job) => set((s) => ({ jobs: { ...s.jobs, [job.clientId]: job } })),
      patch: (clientId, patch) => set((s) => (s.jobs[clientId] ? { jobs: { ...s.jobs, [clientId]: { ...s.jobs[clientId], ...patch } } } : s)),
      remove: (clientId) =>
        set((s) => {
          const { [clientId]: _gone, ...rest } = s.jobs;
          return { jobs: rest };
        }),
      clear: () => set({ jobs: {} }),
    }),
    { name: 'boshplus-exam-jobs', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ jobs: s.jobs }) },
  ),
);

/** A paper the server wrote, in the shape the rest of the app knows (a practice paper, marked as stored on the server). */
export function toPastPaper(p: StoredPaper): PastPaper {
  const created = Date.parse(p.createdAt);
  const number = Number(p.label.match(/(\d+)\s*$/)?.[1] ?? 1);
  return {
    id: p.ref,
    academicPath: p.path,
    subjectId: p.subjectId ?? '',
    subject: p.subject,
    year: new Date(Number.isNaN(created) ? Date.now() : created).getFullYear(),
    paper: number,
    label: p.label,
    title: p.kind === 'topics' ? 'Topic paper · written by Ollie' : 'Mock exam · written by Ollie',
    durationMin: p.durationMin,
    difficulty: 'Medium',
    free: p.free,
    questions: p.questions.map((q) => ({
      id: `${p.ref}:${q.ref}`,
      prompt: q.prompt,
      options: q.options,
      correct: q.correct,
      explanation: [{ text: q.explanation }],
      xp: 10,
      ...(q.hint ? { tip: q.hint } : {}),
      ...(q.topic ? { topic: q.topic } : {}),
    })),
    ai: true,
    stored: true,
    createdAt: Number.isNaN(created) ? Date.now() : created,
  };
}

export interface WriterDeps {
  api: ExamsApi;
  profile: () => AcademicProfile | null;
  save: (paper: PastPaper) => void;
}

const defaults = (): WriterDeps => ({ api: examsApi, profile: () => useAcademicStore.getState().profile, save: (p) => useAiPapers.getState().add(p) });

/** Asks the server to plan a new paper. Returns the phone's id for it (the job is kept even when the server refuses, to say why). */
export async function newPaper(input: Omit<NewPaperInput, 'clientId'>, subject: string, deps: WriterDeps = defaults()): Promise<string> {
  const clientId = newClientId();
  const job: LocalJob = { clientId, serverId: null, input: { ...input, clientId }, subject, snapshot: null, paperRef: null, refusal: null, createdAt: Date.now() };
  useExamJobs.getState().add(job);
  await startJob(clientId, deps);
  return clientId;
}

export type StepOutcome = 'writing' | 'ready' | 'failed' | 'refused' | 'offline' | 'error';

async function startJob(clientId: string, deps: WriterDeps): Promise<StepOutcome> {
  const job = useExamJobs.getState().jobs[clientId];
  const profile = deps.profile();
  if (!job || !profile) return 'error';
  try {
    const snap = await deps.api.create(job.input, profile);
    useExamJobs.getState().patch(clientId, { serverId: snap.id, snapshot: snap, refusal: null });
    return 'writing';
  } catch (error) {
    return failed(clientId, error);
  }
}

function failed(clientId: string, error: unknown): StepOutcome {
  if (error instanceof ExamError) {
    if (error.code === 'offline') return 'offline';
    // Things only the student (or the owner) can change: shown, not retried. Signed out counts: a retry cannot sign them in.
    if (error.code === 'premium_required' || error.code === 'quota' || error.code === 'not_configured' || error.code === 'bad_request' || error.code === 'unauthorized') {
      useExamJobs.getState().patch(clientId, { refusal: { code: error.code, message: error.message } });
      return 'refused';
    }
  }
  return 'error';
}

/** One step further: starts the job if the server does not have it yet, writes the next batch, and fetches the paper when it is ready. */
export async function stepJob(clientId: string, deps: WriterDeps = defaults()): Promise<StepOutcome> {
  let job = useExamJobs.getState().jobs[clientId];
  if (!job) return 'error';
  if (job.refusal) return 'refused';
  if (job.paperRef) return 'ready';
  if (!job.serverId) {
    const started = await startJob(clientId, deps);
    if (started !== 'writing') return started;
    job = useExamJobs.getState().jobs[clientId];
  }
  const profile = deps.profile();
  if (!profile || !job.serverId) return 'error';
  try {
    let snap = job.snapshot;
    if (!snap || snap.status === 'writing') {
      snap = await deps.api.write(job.serverId, profile);
      useExamJobs.getState().patch(clientId, { snapshot: snap });
    }
    if (snap.status === 'failed' || snap.status === 'cancelled') return 'failed';
    if (snap.status === 'ready' && snap.paperRef) {
      const paper = toPastPaper(await deps.api.paper(snap.paperRef));
      // Cancelled, or signed out, while the paper was on its way: nothing is kept.
      if (!useExamJobs.getState().jobs[clientId]) return 'error';
      deps.save(paper);
      useExamJobs.getState().patch(clientId, { paperRef: paper.id });
      return 'ready';
    }
    return 'writing';
  } catch (error) {
    return failed(clientId, error);
  }
}

const running = new Set<string>();

/**
 * Keeps writing until the paper is ready, fails, or `keepGoing` says stop (the screen closed). Waits a little after a lost
 * connection before trying again. One runner per job.
 */
export async function runJob(clientId: string, keepGoing: () => boolean, deps: WriterDeps = defaults(), wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<StepOutcome> {
  if (running.has(clientId)) return 'writing';
  running.add(clientId);
  try {
    let errors = 0;
    for (;;) {
      const before = useExamJobs.getState().jobs[clientId]?.snapshot?.done ?? -1;
      const outcome = await stepJob(clientId, deps);
      if (outcome === 'ready' || outcome === 'failed' || outcome === 'refused') return outcome;
      if (!keepGoing()) return outcome;
      if (outcome === 'offline' || outcome === 'error') {
        errors += 1;
        if (errors >= 5) return outcome;
        await wait(Math.min(30_000, 3_000 * errors));
        if (!keepGoing()) return outcome;
      } else {
        errors = 0;
        // Another phone (or an earlier call) is writing the next batch: wait for it rather than asking again at once.
        if ((useExamJobs.getState().jobs[clientId]?.snapshot?.done ?? -1) === before) await wait(4_000);
      }
    }
  } finally {
    running.delete(clientId);
  }
}

const following = new Map<string, Promise<StepOutcome>>();

/**
 * Keeps a paper being written for as long as it is wanted and the app is open, whichever screen the student is on. Asked twice
 * for the same job (the writing screen, then the Exam Centre), both get the one run and how it ended.
 */
export function followJob(clientId: string, run: (clientId: string, keepGoing: () => boolean) => Promise<StepOutcome> = runJob): Promise<StepOutcome> {
  const going = following.get(clientId);
  if (going) return going;
  const next = run(clientId, () => !!useExamJobs.getState().jobs[clientId]).finally(() => following.delete(clientId));
  following.set(clientId, next);
  return next;
}

export async function cancelJob(clientId: string, deps: WriterDeps = defaults()): Promise<void> {
  const job = useExamJobs.getState().jobs[clientId];
  if (job?.serverId) await deps.api.cancel(job.serverId).catch(() => undefined);
  useExamJobs.getState().remove(clientId);
}

/** Jobs still being written (Home shows them), newest first. */
export const jobsInProgress = (jobs: Record<string, LocalJob>): LocalJob[] =>
  Object.values(jobs)
    .filter((j) => !j.paperRef && !j.refusal && j.snapshot?.status !== 'failed' && j.snapshot?.status !== 'cancelled')
    .sort((a, b) => b.createdAt - a.createdAt);
