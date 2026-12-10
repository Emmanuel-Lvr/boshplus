import { isDark } from '@/theme';

/**
 * The colours of the whole-app redesign (canvas "BoshPlus app redesign", `app.css`), light and dark. Read at render time
 * (`kp().card`), never stored at module level, so a theme change is picked up.
 */
const LIGHT = {
  bg: '#fcf8ff',
  card: '#ffffff',
  line: '#e2dfff',
  track: '#e8e5ff',
  text: '#191930',
  sub: '#444656',
  mute: '#6b6c80',
  primary: '#183ce6',
  tint: '#dee0ff',
  onTint: '#002ccd',
  tintEdge: '#c3c7ff',
  hero: '#2f3a85',
  heroEdge: '#1f2660',
  heroSub: '#c9ceff',
  halo: '#efecff',
  field: '#c5c5d9',
  glass: 'rgba(255,255,255,.86)',
  glassLine: 'rgba(25,25,48,.08)',
  scrim: 'rgba(20,20,43,.5)',
  goldBg: '#fff1c9',
  goldInk: '#6f5400',
  mintBg: '#d7f5e6',
  mintInk: '#04694b',
  roseBg: '#ffe3e8',
  roseInk: '#b3123a',
  violetBg: '#ede5ff',
  violetInk: '#5b2ee0',
  /** A soft violet outline for Ollie's cards: his colour without shouting. */
  violetLine: '#d9ceff',
  orangeBg: '#ffe8d1',
  orangeInk: '#8f4400',
  pinkBg: '#ffe0ef',
  pinkInk: '#a8125c',
  cyanBg: '#d3f4fa',
  cyanInk: '#046577',
  limeBg: '#e6f5c8',
  limeInk: '#3d6b00',
  tealBg: '#d0f5ee',
  tealInk: '#0a6b5e',
};

const DARK: typeof LIGHT = {
  bg: '#12121f',
  card: '#1a1a2b',
  line: '#2d2d45',
  track: '#2d2d45',
  text: '#e8e6ff',
  sub: '#b9bbd1',
  mute: '#9a9cb5',
  primary: '#8fa0ff',
  tint: '#262d73',
  onTint: '#b4bcff',
  tintEdge: '#1b2157',
  hero: '#2a3170',
  heroEdge: '#1a1f4d',
  heroSub: '#c9ceff',
  halo: '#1e1e31',
  field: '#3a3b55',
  glass: 'rgba(26,26,43,.86)',
  glassLine: 'rgba(255,255,255,.1)',
  scrim: 'rgba(5,5,15,.6)',
  goldBg: 'rgba(255,201,60,.16)',
  goldInk: '#ffd86b',
  mintBg: 'rgba(16,185,129,.18)',
  mintInk: '#6ee7b7',
  roseBg: 'rgba(255,77,109,.18)',
  roseInk: '#ff9db0',
  violetBg: 'rgba(124,77,255,.24)',
  violetInk: '#c9b6ff',
  violetLine: '#3d3470',
  orangeBg: 'rgba(255,143,31,.18)',
  orangeInk: '#ffb870',
  pinkBg: 'rgba(236,72,153,.2)',
  pinkInk: '#ff9ecb',
  cyanBg: 'rgba(6,182,212,.2)',
  cyanInk: '#7fe3f5',
  limeBg: 'rgba(132,204,22,.2)',
  limeInk: '#c3ec7a',
  tealBg: 'rgba(20,184,166,.2)',
  tealInk: '#7ee8da',
};

export type KitPalette = typeof LIGHT;
/** The palette for the theme the phone is in right now. */
export const kp = (): KitPalette => (isDark() ? DARK : LIGHT);

/** The fixed game colours: the same in light and dark. */
export const K = {
  blue: '#3d5afe',
  blueEdge: '#2741d9',
  gold: '#FFC93C',
  goldEdge: '#DDA312',
  mint: '#22C55E',
  mintEdge: '#16A34A',
  violet: '#7C4DFF',
  violetEdge: '#5a2fd6',
  orange: '#FF8F1F',
  rose: '#FF4D6D',
  roseEdge: '#d92546',
  ink: '#14142B',
  xp: '#fdc73a',
  onXp: '#5c4500',
  badge: '#D92546',
  starEdge: '#b8860b',
} as const;

/** A soft tint pair (the design's `t-*` classes): a pale background and the ink that sits on it. */
export type Tone = 'blue' | 'gold' | 'mint' | 'rose' | 'violet' | 'orange' | 'pink' | 'cyan' | 'lime' | 'teal' | 'grey';
export function tint(tone: Tone): { bg: string; fg: string } {
  const p = kp();
  switch (tone) {
    case 'blue':
      return { bg: p.tint, fg: p.onTint };
    case 'gold':
      return { bg: p.goldBg, fg: p.goldInk };
    case 'mint':
      return { bg: p.mintBg, fg: p.mintInk };
    case 'rose':
      return { bg: p.roseBg, fg: p.roseInk };
    case 'violet':
      return { bg: p.violetBg, fg: p.violetInk };
    case 'orange':
      return { bg: p.orangeBg, fg: p.orangeInk };
    case 'pink':
      return { bg: p.pinkBg, fg: p.pinkInk };
    case 'cyan':
      return { bg: p.cyanBg, fg: p.cyanInk };
    case 'lime':
      return { bg: p.limeBg, fg: p.limeInk };
    case 'teal':
      return { bg: p.tealBg, fg: p.tealInk };
    case 'grey':
      return { bg: p.track, fg: p.sub };
  }
}

/** A solid fill pair (the design's `f-*` classes). */
export type Fill = 'blue' | 'gold' | 'mint' | 'violet' | 'orange' | 'rose' | 'navy' | 'ink';
export function fill(tone: Fill): { bg: string; fg: string } {
  switch (tone) {
    case 'blue':
      return { bg: K.blue, fg: '#ffffff' };
    case 'gold':
      return { bg: K.gold, fg: K.ink };
    case 'mint':
      return { bg: K.mint, fg: '#052e16' };
    case 'violet':
      return { bg: K.violet, fg: '#ffffff' };
    case 'orange':
      return { bg: K.orange, fg: '#2b1400' };
    case 'rose':
      return { bg: K.rose, fg: '#3b0010' };
    case 'navy':
      return { bg: kp().hero, fg: '#ffffff' };
    case 'ink':
      return { bg: K.ink, fg: '#e8e6ff' };
  }
}
