import type { StringKey } from '@/i18n';

/**
 * What Professor Ollie may say unprompted, and when. Pure rules (no screens, no stores) so they are easy to test:
 * `chooseNudge` is given what is true about the student and what has already been shown, and returns at most one tip.
 */
export type NudgeId = 'welcome' | 'streak' | 'mistakes' | 'lesson';

/** What tapping the bubble does: open the tutor (on a topic when there is a prompt) or go to a screen. */
export type NudgeAction = { type: 'tutor'; prompt?: string } | { type: 'route'; href: string };

export interface Nudge {
  id: NudgeId;
  textKey: StringKey;
  vars?: Record<string, string | number>;
  action: NudgeAction;
}

/** What is true about the student right now. The prompts are written in the student's language. */
export interface NudgeContext {
  /** Live streak: zero once a day has been missed. */
  streak: number;
  /** The student has already studied today. */
  activeToday: boolean;
  mistakeCount: number;
  /** A tutor prompt about the student's most repeated mistakes. */
  mistakesPrompt?: string;
  /** The lesson the student is up to, with a tutor prompt asking for a preview of it. */
  lesson?: { title: string; prompt: string };
}

export interface NudgeHistory {
  lastShown: Partial<Record<NudgeId, number>>;
  /** Tips the student closed: not shown again until this time. */
  snoozedUntil: Partial<Record<NudgeId, number>>;
  /** How many tips were shown today. */
  shownToday: number;
  /** When the last tip of any kind was shown. */
  lastAnyAt: number;
}

const HOUR = 3_600_000;

/** At most this many tips a day, and never two close together: Ollie helps, it does not nag. */
export const DAILY_CAP = 4;
export const MIN_GAP_MS = 90_000;
/** How long before the same tip may come back. The welcome is shown once, ever. */
export const COOLDOWN_MS: Record<NudgeId, number> = { welcome: Number.MAX_SAFE_INTEGER, streak: 4 * HOUR, mistakes: 12 * HOUR, lesson: 12 * HOUR };

/** The tip to show now, or null when there is nothing useful to say (or it is too soon to say it). */
export function chooseNudge(ctx: NudgeContext, history: NudgeHistory, now: number): Nudge | null {
  if (history.shownToday >= DAILY_CAP || now - history.lastAnyAt < MIN_GAP_MS) return null;

  const candidates: Nudge[] = [{ id: 'welcome', textKey: 'ollie.welcome', action: { type: 'tutor' } }];
  // A streak is only at risk while it is alive and nothing has been done today. Quick questions are what keeps it, so the tip goes there.
  if (ctx.streak > 0 && !ctx.activeToday) candidates.push({ id: 'streak', textKey: 'ollie.streak', vars: { days: ctx.streak }, action: { type: 'route', href: '/quiz' } });
  if (ctx.mistakeCount > 0) {
    candidates.push({
      id: 'mistakes',
      textKey: ctx.mistakeCount === 1 ? 'ollie.mistake' : 'ollie.mistakes',
      vars: { count: ctx.mistakeCount },
      action: { type: 'tutor', prompt: ctx.mistakesPrompt },
    });
  }
  if (ctx.lesson) candidates.push({ id: 'lesson', textKey: 'ollie.lesson', vars: { title: ctx.lesson.title }, action: { type: 'tutor', prompt: ctx.lesson.prompt } });

  return (
    candidates.find((c) => {
      if ((history.snoozedUntil[c.id] ?? 0) > now) return false;
      const last = history.lastShown[c.id];
      return last === undefined || now - last >= COOLDOWN_MS[c.id];
    }) ?? null
  );
}

/** Midnight at the end of the local day that `now` falls in: a closed tip stays closed until then. */
export function endOfDay(now: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}
