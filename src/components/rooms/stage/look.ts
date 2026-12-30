import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Team } from '@/rooms/quiz/rules';
import type { Player } from '@/rooms/quiz/types';
import { isDark } from '@/theme';

/** The colours of the quiz-show stage (canvas "BoshPlus Quiz Battles redesign"), read while rendering like `kp()`. */
export function stageLook() {
  return isDark()
    ? { wall: '#2a1f66', stripe: '#33277a', curtain: '#1b1446', fold: '#231a5a', trim: '#6a55d8', floor: '#3a2c86', edge: '#4d3ea6', road: '#2d2658', road2: '#241e49', dash: '#6a55d8' }
    : { wall: '#5f36dc', stripe: '#6c45e6', curtain: '#4320ab', fold: '#4f29c2', trim: '#8f6cf5', floor: '#8a66f0', edge: '#a88cf8', road: '#cfc2ff', road2: '#bfaefc', dash: '#ffffff' };
}

export const BULB = '#FFD45C';
/** The dark plate behind the bulbs, a clock or a name. */
export const PLATE = '#22143f';
export const GOLD = { bg: '#FFC93C', lip: '#d9a313', ink: '#3f2f00' };

export interface Paint {
  bg: string;
  lip: string;
  ink: string;
}

/** You are always orange. Everyone else keeps one colour from the waiting room to the podium. */
const YOU: Paint = { bg: '#FF8F1F', lip: '#d06c06', ink: '#3a1f00' };
const OTHERS: Paint[] = (
  [
    ['#3d5afe', '#2438c9'],
    ['#e0457b', '#b32a5c'],
    ['#159a55', '#0d733e'],
    ['#0b7f9b', '#066b84'],
    ['#a53be0', '#7d22b0'],
    ['#c2410c', '#8f2e07'],
    ['#0f766e', '#0a544e'],
  ] as const
).map(([bg, lip]) => ({ bg, lip, ink: '#ffffff' }));

export const TEAM_PAINT: Record<Team, Paint> = {
  red: { bg: '#e5304f', lip: '#b01633', ink: '#ffffff' },
  blue: { bg: '#2f6bff', lip: '#1c49c4', ink: '#ffffff' },
};

/** Who stands where: you first, then the others in the order they came. */
export interface Seat {
  player: Player;
  paint: Paint;
}

export function seatsOf(players: Player[], teams = false): Seat[] {
  const playing = players.filter((p) => p.role !== 'spectator');
  let n = 0;
  const seats = playing.map((player) => ({ player, paint: teams && player.team ? TEAM_PAINT[player.team] : player.you ? YOU : OTHERS[n++ % OTHERS.length] }));
  return [...seats.filter((s) => s.player.you), ...seats.filter((s) => !s.player.you)];
}

/** Paint for a place in line when there is no player yet (the stands on the home and create screens). */
export const paintAt = (i: number): Paint => (i === 0 ? YOU : OTHERS[(i - 1) % OTHERS.length]);

/** The design is drawn 390 wide. This is where its points land on this phone. */
export interface StageSize {
  /** The width of the screen. */
  w: number;
  /** How big things are drawn: 1 on a 390 x 844 phone, smaller on a small one. */
  k: number;
  /** The empty strip above the design's top, under a deep status bar. */
  dy: number;
  /** The whole height of the stage on this phone. */
  h: number;
  x: (x: number) => number;
  y: (y: number) => number;
}

/** `height` is the stage's height in the design. */
export function useStageSize(height: number): StageSize {
  const { width: w, height: screen } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const k = Math.round(Math.min(w / 390, Math.max(0.62, screen / 844), 1.25) * 1000) / 1000;
  const dy = Math.max(0, Math.round(top - 44 * k));
  return { w, k, dy, h: Math.round(height * k) + dy, x: (x) => w / 2 + (x - 195) * k, y: (y) => y * k + dy };
}
