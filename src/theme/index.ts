import tokens from './tokens';

export const colors = tokens.colors as Record<keyof typeof tokens.colors, string>;
export const game = tokens.game;
export const brand = tokens.brand;
export const subjects = tokens.subjects;
export const spacing = tokens.spacing;
export const radius = tokens.borderRadius;
export const typography = tokens.typography;

export type ColorName = keyof typeof tokens.colors;
export type TypographyVariant = keyof typeof tokens.typography;
export type SubjectKey = keyof typeof tokens.subjects;

export { fontFamilyForWeight, FONT_ASSETS } from './fonts';
export type { FontWeight } from './fonts';

/** Tailwind `shadow-sm`, used on Stitch's flat content cards. */
export const shadowSm = '0 1px 2px rgba(0,0,0,0.05)';
/** Tailwind `shadow-md`, used on Stitch's analytics cards. */
export const shadowMd = '0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)';
