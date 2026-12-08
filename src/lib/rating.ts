/**
 * When Home asks the student to rate BoshPlus. Pure rules, no screens or stores.
 *
 * Only after a good moment (every quest of the day done), never in a lesson or quiz, only once the student has used the app on a
 * few different days, never again after they rated or sent a note, and after "Not now" only once a month has passed (and at
 * most three times in all). Rating pays no XP.
 */

export type RatingStatus = 'new' | 'rated' | 'sent';

export interface RatingState {
  status: RatingStatus;
  /** How many times the student closed the card or the sheet without rating. */
  dismissals: number;
  /** The day (YYYY-MM-DD) they last closed it, or null. */
  dismissedOn: string | null;
}

/** Days the app must have been used on before the card first shows. */
export const MIN_ACTIVE_DAYS = 3;
/** Days the card stays away after "Not now". */
export const SNOOZE_DAYS = 30;
/** After this many "Not now"s the card never shows again. */
export const MAX_DISMISSALS = 3;

const dayNumber = (key: string) => Math.floor(Date.parse(`${key}T00:00:00Z`) / 86_400_000);

export function shouldAskRating(input: { state: RatingState; today: string; activeDays: number; dayComplete: boolean }): boolean {
  const { state, today, activeDays, dayComplete } = input;
  if (state.status !== 'new') return false;
  if (!dayComplete || activeDays < MIN_ACTIVE_DAYS) return false;
  if (state.dismissals >= MAX_DISMISSALS) return false;
  if (state.dismissedOn && dayNumber(today) - dayNumber(state.dismissedOn) < SNOOZE_DAYS) return false;
  return true;
}

/** The word under the stars, by how many are picked (0 is the prompt). */
export const STAR_WORDS = ['rate.word0', 'rate.word1', 'rate.word2', 'rate.word3', 'rate.word4', 'rate.word5'] as const;

/** 4 or 5 stars go to the store; 1 to 3 to the private note. */
export const isHappy = (stars: number) => stars >= 4;
