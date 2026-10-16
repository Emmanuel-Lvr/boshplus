/** Pure progress rules: day keys, the level curve and streak maths. No React or storage in here. */

/** Local calendar day as `YYYY-MM-DD`. Streaks follow the student's own midnight, not UTC. */
export function dayKey(date: Date = new Date()): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

export function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + delta));
}

/** XP needed to climb from `level` to `level + 1`: 100 at Level 1, then 50 more each level. */
export function xpToNext(level: number): number {
  return 100 + 50 * (level - 1);
}

/** Cumulative XP at which `level` starts. */
export function xpAtLevel(level: number): number {
  const n = level - 1;
  return 100 * n + 25 * n * (n - 1);
}

export function levelFor(totalXp: number): number {
  let level = 1;
  while (totalXp >= xpAtLevel(level + 1)) level += 1;
  return level;
}

/** Streak after being active on `today`, given the previous streak and last active day. */
export function advanceStreak(streak: number, lastActive: string | null, today: string): number {
  if (lastActive === today) return streak;
  if (lastActive === addDays(today, -1)) return streak + 1;
  return 1;
}

/** A streak only survives until the end of the day after the last activity. */
export function liveStreak(streak: number, lastActive: string | null, today: string): number {
  if (!lastActive) return 0;
  return lastActive === today || lastActive === addDays(today, -1) ? streak : 0;
}

/** The streak length that gets its own full-screen celebration. */
export const STREAK_CELEBRATION_DAYS = 5;

/**
 * The celebration shows on the day the streak reaches `STREAK_CELEBRATION_DAYS`, once: `celebratedOn` is the day it was last
 * shown. Keyed by day rather than by "first session of the day", so a lesson whose quiz was abandoned does not swallow it.
 */
export function shouldCelebrateStreak(streak: number, celebratedOn: string | null, today: string): boolean {
  return streak === STREAK_CELEBRATION_DAYS && celebratedOn !== today;
}

/**
 * The XP ledger: XP is counted per device (each phone adds only to its own entry), so two phones that earn XP while apart both
 * count when they meet. This entry holds XP from before the ledger existed (and from phones that predate it); every phone has
 * the same copy of it, so it is merged by taking the larger, never added up twice.
 */
export const LEGACY_XP_KEY = 'legacy';

/** The ledger after `deviceId` earns `xp` more. */
export function earnedLedger(ledger: Record<string, number>, deviceId: string, xp: number): Record<string, number> {
  return xp > 0 ? { ...ledger, [deviceId]: (ledger[deviceId] ?? 0) + xp } : ledger;
}
