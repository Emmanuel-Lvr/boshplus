import { Appearance } from 'react-native';

import tokens from './tokens';

/** True while the system (or the app's own override) is in dark mode. Read at call time, so it is always current. */
export const isDark = () => Appearance.getColorScheme() === 'dark';

/**
 * A palette that answers with its light or dark value depending on the theme at the moment a value is read.
 * Screens read it while rendering and the app root remounts when the theme changes, so inline styles follow
 * the theme. Do not copy values out of it into module-level constants: those would be frozen to one theme.
 */
function themed<T extends object>(light: T, dark: T): T {
  return new Proxy(light, { get: (target, key) => (isDark() ? dark : target)[key as keyof T] });
}

export const colors = themed(tokens.colors, tokens.darkColors) as Record<keyof typeof tokens.colors, string>;
export const game = themed(tokens.game, tokens.darkGame);
export const brand = themed(tokens.brand, tokens.darkBrand);
export const subjects = tokens.subjects;
export const spacing = tokens.spacing;
export const radius = tokens.borderRadius;
export const typography = tokens.typography;

export type ColorName = keyof typeof tokens.colors;
export type TypographyVariant = keyof typeof tokens.typography;

/**
 * How far the phone's font-size setting may enlarge each style (Android's "Font size", iOS Dynamic Type). Reading text keeps
 * most of the growth, so people who need large text still get it; headings and big numbers grow less, because a 40 px number
 * at 1.5x no longer fits a phone (on a 360 dp Android at 1.3x, titles broke words in half and pushed buttons off screen).
 * Text inputs get the `input` limit. Nothing turns scaling off.
 */
export const FONT_SCALE_CAP: Record<TypographyVariant | 'input', number> = {
  'display-hero': 1.1,
  'headline-lg': 1.15,
  'headline-lg-mobile': 1.15,
  'headline-md': 1.2,
  'headline-sm': 1.25,
  'body-lg': 1.4,
  'body-md': 1.4,
  'body-sm': 1.4,
  'label-lg': 1.25,
  'label-md': 1.3,
  'label-sm': 1.3,
  'stats-counter': 1.15,
  input: 1.3,
};
export type SubjectKey = keyof typeof tokens.subjects;

export { fontFamilyForWeight, FONT_ASSETS, FUN_FONT } from './fonts';
export type { FontWeight } from './fonts';

/** Tailwind `shadow-sm`, used on Stitch's flat content cards. */
export const shadowSm = '0 1px 2px rgba(0,0,0,0.05)';
/** Tailwind `shadow-md`, used on Stitch's analytics cards. */
export const shadowMd = '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)';

/** The canvas colour at a given opacity, for translucent bars that sit over scrolling content. */
export const glass = (alpha: number) => (isDark() ? `rgba(18,18,31,${alpha})` : `rgba(252,248,255,${alpha})`);

/** Tint for `BlurView`s that sit on the canvas. */
export const blurTint = () => (isDark() ? ('dark' as const) : ('light' as const));

/** A course's dark "ink" colour, lifted in dark mode so text and icons in it stay readable on dark surfaces. */
export const inkOnSurface = (ink: string) => (isDark() ? '#aab6ff' : ink);

/** In dark mode, mixes a dark accent colour with white so icons and text in it stay readable; unchanged in light mode. */
export function liftOnDark(hex: string, amount = 0.5): string {
  if (!isDark() || !/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
