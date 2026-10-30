import { addDays } from './progress';

/**
 * Streak milestones: every multiple of five days (5, 10, 15 … for ever) gets a full-screen celebration, once.
 * Pure rules only; the user store calls them when the streak is updated, the reward screen claims and shows them.
 *
 * A streak "run" is named by the day it started (`today` minus `streak - 1` days). The record of what has been
 * celebrated is the highest milestone shown in the latest run, so:
 * - the same milestone is never shown twice for one run (reopening the app, a second session that day, a restart);
 * - a run that broke and was rebuilt starts again from nothing, so its 5 days are celebrated afresh;
 * - an older run never wins over a newer one, even when a slow sync from another phone arrives late.
 */

export const STREAK_MILESTONE_STEP = 5;

/** What has been celebrated: the run it belongs to and the highest milestone shown in it. Synced with the account. */
export interface MilestoneRecord {
  /** Local day (`YYYY-MM-DD`) the run started. */
  runStart: string;
  days: number;
}

/** A milestone that is due: shown by the reward screen, then claimed with `claimMilestone`. */
export interface DueMilestone {
  days: number;
  runStart: string;
}

export function isStreakMilestone(days: number): boolean {
  return Number.isInteger(days) && days > 0 && days % STREAK_MILESTONE_STEP === 0;
}

/** The first day of a run that is `streak` days long on `today`. */
export function runStartOf(streak: number, today: string): string {
  return addDays(today, -(Math.max(streak, 1) - 1));
}

/** True when `record` already covers this milestone of this run (or belongs to a newer run). */
export function isClaimed(due: DueMilestone, record: MilestoneRecord | null | undefined): boolean {
  if (!record) return false;
  if (record.runStart > due.runStart) return true;
  return record.runStart === due.runStart && record.days >= due.days;
}

/**
 * The milestone to celebrate after the streak was updated to `streak` on `today`, or null. Only the streak as it stands
 * counts: a milestone passed while the app could not show it is not brought back later as an out-of-date pop-up.
 */
export function dueMilestone(streak: number, today: string, record: MilestoneRecord | null | undefined): DueMilestone | null {
  if (!isStreakMilestone(streak)) return null;
  const due = { days: streak, runStart: runStartOf(streak, today) };
  return isClaimed(due, record) ? null : due;
}

/** The record after `due` has been shown. Never moves backwards. */
export function claimMilestone(record: MilestoneRecord | null | undefined, due: DueMilestone): MilestoneRecord {
  return isClaimed(due, record) && record ? record : { runStart: due.runStart, days: due.days };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A record from storage or the network, or null when it is not well formed. */
export function parseMilestoneRecord(v: unknown): MilestoneRecord | null {
  if (!v || typeof v !== 'object') return null;
  const { runStart, days } = v as Record<string, unknown>;
  if (typeof runStart !== 'string' || !DAY.test(runStart) || !isStreakMilestone(days as number)) return null;
  return { runStart, days: days as number };
}

/** Two phones' records: the newer run wins; in the same run, the higher milestone. The same answer whichever side is `a`. */
export function mergeMilestoneRecords(a: unknown, b: unknown): MilestoneRecord | null {
  const x = parseMilestoneRecord(a);
  const y = parseMilestoneRecord(b);
  if (!x || !y) return x ?? y;
  if (x.runStart !== y.runStart) return x.runStart > y.runStart ? x : y;
  return x.days >= y.days ? x : y;
}
