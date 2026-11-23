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

/** True when every day strictly between `from` and `to` is in `frozen` (a streak freeze covered it). With no days between, true. */
export function gapCovered(from: string, to: string, frozen: readonly string[]): boolean {
  for (let day = addDays(from, 1); day < to; day = addDays(day, 1)) if (!frozen.includes(day)) return false;
  return true;
}

/** Streak after being active on `today`, given the previous streak, last active day and the days a streak freeze covered. */
export function advanceStreak(streak: number, lastActive: string | null, today: string, frozen: readonly string[] = []): number {
  // A last day later than today (another phone a time zone ahead synced it, or the clock was set back) is not a broken streak.
  if (lastActive && lastActive >= today) return Math.max(1, streak);
  if (lastActive && lastActive < today && gapCovered(lastActive, today, frozen)) return streak + 1;
  return 1;
}

/** A streak only survives until the end of the day after the last activity (or later when freezes covered the days missed). */
export function liveStreak(streak: number, lastActive: string | null, today: string, frozen: readonly string[] = []): number {
  if (!lastActive) return 0;
  if (lastActive >= today) return streak;
  // Today is not over, so the days that must be covered are those up to yesterday.
  return gapCovered(lastActive, today, frozen) ? streak : 0;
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
