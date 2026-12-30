import { isDark } from '@/theme';

import { kp } from './palette';

/**
 * The softer card look of the Practice and Profile redesign (canvas "BoshPlus Practice + Profile redesign"): white cards with
 * no outline on a lilac page, each with a lilac lip, and violet as the working colour. Read while rendering, like `kp()`.
 */
export function soft() {
  const p = kp();
  const dark = isDark();
  return {
    page: dark ? p.bg : '#f3efff',
    /** The lip under a card, and under the big card at the top. */
    lip: p.line,
    bigLip: dark ? p.line : '#d9d2ff',
    /** A selected or "next" row inside a card. */
    wash: dark ? 'rgba(124,77,255,0.2)' : '#f1ecff',
    /** The empty part of a bar or ring, and a quiet round number. */
    track: dark ? p.track : '#ece8ff',
    /** A locked or future thing. */
    idle: dark ? '#26263a' : '#f0eef8',
    line: dark ? p.line : '#f0edff',
    ink: dark ? p.violetInk : '#4a2bd1',
    /** The green card once today's goal is done: dark enough for white text. */
    done: '#11803c',
    doneInk: dark ? '#6ee7b7' : '#11803c',
    /** Quiet text on a violet header. */
    onViolet: '#f1ecff',
  };
}
