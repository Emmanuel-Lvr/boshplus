/**
 * BoshPlus design tokens: the one place to change the website's look.
 *
 * These are the app's "Tactile Gamified Study" tokens. `lib/tokens-css.ts` turns them into CSS variables
 * (light, dark, and "follow the system"), and `app/globals.css` maps those variables onto Tailwind
 * classes (`bg-primary`, `text-ink`, `rounded-card` …). Change a value here and the whole site follows.
 */

export const palette = {
  light: {
    primary: '#3D5AFE',
    primaryFill: '#3D5AFE',
    primaryEdge: '#2741D9',
    primaryDeep: '#183CE6',
    hero: '#2F3A85',
    heroEdge: '#1F2660',
    ai: '#7C4DFF',
    aiEdge: '#5A2EE6',
    aiTint: '#F3EFFF',
    aiInk: '#5E25E1',
    xp: '#FFC93C',
    xpEdge: '#DDA312',
    streak: '#FF8F1F',
    streakEdge: '#D66C00',
    mint: '#22C55E',
    mintEdge: '#16A34A',
    rose: '#FF4D6D',
    roseEdge: '#D92546',
    ink: '#14142B',
    inkMuted: '#55586E',
    inkDisabled: '#A0A3BD',
    canvas: '#F5F6FB',
    surface: '#FCF8FF',
    card: '#FFFFFF',
    card2: '#FFFFFF',
    tint: '#EEF2FF',
    line: '#E4E7F2',
    // Text-safe shades of the bright colours (each mixed with ink) so small labels pass WCAG AA.
    mintInk: 'color-mix(in srgb, #16A34A 65%, #14142B)',
    streakInk: 'color-mix(in srgb, #D66C00 75%, #14142B)',
    xpInk: 'color-mix(in srgb, #DDA312 55%, #14142B)',
    roseInk: 'color-mix(in srgb, #D92546 85%, #14142B)',
    glass: 'rgba(255, 255, 255, 0.72)',
    glassLine: 'rgba(255, 255, 255, 0.95)',
    shadow: '0 10px 30px rgba(47, 58, 133, 0.08)',
    mesh: 'radial-gradient(60% 40% at 8% 0%, #E2DFFF 0%, transparent 60%), radial-gradient(50% 35% at 92% 8%, #D9F7E4 0%, transparent 60%), radial-gradient(45% 30% at 85% 60%, #FFF1C9 0%, transparent 60%), radial-gradient(55% 40% at 10% 95%, #EEF2FF 0%, transparent 65%), #F5F6FB',
  },
  dark: {
    primary: 'color-mix(in srgb, #6B82FF 85%, #F1F1FF)',
    primaryFill: '#3D5AFE', // button fills stay deep so white labels keep 4.5:1
    primaryEdge: '#2741D9',
    primaryDeep: '#6B82FF',
    hero: '#2F3A85',
    heroEdge: '#1F2660',
    ai: '#9068FF',
    aiEdge: '#5A2EE6',
    aiTint: '#25253B',
    aiInk: '#C9B8FF',
    xp: '#FFC93C',
    xpEdge: '#DDA312',
    streak: '#FF8F1F',
    streakEdge: '#D66C00',
    mint: '#22C55E',
    mintEdge: '#16A34A',
    rose: '#FF4D6D',
    roseEdge: '#D92546',
    ink: '#F1F1FF',
    inkMuted: '#A9ABC2',
    inkDisabled: '#6E7090',
    canvas: '#12121F',
    surface: '#1A1A2B',
    card: '#1A1A2B',
    card2: '#25253B',
    tint: '#25253B',
    line: '#33344D',
    mintInk: '#22C55E',
    streakInk: '#FF8F1F',
    xpInk: '#FFC93C',
    roseInk: '#FF4D6D',
    glass: 'rgba(37, 37, 59, 0.72)',
    glassLine: 'rgba(107, 130, 255, 0.25)',
    shadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
    mesh: 'radial-gradient(60% 40% at 8% 0%, rgba(124, 77, 255, 0.26) 0%, transparent 60%), radial-gradient(50% 35% at 92% 8%, rgba(34, 197, 94, 0.10) 0%, transparent 60%), radial-gradient(45% 30% at 85% 60%, rgba(255, 201, 60, 0.08) 0%, transparent 60%), radial-gradient(55% 40% at 10% 95%, rgba(61, 90, 254, 0.20) 0%, transparent 65%), #12121F',
  },
} as const;

/** Subject colours, the same in both themes. */
export const subjectColors = {
  maths: '#3D5AFE',
  physics: '#7C4DFF',
  chemistry: '#FF5C9E',
  english: '#FF8F1F',
  computing: '#19C6E6',
  biology: '#8BD93A',
  economics: '#12B5A0',
} as const;

export type SubjectKey = keyof typeof subjectColors;

export const radii = {
  frame: '32px',
  card: '24px',
  input: '14px',
  pill: '9999px',
} as const;

/** The tactile edge: a solid, blur-free shadow under buttons and feature cards. */
export const edge = {
  rest: '4px',
  pressed: '1px',
  travel: '3px',
  card: '4px',
} as const;

export const font = {
  family: 'Nunito Sans',
  weights: ['400', '500', '600', '700', '800', '900'],
} as const;

/** Type scale (px). `displayHero` grows to `desktopMax` on wide screens. */
export const type = {
  displayHero: { size: 40, line: 48, weight: 900, desktopMax: 72 },
  headlineLg: { size: 32, line: 40, weight: 800 },
  headlineMd: { size: 22, line: 28, weight: 800 },
  headlineSm: { size: 18, line: 24, weight: 700 },
  bodyLg: { size: 17, line: 26, weight: 600 },
  bodyMd: { size: 15, line: 22, weight: 500 },
  bodySm: { size: 13, line: 18, weight: 500 },
  labelSm: { size: 11, weight: 800, tracking: '0.6px' },
} as const;

/** Motion timings shared by GSAP and Motion for React. */
export const motion = {
  ease: [0.2, 0.7, 0.2, 1] as const,
  gsapEase: 'power3.out',
  spring: { type: 'spring' as const, stiffness: 520, damping: 30, mass: 0.7 },
  reveal: { y: 28, duration: 0.8, stagger: 0.08 },
} as const;

export type ThemeName = keyof typeof palette;
export type PaletteKey = keyof (typeof palette)['light'];
