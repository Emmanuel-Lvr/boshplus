import { addDays } from './progress';

/** One day of a Daily Question strip. */
export interface DailyDot {
  /** The day as `YYYY-MM-DD`. */
  day: string;
  /** A daily question was answered that day. */
  on: boolean;
  today: boolean;
}

/**
 * How many days in a row ending today (or yesterday, while today is still open) a daily question was answered. `days` are the
 * answered days as `YYYY-MM-DD`, in any order.
 */
export function dailyRun(days: readonly string[], today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : addDays(today, -1);
  let run = 0;
  while (set.has(day)) {
    run += 1;
    day = addDays(day, -1);
  }
  return run;
}

/** The week that holds `today`, Monday first, with the days a daily question was answered. */
export function dailyWeek(days: readonly string[], today: string): DailyDot[] {
  const set = new Set(days);
  const [y, m, d] = today.split('-').map(Number);
  // getDay(): Sunday 0 … Saturday 6, so Monday is 6 days back on a Sunday.
  const back = (new Date(y, m - 1, d).getDay() + 6) % 7;
  const monday = addDays(today, -back);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    return { day, on: set.has(day), today: day === today };
  });
}

/** The seven days up to `today`, oldest first, with the days a daily question was answered. */
export function lastSevenDays(days: readonly string[], today: string): DailyDot[] {
  const set = new Set(days);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    return { day, on: set.has(day), today: i === 6 };
  });
}
