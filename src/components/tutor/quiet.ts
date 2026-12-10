import { kp, tint, type Tone } from '@/components/kit';
import { isDark } from '@/theme';

/**
 * Professor Ollie's chat colours (canvas "Professor Ollie — full redesign"): a plain white page, soft grey fills and
 * hairlines, and Ollie's violet for the few things that matter (send, the main button, progress, what is selected).
 * The fun comes from the illustrated icons and Ollie's poses, not from colour. Read at render time so a theme change is
 * picked up.
 */
export function quiet() {
  const p = kp();
  const dark = isDark();
  return {
    page: dark ? '#15151f' : '#ffffff',
    /** The student's own messages: a soft tint of Ollie's colour. */
    bubble: dark ? '#2a2550' : '#f1ecff',
    /** The message box, tiles and other soft fills. */
    field: dark ? '#20202c' : '#f7f6fc',
    line: dark ? '#2c2c3c' : '#ebe9f5',
    text: p.text,
    sub: dark ? p.sub : '#55586e',
    mute: p.mute,
    /** Neutral strong buttons (Stop, a selected filter). */
    ink: dark ? '#ececf1' : '#191930',
    onInk: dark ? '#15151f' : '#ffffff',
    /** Ollie's colour, in small doses. Its `accentEdge` is the tactile lip under a main button. */
    accent: dark ? '#a593ff' : '#7c4dff',
    accentEdge: dark ? '#7c4dff' : '#5a2ee6',
    onAccent: dark ? '#15151f' : '#ffffff',
    /** A selected card or chip: soft fill, with a 2 px `accent` border. */
    accentSoft: dark ? 'rgba(124,77,255,.20)' : '#f6f2ff',
    accentInk: dark ? p.violetInk : '#4f00d0',
    /** Done / right. */
    good: p.mintInk,
    goodFill: '#22c55e',
  };
}

/** A small coloured icon tile (soft background, coloured icon). */
export const TONES: Tone[] = ['blue', 'violet', 'gold', 'mint', 'orange', 'pink', 'cyan'];
export const toneAt = (i: number) => tint(TONES[i % TONES.length]);
