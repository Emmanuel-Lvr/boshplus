import { totals, weekMinutes, weekStart, type MinutesByDay } from './study-time';

/**
 * Small celebrations for study time: the week's goal reached, and a new best day. Pure rules; the study log keeps the record of
 * what was celebrated and Home shows the celebration (see src/app/goal-celebration.tsx).
 *
 * Each is shown once: the goal once per week (the record holds the Monday of the last week celebrated), a best day once per
 * height (the record holds the highest day, in minutes, already celebrated). Both only grow, so two phones merge them with `max`.
 */

/** What has been celebrated. Synced with the study log. */
export interface Celebrated {
  /** Monday (`YYYY-MM-DD`) of the latest week whose goal was celebrated, or null. */
  goalWeek: string | null;
  /** The longest day, in minutes, already celebrated as a best day. */
  bestDay: number;
}

export const NOTHING_CELEBRATED: Celebrated = { goalWeek: null, bestDay: 0 };

/** A day has to be at least this long to count as a record: a first quick quiz is not one. */
export const MIN_RECORD_MINUTES = 30;

export type Celebration = { kind: 'goal'; week: string; minutes: number; goal: number } | { kind: 'record'; minutes: number };

/**
 * The celebration due now, or null. The goal comes first; a best day waits for the next look. A best day is today's study beating
 * every earlier day and every height already celebrated, so it can only be today's.
 */
export function dueCelebration(input: { today: string; minutesByDay: MinutesByDay; weeklyGoal: number; celebrated: Celebrated }): Celebration | null {
  const { today, minutesByDay, weeklyGoal, celebrated } = input;
  const week = weekStart(today);
  const done = weekMinutes(today, minutesByDay);
  if (weeklyGoal > 0 && done >= weeklyGoal && (celebrated.goalWeek ?? '') < week) return { kind: 'goal', week, minutes: done, goal: weeklyGoal };

  const todayMinutes = minutesByDay[today] ?? 0;
  if (todayMinutes < MIN_RECORD_MINUTES) return null;
  const earlier = totals(Object.fromEntries(Object.entries(minutesByDay).filter(([key]) => key !== today))).best?.minutes ?? 0;
  if (todayMinutes > Math.max(earlier, celebrated.bestDay)) return { kind: 'record', minutes: todayMinutes };
  return null;
}

/** The record after `c` has been shown. Never moves backwards. */
export function claimCelebration(record: Celebrated, c: Celebration): Celebrated {
  return c.kind === 'goal'
    ? { ...record, goalWeek: (record.goalWeek ?? '') >= c.week ? record.goalWeek : c.week }
    : { ...record, bestDay: Math.max(record.bestDay, c.minutes) };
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
