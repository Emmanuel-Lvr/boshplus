import { addDays } from './progress';

/**
 * Streak freezes: a freeze quietly covers ONE missed day so the streak is not lost. They are earned, not bought (spending XP
 * would lower a student's level): one each time the streak reaches a multiple of 5 days, and at most two are kept at a time.
 *
 * What is stored is a counter of freezes ever earned and the list of days a freeze covered; the freezes held are the
 * difference. Both only grow, so two phones merge them without ever losing or doubling one (see mergeProgress).
 */

/** A freeze is earned each time the streak reaches a multiple of this many days. */
export const FREEZE_EVERY = 5;
/** Most freezes held at once. */
export const MAX_FREEZES = 2;
/** Most covered days the account will hold (a sanity limit: a student earns one freeze per 5 streak days, so real lists are short). The list is never trimmed otherwise, because the freezes held are earned minus its length. */
export const MAX_FROZEN_DAYS = 400;

/** Freezes the student holds now. */
export const heldFreezes = (earned: number, frozenDays: readonly string[]): number => Math.max(0, Math.floor(earned) - frozenDays.length);

/** The new `earned` counter after the streak went from `before` to `after`: one more when a multiple of 5 was reached and there is room. */
export function earnedAfter(earned: number, frozenDays: readonly string[], before: number, after: number): number {
  const reached = after > before && after % FREEZE_EVERY === 0;
  return reached && heldFreezes(earned, frozenDays) < MAX_FREEZES ? earned + 1 : earned;
}

/**
 * The day to cover with a freeze, or null. Only when exactly yesterday was missed (the student was last active the day before
 * that), the streak is worth saving, and a freeze is held. A longer break is not covered: it would take more than one freeze.
 */
export function dayToFreeze(input: { streak: number; lastActive: string | null; today: string; earned: number; frozenDays: readonly string[] }): string | null {
  const { streak, lastActive, today, earned, frozenDays } = input;
  if (streak < 2 || !lastActive || heldFreezes(earned, frozenDays) < 1) return null;
  const yesterday = addDays(today, -1);
  if (lastActive !== addDays(today, -2) || frozenDays.includes(yesterday)) return null;
  return yesterday;
}

/** Adds a covered day, keeping the list sorted and free of repeats. */
export function withFrozenDay(frozenDays: readonly string[], day: string): string[] {
  return [...new Set([...frozenDays, day])].sort();
}
