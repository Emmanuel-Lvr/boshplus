import type { LocalAttempt } from '@/exams/store';
import type { LocalJob } from '@/exams/writer';

import { MIN_SESSIONS, type Readiness } from './readiness';

/** What the one big card at the top of the Exam Centre offers (canvas "BoshPlus Exams redesign"). No screen or network in here. */

/** The newest paper Ollie finished writing that has never been opened. */
export function readyJob(jobs: Readonly<Record<string, LocalJob>>, attempts: Readonly<Record<string, LocalAttempt>>, best: Readonly<Record<string, unknown>>): LocalJob | undefined {
  const sat = new Set(Object.values(attempts).map((a) => a.paperRef));
  return Object.values(jobs)
    .filter((j) => j.paperRef && !sat.has(j.paperRef) && !best[j.paperRef])
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

/** How long a paper that could not be written is still worth a line. */
const STUCK_MS = 24 * 60 * 60 * 1000;

/** The last paper asked for, when it could not be written: said once here, because the student may have left the writing screen. */
export function stuckJob(jobs: Readonly<Record<string, LocalJob>>, now: number): LocalJob | undefined {
  const last = Object.values(jobs).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (!last || last.paperRef || now - last.createdAt > STUCK_MS) return undefined;
  return last.refusal || last.snapshot?.status === 'failed' ? last : undefined;
}

export interface NextSubject {
  subjectId: string;
  name: string;
  /** Why this one: the lowest readiness, never sat, not enough yet (`left` to go), or simply the only one. */
  why: 'weakest' | 'new' | 'more' | 'again';
  left: number;
}

/** The subject whose next paper helps most. "Weakest" is only said when there are at least two scores to compare. */
export function nextSubject(list: readonly Readiness[]): NextSubject | undefined {
  const scored = list.filter((r) => r.score !== null).sort((a, b) => (a.score as number) - (b.score as number));
  const pick = (r: Readiness, why: NextSubject['why']): NextSubject => ({ subjectId: r.subjectId, name: r.name, why, left: Math.max(1, MIN_SESSIONS - r.sessions) });
  if (scored.length > 1) return pick(scored[0], 'weakest');
  const open = list.filter((r) => r.score === null).sort((a, b) => a.sessions - b.sessions)[0];
  if (open) return pick(open, open.sessions === 0 ? 'new' : 'more');
  return scored[0] ? pick(scored[0], 'again') : undefined;
}
