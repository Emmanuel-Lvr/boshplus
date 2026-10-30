import type { CSSProperties } from 'react';

import type { Tone } from '@/content';

type ToneVars = { c: string; edge: string; ink: string; on: string };

/**
 * Colour roles for each tone. `c` is the bright fill, `edge` the tactile edge under it, `ink` a text-safe
 * shade for labels on light tints, and `on` the icon/text colour that sits ON the bright fill (dark ink on
 * the light fills so it keeps 3:1 or better).
 */
const TONES: Record<Tone, ToneVars> = {
  primary: { c: 'var(--bp-primary-fill)', edge: 'var(--bp-primary-edge)', ink: 'var(--bp-primary)', on: '#FFFFFF' },
  ai: { c: 'var(--bp-ai)', edge: 'var(--bp-ai-edge)', ink: 'var(--bp-ai-ink)', on: '#FFFFFF' },
  hero: { c: 'var(--bp-hero)', edge: 'var(--bp-hero-edge)', ink: 'var(--bp-primary)', on: '#FFFFFF' },
  mint: { c: 'var(--bp-mint)', edge: 'var(--bp-mint-edge)', ink: 'var(--bp-mint-ink)', on: '#14142B' },
  streak: { c: 'var(--bp-streak)', edge: 'var(--bp-streak-edge)', ink: 'var(--bp-streak-ink)', on: '#14142B' },
  xp: { c: 'var(--bp-xp)', edge: 'var(--bp-xp-edge)', ink: 'var(--bp-xp-ink)', on: '#14142B' },
  rose: { c: 'var(--bp-rose)', edge: 'var(--bp-rose-edge)', ink: 'var(--bp-rose-ink)', on: '#14142B' },
  teal: {
    c: 'var(--bp-subject-economics)',
    edge: 'color-mix(in srgb, var(--bp-subject-economics) 75%, #14142B)',
    ink: 'color-mix(in srgb, var(--bp-subject-economics) 55%, var(--bp-ink))',
    on: '#14142B',
  },
};

/** CSS variables for a tone: --c, --ce (edge), --ci (ink), --co (on-colour). Pair with the `tone-*` classes. */
export function toneVars(tone: Tone): CSSProperties {
  const t = TONES[tone];
  return { '--c': t.c, '--ce': t.edge, '--ci': t.ink, '--co': t.on } as CSSProperties;
}
