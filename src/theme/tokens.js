/**
 * BoshPlus design tokens — single source of truth.
 *
 * Plain CommonJS so both tailwind.config.js and TypeScript can import it.
 * Values are taken from the Stitch screens' embedded Tailwind config
 * ("Tactile Gamified Study"), which is what the approved UI actually renders.
 * Stitch shipped `surface-dim` without its '#'; fixed here.
 */

const colors = {
  'on-tertiary-container': '#f5eeff',
  primary: '#183ce6',
  'on-primary-fixed': '#000f5d',
  'outline-variant': '#c5c5d9',
  'on-background': '#191930',
  'surface-bright': '#fcf8ff',
  'on-secondary-container': '#6f5400',
  'on-primary': '#ffffff',
  'surface-variant': '#e2dfff',
  'primary-fixed-dim': '#bbc3ff',
  outline: '#757688',
  tertiary: '#5e25e1',
  'primary-container': '#3d5afe',
  'on-secondary': '#ffffff',
  'on-error-container': '#93000a',
  'surface-container-lowest': '#ffffff',
  'on-error': '#ffffff',
  'secondary-container': '#fdc73a',
  'on-surface-variant': '#444656',
  error: '#ba1a1a',
  'surface-container-high': '#e8e5ff',
  'tertiary-fixed': '#e8deff',
  'secondary-fixed': '#ffdf9a',
  'on-tertiary-fixed-variant': '#4f00d0',
  'on-surface': '#191930',
  'surface-container': '#efecff',
  'secondary-fixed-dim': '#f4bf32',
  'surface-tint': '#2848ee',
  secondary: '#775a00',
  'inverse-primary': '#bbc3ff',
  'inverse-surface': '#2e2e46',
  'primary-fixed': '#dee0ff',
  'tertiary-container': '#7748fa',
  'surface-container-low': '#f5f2ff',
  'surface-dim': '#d9d7f7',
  'on-tertiary-fixed': '#20005f',
  'on-primary-container': '#f1f0ff',
  'on-secondary-fixed-variant': '#5a4300',
  'inverse-on-surface': '#f2efff',
  'error-container': '#ffdad6',
  'surface-container-highest': '#e2dfff',
  'on-primary-fixed-variant': '#002ccd',
  'on-tertiary': '#ffffff',
  background: '#fcf8ff',
  'on-secondary-fixed': '#251a00',
  surface: '#fcf8ff',
  'tertiary-fixed-dim': '#cdbdff',
};

/** Gamification accents + tactile bottom-edge shades (Stitch DESIGN.md). */
const game = {
  blue: '#3D5AFE',
  'blue-edge': '#2741D9',
  yellow: '#FFC93C',
  'yellow-edge': '#DDA312',
  orange: '#FF8F1F',
  'orange-edge': '#D66C00',
  purple: '#7C4DFF',
  'purple-edge': '#5A2EE6',
  mint: '#22C55E',
  'mint-edge': '#16A34A',
  rose: '#FF4D6D',
  'rose-edge': '#D92546',
  line: '#E4E7F2',
  ink: '#14142B',
  'ink-muted': '#55586E',
  'ink-disabled': '#A0A3BD',
};

/**
 * Palette used by the onboarding / sign-up / subject-selection screens, which Stitch
 * generated with their own `brand-*` Tailwind tokens (Nunito, canvas #F5F6FB).
 */
const brand = {
  primary: '#3D5AFE',
  primaryDark: '#2A40C4',
  primaryTint: '#EDF2FE',
  primaryLight: '#EEF2FF',
  ai: '#7C4DFF',
  purpleTint: '#F3EFFF',
  xp: '#FFC93C',
  streak: '#FF8F1F',
  correct: '#1F9055',
  incorrect: '#D92D3A',
  ink: '#14142B',
  ink2: '#55586E',
  inkLight: '#8F92A1',
  inkMuted: '#8E90A6',
  border: '#E6E8F0',
  canvas: '#F5F6FB',
  bgLight: '#F8F9FD',
  surface: '#F8FAFC',
  csCyan: '#19C6E6',
  csTint: '#E6F9FC',
  chemPink: '#FF5C9E',
  chemTint: '#FFF0F6',
  engOrange: '#FF8F1F',
  engTint: '#FFF4EC',
  bioLime: '#8BD93A',
  bioTint: '#F4FBEB',
  econTeal: '#12B5A0',
  econTint: '#E8F9F7',
};

/** Fixed subject mapping (same everywhere). */
const subjects = {
  math: { color: '#3D5AFE', edge: '#2741D9' },
  physics: { color: '#7C4DFF', edge: '#5A2EE6' },
  chemistry: { color: '#FF5C9E', edge: '#D82873' },
  english: { color: '#FF8F1F', edge: '#D66C00' },
  compsci: { color: '#19C6E6', edge: '#0CA5C2' },
  biology: { color: '#8BD93A', edge: '#66AC1A' },
  economics: { color: '#12B5A0', edge: '#0B8777' },
};

/** Stitch's custom Tailwind radius scale (note: differs from Tailwind defaults). */
const borderRadius = {
  DEFAULT: 4,
  lg: 8,
  xl: 12,
  full: 9999,
};

const spacing = {
  gutter: 16,
  margin: 16,
  'space-xs': 4,
  'space-sm': 8,
  'space-md': 16,
  'space-lg': 24,
  'space-xl': 32,
};

/**
 * Type scale. Font weight is applied through the <Text> component (React Native
 * needs one loaded font file per weight), so only size / line height / tracking
 * live here.
 */
const typography = {
  'display-hero': { size: 40, lineHeight: 48, letterSpacing: -0.5, weight: '900' },
  'headline-lg': { size: 32, lineHeight: 40, letterSpacing: -0.25, weight: '800' },
  'headline-lg-mobile': { size: 26, lineHeight: 34, letterSpacing: -0.2, weight: '800' },
  'headline-md': { size: 22, lineHeight: 28, letterSpacing: 0, weight: '800' },
  'headline-sm': { size: 18, lineHeight: 24, letterSpacing: 0, weight: '700' },
  'body-lg': { size: 17, lineHeight: 26, letterSpacing: 0, weight: '600' },
  'body-md': { size: 15, lineHeight: 22, letterSpacing: 0, weight: '500' },
  'body-sm': { size: 13, lineHeight: 18, letterSpacing: 0, weight: '500' },
  'label-lg': { size: 16, lineHeight: 20, letterSpacing: 0.4, weight: '800' },
  'label-md': { size: 13, lineHeight: 16, letterSpacing: 0.3, weight: '700' },
  'label-sm': { size: 11, lineHeight: 14, letterSpacing: 0.6, weight: '800' },
  'stats-counter': { size: 20, lineHeight: 24, letterSpacing: 0, weight: '900' },
};

module.exports = { colors, game, brand, subjects, borderRadius, spacing, typography };
