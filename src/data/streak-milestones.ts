import type { ImageSourcePropType } from 'react-native';

import { streakPoses } from '@/assets';
import { STREAK_MILESTONE_STEP } from '@/lib/streak-milestones';

/**
 * How each streak milestone is celebrated: one screen, driven by this table. Every milestone has its own colours
 * (5 orange, 10 blue, 15 purple, 20 gold, 25 red, 30 teal, then round again; every hundred is gold), its own Ollie pose
 * (twelve, taking turns), and effects that grow with the streak. Every multiple of five has a look and words, for ever; there is no last milestone.
 */

export type MilestoneEffect = 'sparkles' | 'fireworks' | 'rays';

export interface MilestoneTheme {
  key: string;
  /** Backdrop, top to bottom, and the glow behind the number. */
  background: [string, string, string];
  glow: string;
  /** The big number and "DAYS": top and bottom of the fill, the outline, and the shadow under it. */
  numberTop: string;
  numberBottom: string;
  outline: string;
  shadow: string;
  /** The "STREAK!" ribbon: top and bottom of the band, and its folded ends. */
  ribbonTop: string;
  ribbonBottom: string;
  ribbonFold: string;
  /** Text on the Keep Going button (filled with `ribbonBottom`): dark on the gold themes, white elsewhere. */
  buttonInk: string;
  effect: MilestoneEffect;
}

const THEMES: MilestoneTheme[] = [
  {
    key: 'ember',
    background: ['#0B1030', '#1A1F4D', '#0B1030'],
    glow: '#FF8A00',
    numberTop: '#FFE45C',
    numberBottom: '#FF7A00',
    outline: '#5C2200',
    shadow: '#2A0F00',
    ribbonTop: '#FFA53A',
    ribbonBottom: '#F26A00',
    ribbonFold: '#A84300',
    buttonInk: '#FFFFFF',
    effect: 'sparkles',
  },
  {
    key: 'ocean',
    background: ['#06123F', '#0B2470', '#06123F'],
    glow: '#2F7BFF',
    numberTop: '#A6F4FF',
    numberBottom: '#1E8CFF',
    outline: '#06246E',
    shadow: '#020F33',
    ribbonTop: '#4CD3FF',
    ribbonBottom: '#1A86E6',
    ribbonFold: '#0D4F9C',
    buttonInk: '#FFFFFF',
    effect: 'sparkles',
  },
  {
    key: 'violet',
    background: ['#22074F', '#4A1597', '#22074F'],
    glow: '#BE50FF',
    numberTop: '#FFC2F7',
    numberBottom: '#D23BFF',
    outline: '#43086F',
    shadow: '#1C0233',
    ribbonTop: '#C85CFF',
    ribbonBottom: '#8A2BE2',
    ribbonFold: '#55168F',
    buttonInk: '#FFFFFF',
    effect: 'fireworks',
  },
  {
    key: 'gold',
    background: ['#3D1300', '#8C3A04', '#3D1300'],
    glow: '#FFBE00',
    numberTop: '#FFF6B0',
    numberBottom: '#FFB000',
    outline: '#6E3400',
    shadow: '#2E1300',
    ribbonTop: '#FFD24A',
    ribbonBottom: '#F59E0B',
    ribbonFold: '#A85F00',
    buttonInk: '#2E1300',
    effect: 'rays',
  },
  {
    key: 'ruby',
    background: ['#320404', '#7C1212', '#320404'],
    glow: '#FF4D3D',
    numberTop: '#FFC1B8',
    numberBottom: '#FF3B30',
    outline: '#5E0808',
    shadow: '#260202',
    ribbonTop: '#FF6A5E',
    ribbonBottom: '#D62828',
    ribbonFold: '#8A1414',
    buttonInk: '#FFFFFF',
    effect: 'rays',
  },
  {
    key: 'lagoon',
    background: ['#04242E', '#0B5566', '#04242E'],
    glow: '#22D3EE',
    numberTop: '#C4FAFF',
    numberBottom: '#1FB4E6',
    outline: '#053A4F',
    shadow: '#021820',
    ribbonTop: '#3BE0C8',
    ribbonBottom: '#0EA5A4',
    ribbonFold: '#086B6A',
    buttonInk: '#FFFFFF',
    effect: 'sparkles',
  },
];

