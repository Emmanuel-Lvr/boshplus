/**
 * When the moments of the canvas "BoshPlus new animation moments" play, as pure rules (no React, no storage): the streak freeze
 * that saved a day, coming back after a break, a perfect quiz, the exam countdown milestones and the Sunday recap. Each returns
 * the key the moment is remembered by (so it plays once) or null when there is nothing to show.
 */
import { addDays } from './progress';
import { weekStart } from './study-time';

/** Calendar days from `from` to `to` (both `YYYY-MM-DD`); negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const at = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

/* ------------------------------------------------------------------ 1 · streak freeze used */

/**
 * The day a streak freeze covered that has not been shown yet: the newest frozen day, and only while it is recent (yesterday or
 * the day before), so an old freeze synced from another phone does not play weeks later.
 */
export function freezeToShow(frozenDays: readonly string[], seen: readonly string[], today: string): string | null {
  const newest = [...frozenDays].sort().pop();
  if (!newest) return null;
  const ago = daysBetween(newest, today);
  if (ago < 1 || ago > 2) return null;
  return seen.includes(freezeKey(newest)) ? null : newest;
}
export const freezeKey = (day: string) => `freeze:${day}`;

/* ------------------------------------------------------------------ 2 · welcome back */

/** Days away before coming back is welcomed. */
export const AWAY_DAYS = 3;

/**
 * Coming back after `AWAY_DAYS` or more days with no streak, having had one before: the key for this return (one per last active
 * day, so it plays once per break).
 */
export function welcomeBackKey(input: { streak: number; longestStreak: number; lastActive: string | null; today: string }): string | null {
  const { streak, longestStreak, lastActive, today } = input;
  if (streak > 0 || longestStreak < 1 || !lastActive) return null;
  return daysBetween(lastActive, today) >= AWAY_DAYS ? `back:${lastActive}` : null;
}

/* ------------------------------------------------------------------ 3 · perfect quiz */

/** Fewer questions than this is too small a quiz to call flawless. */
export const PERFECT_MIN = 5;

/** Every answer right, on a quiz of at least `PERFECT_MIN` questions. */
export const isPerfect = (correct: number, answered: number): boolean => answered >= PERFECT_MIN && correct === answered;

/* ------------------------------------------------------------------ 4 · exam countdown milestones */

/** The days-left counts that get the big countdown moment on Home. */
export const COUNTDOWN_DAYS = [100, 60, 30, 7, 1] as const;

/** The countdown milestone for today, if `daysLeft` is one: remembered per exam date so a new date can have its own. */
export function countdownKey(daysLeft: number | null, examDate: string | null): string | null {
  if (daysLeft === null || !examDate || !(COUNTDOWN_DAYS as readonly number[]).includes(daysLeft)) return null;
  return `count:${examDate}:${daysLeft}`;
}

/* ------------------------------------------------------------------ 5 · Sunday recap */

/** The recap opens from this hour on Sunday (the phone's clock). */
export const RECAP_HOUR = 17;

/** Sunday evening: the key of this week's recap (by its Monday). Any other time: null. */
export function recapKey(now: Date, today: string): string | null {
  return now.getDay() === 0 && now.getHours() >= RECAP_HOUR ? `recap:${weekStart(today)}` : null;
}

export interface RecapDay {
  day: string;
  minutes: number;
}

export interface WeekRecap {
  /** The Monday of the week. */
  from: string;
  days: RecapDay[];
  minutes: number;
  /** Index (0 = Monday) of the day with the most minutes; null when no minutes were logged. */
  best: number | null;
  lessons: number;
  questions: number;
}

/** The week that holds `today`, Monday to Sunday: minutes from the study log, lessons and questions from the daily log. */
export function weekRecap(today: string, minutesByDay: Readonly<Record<string, number>>, daily: Readonly<Record<string, { lessons?: number; questions?: number }>>): WeekRecap {
  const from = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i);
    return { day, minutes: Math.max(0, Math.floor(minutesByDay[day] ?? 0)) };
  });
  const minutes = days.reduce((sum, d) => sum + d.minutes, 0);
  let best: number | null = null;
  days.forEach((d, i) => {
    if (d.minutes > 0 && (best === null || d.minutes > days[best].minutes)) best = i;
  });
  const count = (key: 'lessons' | 'questions') => days.reduce((sum, d) => sum + Math.max(0, Math.floor(daily[d.day]?.[key] ?? 0)), 0);
  return { from, days, minutes, best, lessons: count('lessons'), questions: count('questions') };
}

/** A week worth a recap: some study logged, or a lesson or question done. */
export const recapWorthIt = (r: WeekRecap): boolean => r.minutes > 0 || r.lessons > 0 || r.questions > 0;

/* ------------------------------------------------------------------ which Home moment */

export type HomeExtra = { kind: 'freeze'; key: string; day: string } | { kind: 'back'; key: string } | { kind: 'countdown'; key: string; daysLeft: number } | { kind: 'recap'; key: string };

/**
 * At most one of these plays each time Home comes into view, most important first: a freeze that just saved the streak, then
 * coming back, then a countdown milestone, then the Sunday recap. The others wait for a later visit.
 */
export function homeExtraFor(input: {
  seen: readonly string[];
  today: string;
  now: Date;
  frozenDays: readonly string[];
  streak: number;
  longestStreak: number;
  lastActive: string | null;
  daysLeft: number | null;
  examDate: string | null;
  recapWorth: boolean;
}): HomeExtra | null {
  const { seen } = input;
  const freeze = freezeToShow(input.frozenDays, seen, input.today);
  if (freeze) return { kind: 'freeze', key: freezeKey(freeze), day: freeze };
  const back = welcomeBackKey(input);
  if (back && !seen.includes(back)) return { kind: 'back', key: back };
  const count = countdownKey(input.daysLeft, input.examDate);
  if (count && !seen.includes(count) && input.daysLeft !== null) return { kind: 'countdown', key: count, daysLeft: input.daysLeft };
  const recap = recapKey(input.now, input.today);
  if (recap && input.recapWorth && !seen.includes(recap)) return { kind: 'recap', key: recap };
  return null;
}

/* ------------------------------------------------------------------ 6 · League result */

/** The League result for a week plays once, keyed by that week's first day and the course. */
export const leagueResultKey = (path: string, weekFrom: string) => `league:${path}:${weekFrom}`;

