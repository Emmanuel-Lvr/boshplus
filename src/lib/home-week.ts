import { addDays } from './progress';
import { weekStart, type MinutesByDay } from './study-time';

/**
 * The week on Home, from the student's own record. Pure rules, no screens or stores.
 *
 * The flame row shows Monday to Sunday: a day with any quiz, lesson or review lit a flame, a day a streak freeze covered shows
 * the freeze, today has a ring until something is done, and days still to come are empty. The chart under "This week" shows the
 * minutes studied each day.
 */

export type FlameState = 'done' | 'frozen' | 'missed' | 'today' | 'future';

export interface FlameDay {
  day: string;
  state: FlameState;
}

/** What a day of the progress log holds: anything done counts as a lit flame. */
export interface DayActivity {
  xp?: number;
  questions?: number;
  lessons?: number;
}

const active = (d: DayActivity | undefined) => !!d && ((d.xp ?? 0) > 0 || (d.questions ?? 0) > 0 || (d.lessons ?? 0) > 0);

/** The seven days of the week `today` is in, Monday first, each with how it should be drawn. */
export function weekFlames(today: string, daily: Readonly<Record<string, DayActivity>>, frozenDays: readonly string[] = []): FlameDay[] {
  const monday = weekStart(today);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    if (active(daily[day])) return { day, state: 'done' as const };
    if (day === today) return { day, state: 'today' as const };
    if (day > today) return { day, state: 'future' as const };
    return { day, state: frozenDays.includes(day) ? ('frozen' as const) : ('missed' as const) };
  });
}

/** How many flames the week has so far. */
export const flameCount = (week: readonly FlameDay[]): number => week.filter((d) => d.state === 'done').length;

export interface WeekBar {
  day: string;
  minutes: number;
  isToday: boolean;
  future: boolean;
}

/** Minutes studied on each day of this week, Monday first (days still to come are 0 and marked as future). */
export function weekBars(today: string, minutesByDay: MinutesByDay): WeekBar[] {
  const monday = weekStart(today);
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    return { day, minutes: day > today ? 0 : (minutesByDay[day] ?? 0), isToday: day === today, future: day > today };
  });
}

/**
 * Bar heights for the chart in pixels: the day with the most study is `max` tall, the rest in proportion, and an empty or tiny
 * day keeps a small stub so the row still reads as seven days.
 */
export function barHeights(bars: readonly WeekBar[], max = 48, stub = 8): number[] {
  const most = Math.max(30, ...bars.map((b) => b.minutes));
  return bars.map((b) => (b.minutes <= 0 ? stub : Math.max(stub, Math.round((b.minutes / most) * max))));
}
