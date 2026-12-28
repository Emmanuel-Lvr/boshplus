/**
 * The small pure helpers behind the quiz screen's live feedback: which segment of the progress strip is what, how many answers in a
 * row are right, and what Ollie says about it. Kept out of the screen so they can be tested.
 */

import { english, type Translate } from '@/i18n';
import type { SoundName } from '@/lib/sounds';

export type SegmentState = 'correct' | 'wrong' | 'current' | 'todo';

/** A strip with one segment per question is easy to read up to this many; longer papers keep a plain bar. */
export const MAX_SEGMENTS = 24;

/**
 * One state per question: what the student got right, what they got wrong, the one they are on, and the ones still to come.
 * `results` holds the finished questions in order (true = right); the question at `results.length` is the current one, unless
 * `showCurrent` is false (the student has just answered it and the next one is not on screen yet).
 */
export function segmentStates(results: readonly boolean[], total: number, showCurrent = true): SegmentState[] {
  return Array.from({ length: Math.max(0, total) }, (_, i) => (i < results.length ? (results[i] ? 'correct' : 'wrong') : i === results.length && showCurrent ? 'current' : 'todo'));
}

/** How many of the latest answers in a row are right. */
/** A run of right answers worth its own sound: 3 and 5 in a row, then every 5 more. */
export const isComboRun = (run: number) => run === 3 || (run >= 5 && run % 5 === 0);

/** The sound for a finished quiz or paper: every answer right, a pass (half marks or more), or under half. */
export function resultSound(correct: number, total: number): SoundName {
  if (total <= 0) return 'complete';
  if (correct >= total) return 'perfect';
  return correct * 2 >= total ? 'complete' : 'tryAgain';
}

export function runOfCorrect(results: readonly boolean[]): number {
  let run = 0;
  for (let i = results.length - 1; i >= 0 && results[i]; i -= 1) run += 1;
  return run;
}

/** What the feedback sheet says for a right answer, growing with the run. */
export function comboTitle(run: number, t: Translate = english): string {
  if (run >= 5) return t('qz.run5', { n: run });
  if (run === 4) return t('qz.run4');
  if (run === 3) return t('qz.run3');
  if (run === 2) return t('qz.run2');
  return t('qz.right');
}
