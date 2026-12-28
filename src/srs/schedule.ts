import { english, type Translate } from '@/i18n';
import { addDays } from '@/lib/progress';

import type { Card } from './cards';

/**
 * Spaced repetition: a card the student remembers comes back after a longer and longer gap; one they forget comes back soon. This
 * is the SM-2 idea in its plain form (an "ease" per card that grows when it is easy and shrinks when it is not).
 */

export type Grade = 'again' | 'hard' | 'good' | 'easy';
export const GRADES: Grade[] = ['again', 'hard', 'good', 'easy'];

export interface CardState {
  /** Local day (`YYYY-MM-DD`) the card is next due. */
  due: string;
  /** Days between this review and the next one. Zero means it comes back today. */
  interval: number;
  /** How fast the gap grows. */
  ease: number;
  /** Answers in a row that were remembered. */
  reps: number;
  /** How many times a card the student had learned was forgotten. */
  lapses: number;
  /** The day the card was first reviewed (when it stopped being "new"). */
  born: string;
  /** The day it was last reviewed. */
  last: string;
}

export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL = 180;

/** How many new cards a day, and how many reviews, before the rest wait for tomorrow. */
export const DEFAULT_LIMITS = { newPerDay: 6, reviewsPerDay: 30 };

const clampEase = (e: number) => Math.max(MIN_EASE, Math.round(e * 100) / 100);

/** The state after answering a card on `today`. A card with no state is a new one. */
export function nextState(prev: CardState | undefined, grade: Grade, today: string): CardState {
  const reps = prev?.reps ?? 0;
  const interval = prev?.interval ?? 0;
  const ease = prev?.ease ?? START_EASE;
  const base = { born: prev?.born ?? today, last: today };

  if (grade === 'again') {
    // It comes back today, and the next good answer starts the gaps again from a day.
    return { ...base, due: today, interval: 0, ease: clampEase(ease - 0.2), reps: 0, lapses: (prev?.lapses ?? 0) + (reps > 0 ? 1 : 0) };
  }
  let days: number;
  let nextEase = ease;
  if (grade === 'hard') {
    days = reps === 0 ? 1 : Math.max(interval + 1, Math.round(interval * 1.2));
    nextEase = ease - 0.15;
  } else if (grade === 'good') {
    // The second good answer is at least 3 days, but never a gap that has not grown (an "Easy" first answer already earned 3).
    days = reps === 0 ? 1 : reps === 1 ? Math.max(3, interval + 1, Math.round(interval * ease)) : Math.max(interval + 1, Math.round(interval * ease));
  } else {
    days = reps === 0 ? 3 : Math.max(interval + 2, Math.round(interval * ease * 1.3));
    nextEase = ease + 0.15;
  }
  days = Math.min(MAX_INTERVAL, days);
  return { ...base, due: addDays(today, days), interval: days, ease: clampEase(nextEase), reps: reps + 1, lapses: prev?.lapses ?? 0 };
}

/** What each answer would do to the gap, for the labels under the answer buttons. */
export function previewIntervals(prev: CardState | undefined, today: string): Record<Grade, number> {
  return { again: 0, hard: nextState(prev, 'hard', today).interval, good: nextState(prev, 'good', today).interval, easy: nextState(prev, 'easy', today).interval };
}

/** A gap in days as a short label: "Soon", "1 day", "5 days", "2 mo". */
export function intervalLabel(days: number, t: Translate = english): string {
  if (days <= 0) return t('rv.gapSoon');
  if (days === 1) return t('rv.gapDay');
  if (days < 30) return t('rv.gapDays', { n: days });
  return t('rv.gapMonths', { n: Math.round(days / 30) });
}

/** One line of "When they come back": this many cards, this many days from today. `later` gathers everything after that day. */
export interface ComingBack {
  days: number;
  n: number;
  later: boolean;
}

/** When the cards just revised are next due, soonest first, in at most `rows` lines (the last one gathers the rest). */
export function comingBack(ids: Iterable<string>, states: Record<string, CardState>, today: string, rows = 4): ComingBack[] {
  const at = new Map<number, number>();
  for (const id of new Set(ids)) {
    if (!states[id]) continue;
    const days = Math.max(0, Math.round((Date.parse(states[id].due) - Date.parse(today)) / 86_400_000));
    at.set(days, (at.get(days) ?? 0) + 1);
  }
  const all = [...at].sort((a, b) => a[0] - b[0]).map(([days, n]) => ({ days, n, later: false }));
  if (all.length <= rows) return all;
  const rest = all.slice(rows - 1);
  return [...all.slice(0, rows - 1), { days: rest[0].days, n: rest.reduce((sum, r) => sum + r.n, 0), later: true }];
}

export interface Queue {
  /** Cards due today or overdue, most overdue (then hardest) first, up to the daily limit. */
  due: Card[];
  /** New cards for today: the next ones in course order, up to what is left of the daily allowance. */
  fresh: Card[];
  /** All the cards due, before the daily limit. */
  dueTotal: number;
  /** All the cards never seen, before the daily limit. */
  freshTotal: number;
  /** The next day a card falls due after today, when nothing is due now. */
  nextDue: string | null;
  /** How many cards fall due on that day. */
  nextCount: number;
}

export function buildQueue(cards: readonly Card[], states: Record<string, CardState>, today: string, limits = DEFAULT_LIMITS): Queue {
  const learned = cards.filter((c) => states[c.id]);
  const dueAll = learned
    .filter((c) => states[c.id].due <= today)
    .sort((a, b) => states[a.id].due.localeCompare(states[b.id].due) || states[a.id].ease - states[b.id].ease);
  const introducedToday = learned.filter((c) => states[c.id].born === today).length;
  const freshAll = cards.filter((c) => !states[c.id]);
  const newLeft = Math.max(0, limits.newPerDay - introducedToday);
  const upcoming = learned.map((c) => states[c.id].due).filter((d) => d > today).sort();
  return {
    due: dueAll.slice(0, limits.reviewsPerDay),
    fresh: freshAll.slice(0, newLeft),
    dueTotal: dueAll.length,
    freshTotal: freshAll.length,
    nextDue: upcoming[0] ?? null,
    nextCount: upcoming.filter((d) => d === upcoming[0]).length,
  };
}

/** XP for a session: a little for every card remembered, capped so a long session cannot flood the level bar. */
export const XP_PER_CARD = 3;
export const MAX_SESSION_XP = 60;
export const sessionXp = (remembered: number) => Math.min(MAX_SESSION_XP, Math.max(0, remembered) * XP_PER_CARD);
