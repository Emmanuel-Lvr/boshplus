import { weekMinutes, weekStart, type MinutesByDay } from './study-time';

/**
 * The study-time celebration: the week's goal reached. Pure rules; the study log keeps the record of what was celebrated and
 * Home shows the celebration (see src/app/goal-celebration.tsx).
 *
 * It is shown once per week (the record holds the Monday of the last week celebrated). The record only grows, so two phones
 * merge it with `max`. (A "new best day" popup used to be shown too and was removed; its `bestDay` stays in the synced record
 * so older app versions and other phones still read and merge it.)
 */

/** What has been celebrated. Synced with the study log. */
export interface Celebrated {
  /** Monday (`YYYY-MM-DD`) of the latest week whose goal was celebrated, or null. */
  goalWeek: string | null;
  /** The longest day, in minutes, celebrated as a best day by older app versions. Kept for sync; no longer shown. */
  bestDay: number;
}

export const NOTHING_CELEBRATED: Celebrated = { goalWeek: null, bestDay: 0 };

export type Celebration = { kind: 'goal'; week: string; minutes: number; goal: number };

/** The celebration due now, or null: the week's goal, once it is reached and not yet celebrated this week. */
export function dueCelebration(input: { today: string; minutesByDay: MinutesByDay; weeklyGoal: number; celebrated: Celebrated }): Celebration | null {
  const { today, minutesByDay, weeklyGoal, celebrated } = input;
  const week = weekStart(today);
  const done = weekMinutes(today, minutesByDay);
  if (weeklyGoal > 0 && done >= weeklyGoal && (celebrated.goalWeek ?? '') < week) return { kind: 'goal', week, minutes: done, goal: weeklyGoal };
  return null;
}

/** The record after `c` has been shown. Never moves backwards. */
export function claimCelebration(record: Celebrated, c: Celebration): Celebrated {
  return { ...record, goalWeek: (record.goalWeek ?? '') >= c.week ? record.goalWeek : c.week };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A record from storage or the network, or the empty record when it is not well formed. */
export function parseCelebrated(v: unknown): Celebrated {
  if (!v || typeof v !== 'object') return NOTHING_CELEBRATED;
  const { goalWeek, bestDay } = v as Record<string, unknown>;
  return {
    goalWeek: typeof goalWeek === 'string' && DAY.test(goalWeek) ? goalWeek : null,
    bestDay: typeof bestDay === 'number' && Number.isFinite(bestDay) && bestDay >= 0 && bestDay <= 16 * 60 ? Math.floor(bestDay) : 0,
  };
}

/** Two phones' records: the later week and the longer day. The same answer whichever side is `a`. */
export function mergeCelebrated(a: unknown, b: unknown): Celebrated {
  const x = parseCelebrated(a);
  const y = parseCelebrated(b);
  const goalWeek = x.goalWeek && y.goalWeek ? (x.goalWeek >= y.goalWeek ? x.goalWeek : y.goalWeek) : (x.goalWeek ?? y.goalWeek);
  return { goalWeek, bestDay: Math.max(x.bestDay, y.bestDay) };
}
