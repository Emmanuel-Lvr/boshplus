import { addDays } from './progress';
import { formatDuration, weekStart, type MinutesByDay } from './study-time';

/** Pure rules for the "Today" card on Home and the weekly report: no React, no storage. */

/** Smallest daily target: a student with a tiny weekly goal still has something worth doing each day. */
export const MIN_DAILY_MINUTES = 10;

/** The weekly goal spread over seven days, rounded up to a friendly 5 minutes. */
export function dailyTarget(weeklyGoal: number): number {
  const perDay = Math.ceil(weeklyGoal / 7 / 5) * 5;
  return Math.max(MIN_DAILY_MINUTES, perDay);
}

export type TodayAction = 'revise' | 'learn' | 'done';

export interface TodayPlan {
  /** Minutes asked of the student today, studied so far, and left (never below zero). */
  target: number;
  done: number;
  left: number;
  /** 0 to 100. */
  percent: number;
  /** Review cards due today (cards already scheduled; new cards are not counted). */
  due: number;
  /** Days to the exam, or null when none is set or it has passed. */
  examDays: number | null;
  /** What the button does: revise when cards are due, learn while time is left, otherwise the day is done. */
  action: TodayAction;
}

export function todayPlan(input: { minutesToday: number; weeklyGoal: number; due: number; examDays: number | null }): TodayPlan {
  const target = dailyTarget(input.weeklyGoal);
  const done = Math.max(0, Math.round(input.minutesToday));
  const due = Math.max(0, Math.floor(input.due));
  return {
    target,
    done,
    left: Math.max(0, target - done),
    percent: Math.min(100, Math.round((done / target) * 100)),
    due,
    examDays: input.examDays,
    action: due > 0 ? 'revise' : done < target ? 'learn' : 'done',
  };
}

/** How many scheduled cards are due on or before `today` (`YYYY-MM-DD` compares as text). */
export function dueCount(cards: Record<string, { due: string }>, today: string): number {
  let n = 0;
  for (const c of Object.values(cards)) if (c.due <= today) n += 1;
  return n;
}

export interface WeeklyReport {
  /** Monday of the week reported (the last full week before the one `today` is in). */
  from: string;
  total: number;
  /** The week before that. */
  previous: number;
  /** Change against the week before, in percent, or null when that week had no study. */
  changePercent: number | null;
  activeDays: number;
  best: { key: string; minutes: number } | null;
  /** Minutes for each day, Monday to Sunday. */
  days: number[];
  goalMet: boolean;
}

/** The last full week (Monday to Sunday) against the one before it and the weekly goal. */
export function weeklyReport(today: string, minutesByDay: MinutesByDay, weeklyGoal: number): WeeklyReport {
  const from = addDays(weekStart(today), -7);
  const days = Array.from({ length: 7 }, (_, i) => minutesByDay[addDays(from, i)] ?? 0);
  const total = days.reduce((a, b) => a + b, 0);
  const previous = Array.from({ length: 7 }, (_, i) => minutesByDay[addDays(from, i - 7)] ?? 0).reduce((a, b) => a + b, 0);
  let best: WeeklyReport['best'] = null;
  days.forEach((minutes, i) => {
    if (minutes > 0 && (!best || minutes >= best.minutes)) best = { key: addDays(from, i), minutes };
  });
  return {
    from,
    total,
    previous,
    changePercent: previous > 0 ? Math.round(((total - previous) / previous) * 100) : null,
    activeDays: days.filter((m) => m > 0).length,
    best,
    days,
    goalMet: total >= weeklyGoal,
  };
}

/** True when last week has anything worth showing. */
export const hasReport = (r: WeeklyReport): boolean => r.total > 0 || r.previous > 0;

/** "3h 20m, up 25%" style summary for one line; null when there is nothing to say. */
export function reportLine(r: WeeklyReport, words: { up: string; down: string; same: string }): string | null {
  if (!hasReport(r)) return null;
  const time = formatDuration(r.total);
  if (r.changePercent === null) return time;
  if (r.changePercent === 0) return `${time}, ${words.same}`;
  return `${time}, ${(r.changePercent > 0 ? words.up : words.down).replace('{n}', String(Math.abs(r.changePercent)))}`;
}
