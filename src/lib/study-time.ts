import { addDays, dayKey } from './progress';

/** Pure rules for the study-time tracker: heat levels, the calendar grids, totals and streaks. No React or storage in here. */

export type MinutesByDay = Record<string, number>;

/** How many weeks the heat map shows. */
export const HEATMAP_WEEKS = 26;

/** Minutes of study that earn each heat level (1 to 4); anything above the last is level 4. */
export const HEAT_STEPS = [1, 15, 30, 60] as const;

/** 0 for no study, then 1 to 4 for light to heavy days. */
export function heatLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes < HEAT_STEPS[0]) return 0;
  if (minutes < HEAT_STEPS[1]) return 1;
  if (minutes < HEAT_STEPS[2]) return 2;
  if (minutes < HEAT_STEPS[3]) return 3;
  return 4;
}

export const minutesOf = (seconds: number): number => Math.floor(Math.max(0, seconds) / 60);

/** "45m", "1h", "1h 25m". Zero is "0m". */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest}m`;
  return rest === 0 ? `${h}h` : `${h}h ${rest}m`;
}

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Monday of the week the day falls in (weeks start on Monday). */
export function weekStart(key: string): string {
  const dow = (parse(key).getDay() + 6) % 7; // Monday = 0
  return addDays(key, -dow);
}

export interface HeatCell {
  key: string;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** After today: shown faint and not tappable. */
  future: boolean;
}

export interface Heatmap {
  /** One array of 7 cells (Monday to Sunday) per week, oldest week first. The last week contains today. */
  columns: HeatCell[][];
  /** The month name's short form is added by the screen; `column` is where that month's first week starts. */
  months: { column: number; month: number; year: number }[];
}

/** The last `weeks` weeks as columns of days, ending with the week of `today`. */
export function heatmap(today: string, minutesByDay: MinutesByDay, weeks: number = HEATMAP_WEEKS): Heatmap {
  const firstMonday = addDays(weekStart(today), -7 * (weeks - 1));
  const columns: HeatCell[][] = [];
  const months: Heatmap['months'] = [];
  let lastMonth = -1;
  for (let w = 0; w < weeks; w += 1) {
    const column: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const key = addDays(firstMonday, w * 7 + d);
      const minutes = minutesByDay[key] ?? 0;
      column.push({ key, minutes, level: heatLevel(minutes), future: key > today });
    }
    columns.push(column);
    // A month is labelled above the first week whose Monday falls in it.
    const monday = parse(column[0].key);
    if (monday.getMonth() !== lastMonth) {
      months.push({ column: w, month: monday.getMonth(), year: monday.getFullYear() });
      lastMonth = monday.getMonth();
    }
  }
  return { columns, months };
}

export interface MonthCell {
  key: string;
  day: number;
  /** False for the days of the neighbouring months that fill the first and last week. */
  inMonth: boolean;
}

/** The weeks (Monday first) that cover a month, padded with the neighbouring months' days. `month` is 0 to 11. */
export function monthGrid(year: number, month: number): MonthCell[][] {
  const first = dayKey(new Date(year, month, 1));
  const start = weekStart(first);
  const lastDay = new Date(year, month + 1, 0).getDate();
  const last = dayKey(new Date(year, month, lastDay));
  const weeks: MonthCell[][] = [];
  for (let cursor = start; cursor <= last; cursor = addDays(cursor, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, d) => {
        const key = addDays(cursor, d);
        const date = parse(key);
        return { key, day: date.getDate(), inMonth: date.getMonth() === month && date.getFullYear() === year };
      }),
    );
  }
  return weeks;
}

/** The month before or after (`delta` of -1 or 1), rolling the year over. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** Minutes studied from Monday of `today`'s week up to and including today. */
export function weekMinutes(today: string, minutesByDay: MinutesByDay): number {
  let total = 0;
  for (let key = weekStart(today); key <= today; key = addDays(key, 1)) total += minutesByDay[key] ?? 0;
  return total;
}

/**
 * Days in a row with some study, counting back from today. A day that is not over yet does not break the streak:
 * if today is still empty, the streak runs back from yesterday.
 */
export function studyStreak(today: string, minutesByDay: MinutesByDay): number {
  let key = (minutesByDay[today] ?? 0) > 0 ? today : addDays(today, -1);
  let n = 0;
  while ((minutesByDay[key] ?? 0) > 0) {
    n += 1;
    key = addDays(key, -1);
  }
  return n;
}

export interface StudyTotals {
  totalMinutes: number;
  activeDays: number;
  best: { key: string; minutes: number } | null;
}

export function totals(minutesByDay: MinutesByDay): StudyTotals {
  let totalMinutes = 0;
  let activeDays = 0;
  let best: StudyTotals['best'] = null;
  for (const [key, minutes] of Object.entries(minutesByDay)) {
    if (minutes <= 0) continue;
    totalMinutes += minutes;
    activeDays += 1;
    if (!best || minutes > best.minutes || (minutes === best.minutes && key > best.key)) best = { key, minutes };
  }
  return { totalMinutes, activeDays, best };
}

export const GOAL_STEP = 30;
export const GOAL_MIN = 30;
export const GOAL_MAX = 24 * 60;
export const DEFAULT_GOAL = 150;

/** A weekly goal in minutes, kept to whole steps of 30 within sensible limits. */
export function clampGoal(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_GOAL;
  return Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(minutes / GOAL_STEP) * GOAL_STEP));
}

/** 0 to 100: how much of the weekly goal is done. */
export const goalPercent = (done: number, goal: number): number => (goal <= 0 ? 0 : Math.min(100, Math.round((done / goal) * 100)));
