import { isDark } from '@/theme';

/**
 * The colours of the Home and "Rate the app" designs (canvas "BoshPlus Home redesign"), light and dark. Read at render time
 * (`hp().card`), never stored at module level, so a theme change is picked up.
 */
const LIGHT = {
  bg: '#fcf8ff',
  card: '#ffffff',
  line: '#e2dfff',
  track: '#e8e5ff',
  text: '#191930',
  sub: '#444656',
  primary: '#183ce6',
  blueTint: '#dee0ff',
  onBlueTint: '#002ccd',
  hero: '#2f3a85',
  heroEdge: '#1f2660',
  tertiary: '#5e25e1',
  tertBg: '#e8deff',
  tertLine: '#cdbdff',
  onTert: '#20005f',
  mintBg: 'rgba(16,185,129,.16)',
  mintInk: '#047857',
  roseBg: 'rgba(255,77,109,.14)',
  roseInk: '#b3123a',
  flameBg: 'rgba(255,143,31,.18)',
  flameLine: 'rgba(255,143,31,.45)',
  goldBg: 'rgba(255,201,60,.28)',
  goldInk: '#8a6100',
  tile: '#f5f2ff',
  starOff: '#757688',
  starEdge: '#b8860b',
  halo: '#efecff',
  grab: '#c5c5d9',
  field: '#c5c5d9',
  offBg: '#e8e5ff',
  offText: '#5c5e70',
  chipOnBg: '#dee0ff',
  chipOnFg: '#002ccd',
  chipOnLine: '#3d5afe',
  scrim: 'rgba(20,20,43,.5)',
};

const DARK: typeof LIGHT = {
  bg: '#12121f',
  card: '#1a1a2b',
  line: '#2d2d45',
  track: '#2d2d45',
  text: '#e8e6ff',
  sub: '#b9bbd1',
  primary: '#8fa0ff',
  blueTint: '#262d73',
  onBlueTint: '#b4bcff',
  hero: '#2a3170',
  heroEdge: '#1a1f4d',
  tertiary: '#c3b0ff',
  tertBg: '#35275f',
  tertLine: '#5b44a8',
  onTert: '#e9ddff',
  mintBg: 'rgba(16,185,129,.18)',
  mintInk: '#6ee7b7',
  roseBg: 'rgba(255,77,109,.18)',
  roseInk: '#ff9db0',
  flameBg: 'rgba(255,143,31,.2)',
  flameLine: 'rgba(255,143,31,.5)',
  goldBg: 'rgba(255,201,60,.22)',
  goldInk: '#ffd76a',
  tile: '#1e1e31',
  starOff: '#8b8ca3',
  starEdge: '#DDA312',
  halo: '#1e1e31',
  grab: '#3a3b55',
  field: '#3a3b55',
  offBg: '#2d2d45',
  offText: '#b9bbd1',
  chipOnBg: '#262d73',
  chipOnFg: '#b4bcff',
  chipOnLine: '#6b82ff',
  scrim: 'rgba(5,5,15,.6)',
};

export const hp = () => (isDark() ? DARK : LIGHT);

/** Colours that are the same in both themes. */
export const HOME = {
  blue: '#3d5afe',
  blueEdge: '#2741d9',
  yellow: '#FFC93C',
  yellowEdge: '#DDA312',
  orange: '#FF8F1F',
  purple: '#7C4DFF',
  mint: '#22C55E',
  mintEdge: '#16A34A',
  rose: '#FF4D6D',
  ink: '#14142B',
  badge: '#D92546',
  gold: '#fdc73a',
  onGold: '#6f5400',
  heroTag: '#bbc3ff',
  heroMeta: '#dee0ff',
};

/** A hex colour mixed toward black: the lip under a coloured tile. */
export function shade(hex: string, amount = 0.22): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c * (1 - amount));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