/** Every hundred days: gold on a deep night sky, Ollie crowned. */
const CENTURY: MilestoneTheme = {
  key: 'century',
  background: ['#120630', '#3B1A6E', '#120630'],
  glow: '#FFD54A',
  numberTop: '#FFF8CC',
  numberBottom: '#FFC107',
  outline: '#5C3A00',
  shadow: '#241700',
  ribbonTop: '#FFDD66',
  ribbonBottom: '#F2A900',
  ribbonFold: '#9C6A00',
  buttonInk: '#241700',
  effect: 'rays',
};

export interface MilestonePose {
  source: ImageSourcePropType;
  label: string;
}

/**
 * Ollie's pose for a milestone: the twelve poses take turns, one per milestone (5 days the first, 10 days the second …
 * 60 days the twelfth, then 65 days the first again), so the same pose never shows twice in a row.
 */
export function milestonePose(days: number): MilestonePose {
  const step = Math.max(1, Math.round(days / STREAK_MILESTONE_STEP));
  return streakPoses[(step - 1) % streakPoses.length];
}

export function milestoneTheme(days: number): MilestoneTheme {
  if (days > 0 && days % 100 === 0) return CENTURY;
  const step = Math.max(1, Math.round(days / STREAK_MILESTONE_STEP));
  return THEMES[(step - 1) % THEMES.length];
}

/** How big the moment is: grows with the streak, whatever the colours. */
export interface MilestoneTier {
  confetti: number;
  bursts: number;
  /** Stars around the number. */
  stars: number;
  /** Big moments get the level-up fanfare instead of the streak chime. */
  fanfare: boolean;
}

export function milestoneTier(days: number): MilestoneTier {
  if (days >= 100) return { confetti: 90, bursts: 4, stars: 6, fanfare: true };
  if (days >= 50) return { confetti: 76, bursts: 4, stars: 6, fanfare: true };
  if (days >= 30) return { confetti: 64, bursts: 3, stars: 5, fanfare: true };
  if (days >= 20) return { confetti: 52, bursts: 3, stars: 4, fanfare: false };
  if (days >= 10) return { confetti: 40, bursts: 2, stars: 4, fanfare: false };
  return { confetti: 32, bursts: 2, stars: 3, fanfare: false };
}

export interface MilestoneCopy {
  headline: string;
  title: string;
}

const NAMED: Record<number, MilestoneCopy> = {
  5: { headline: 'Amazing!', title: "You've reached a 5-day streak!" },
  10: { headline: 'Incredible!', title: '10 days of consistency!' },
  15: { headline: "You're on fire!", title: '15 days in a row!' },
  20: { headline: 'Unstoppable!', title: '20 days of dedication!' },
  25: { headline: 'Legendary!', title: "You've reached 25 days!" },
  30: { headline: '30 days strong!', title: "You're building a powerful habit!" },
  50: { headline: 'Half a century!', title: '50 days without a break!' },
  100: { headline: 'Triple digits!', title: '100 days of learning!' },
};

/** Words for the milestones between and beyond the named ones, taken in turn so neighbours differ. */
const ROTATING: ((d: number) => MilestoneCopy)[] = [
  (d) => ({ headline: 'Still blazing!', title: `${d} days in a row!` }),
  (d) => ({ headline: 'Look at you go!', title: `A ${d}-day streak!` }),
  (d) => ({ headline: 'Rock solid!', title: `${d} days of showing up!` }),
  (d) => ({ headline: 'Habit unlocked!', title: `${d} days and counting!` }),
];

export function milestoneCopy(days: number): MilestoneCopy {
  const named = NAMED[days];
  if (named) return named;
  if (days % 100 === 0) return { headline: 'Legendary!', title: `${days} days of learning!` };
  if (days >= 50) return { headline: 'Epic!', title: `${days} days in a row!` };
  return ROTATING[Math.round(days / STREAK_MILESTONE_STEP) % ROTATING.length](days);
}
