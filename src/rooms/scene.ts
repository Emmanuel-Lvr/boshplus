import type { RoomMember } from './api';
import { ROOM_CAPACITY } from './constants';
import { blockStartMs, totalSec, type Phase, type TimerSettings, type TimerState } from './timer';

/**
 * The Study Room as a place (canvas "BoshPlus Study Room redesign"): what the window shows as the time passes, and where each
 * desk stands. Pure numbers, so every case can be tested; `components/room/*` draws them.
 *
 * Everything is measured on the design's board, 390 wide. The scene starts at y = 96 there (the top of the window's space).
 */
export const SCENE = { width: 390, height: 500, floor: 308 } as const;

/* ------------------------------------------------------------------ the sky */

export interface Sky {
  /** Where the sun or moon is on its way over the mountain, in degrees (-62 rises on the left, 62 sets on the right). */
  arm: number;
  moon: boolean;
  /** How strongly each layer of sky shows, one on top of the other: day (always there), golden, dusk, night, dawn. */
  gold: number;
  dusk: number;
  night: number;
  dawn: number;
  /** How dark the mountain is. */
  ridge: number;
  /** The evening on the walls and floor. */
  shade: number;
  /** How far the lamps' light reaches: more as it gets dark. */
  light: number;
}

const HORIZON = 62;
/** From `a` to `b` while `x` goes from `from` to `to`, and still before and after. */
const between = (x: number, from: number, to: number, a: number, b: number): number => a + (b - a) * Math.min(1, Math.max(0, (x - from) / (to - from)));

/**
 * One round is one day: focus goes from morning to dusk, and the break is the night, up to the next dawn. In dark mode it is
 * the night shift: the moon crosses while the room works, and dawn comes when the focus time ends. The end of each stretch
 * looks like the start of the next, so the sky never jumps.
 */
export function skyAt(phase: Phase, progress: number, dark: boolean): Sky {
  const p = Math.min(1, Math.max(0, progress));
  const sky: Sky = { arm: between(p, 0, 1, -HORIZON, HORIZON), moon: dark || phase === 'break', gold: 0, dusk: 0, night: 0, dawn: 0, ridge: 0, shade: 0, light: 0.45 };
  if (phase === 'done') return { ...skyAt('focus', 1, dark), arm: HORIZON - 2 };
  if (phase === 'waiting') return dark ? { ...sky, arm: -52, night: 1, ridge: 1, shade: 0.45, light: 0.7 } : { ...sky, arm: -52, dawn: 0.35 };
  if (phase === 'focus') {
    if (dark) return { ...sky, night: 1, dawn: between(p, 0.62, 1, 0, 1), ridge: between(p, 0.7, 1, 1, 0.25), shade: between(p, 0.6, 1, 0.5, 0.12), light: 1 };
    return { ...sky, gold: between(p, 0.42, 0.66, 0, 1), dusk: between(p, 0.7, 1, 0, 1), ridge: between(p, 0.7, 1, 0, 0.8), shade: between(p, 0.45, 1, 0, 0.62), light: between(p, 0.3, 1, 0.45, 1) };
  }
  if (dark) return { ...sky, night: 1, dawn: between(p, 0, 0.22, 1, 0), ridge: between(p, 0, 0.22, 0.25, 1), shade: between(p, 0, 0.22, 0.12, 0.5), light: 0.6 };
  // Dusk stays under the night until the night covers it, and the night under the dawn, so no daylight shows through.
  return { ...sky, dusk: p < 0.3 ? 1 : 0, night: p > 0.93 ? 0 : between(p, 0, 0.22, 0, 1), dawn: between(p, 0.72, 0.92, 0, 1), ridge: p < 0.3 ? between(p, 0, 0.22, 0.8, 1) : between(p, 0.75, 1, 1, 0), shade: between(p, 0.78, 1, 0.62, 0.05), light: 0.5 };
}

/** How far through the present stretch the timer is, 0 to 1. */
export const progressOf = (timer: Pick<TimerState, 'phase' | 'lengthSec' | 'remainingSec'>): number =>
  timer.phase === 'done' ? 1 : timer.lengthSec > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSec / timer.lengthSec)) : 0;

/** The time on the window: always minutes and seconds, so an hour is "60:00" and keeps its size. */
export function windowClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ the desks */

/** The bottom middle of a desk on the scene, and its size. */
export interface Spot {
  x: number;
  y: number;
  scale: number;
}

const grid = (xs: number[], ys: number[], scale: number): Spot[] => ys.flatMap((y) => xs.map((x) => ({ x, y, scale })));
const TWO = grid([104, 286], [342, 482], 0.94);
const THREE = grid([70, 195, 320], [336, 476], 0.8);
const FOUR = grid([49, 146, 244, 341], [334, 466], 0.62);
/** You sit in the front row; the others take the desks in this order. */
const PLANS: { spots: Spot[]; you: number; others: number[] }[] = [
  { spots: TWO, you: 2, others: [0, 1, 3] },
  { spots: THREE, you: 4, others: [0, 1, 2, 3, 5] },
  { spots: FOUR, you: 5, others: [0, 1, 2, 3, 4, 6, 7] },
];

/** Where each student sits (in the order given), and the desk left free for a friend while there are few. */
export function deskSpots(desks: readonly { you: boolean }[]): { spots: Spot[]; free: Spot | null } {
  const plan = PLANS.find((x) => desks.length <= x.spots.length) ?? PLANS[PLANS.length - 1];
  const left = [...plan.others];
  const spots = desks.map((d) => plan.spots[d.you ? plan.you : (left.shift() ?? plan.you)]);
  return { spots, free: plan === PLANS[0] && left.length > 0 ? plan.spots[left[left.length - 1]] : null };
}

/** A student alone sits next to Ollie. */
export const SOLO_SPOTS: { you: Spot; ollie: Spot } = { you: { x: 104, y: 470, scale: 1.1 }, ollie: { x: 286, y: 470, scale: 1.1 } };

/** What a desk is known by: the member's seat, or (from a server before migration 0033) their name and which one of that name. */
export function deskKeys(members: readonly Pick<RoomMember, 'name' | 'seat'>[]): string[] {
  const seen = new Map<string, number>();
  return members.map((m) => {
    if (m.seat) return m.seat;
    const n = (seen.get(m.name) ?? 0) + 1;
    seen.set(m.name, n);
    return `${m.name}#${n}`;
  });
}

export interface Desk {
  key: string;
  member: RoomMember;
  /** The student has just left: the desk is on its way out. */
  leaving: boolean;
}

/** The desks after a new reading of the room: everyone keeps their place, a student who left goes last from the screen, and a new one joins at the end. */
export function nextDesks(desks: readonly Desk[], members: readonly RoomMember[]): Desk[] {
  const keys = deskKeys(members);
  const now = new Map(keys.map((key, i) => [key, members[i]]));
  const kept = desks.map((d): Desk => {
    const member = now.get(d.key);
    now.delete(d.key);
    return member ? { key: d.key, member, leaving: false } : { ...d, leaving: true };
  });
  const all = [...kept, ...[...now].map(([key, member]): Desk => ({ key, member, leaving: false }))];
  // A full room has no place left for a desk on its way out.
  return all.length > ROOM_CAPACITY ? all.filter((d) => !d.leaving) : all;
}

/** What changed between two readings, as the one line worth saying. Nobody is told about themselves. */
export type Coming = { kind: 'joined' | 'left' | 'away' | 'back'; name: string };
export function comingOf(before: readonly Desk[], after: readonly Desk[]): Coming | null {
  const old = new Map(before.filter((d) => !d.leaving).map((d) => [d.key, d.member]));
  let news: Coming | null = null;
  for (const d of after) {
    const was = old.get(d.key);
    if (d.member.you) continue;
    if (d.leaving) {
      if (was) news = { kind: 'left', name: d.member.name };
    } else if (!was) news = { kind: 'joined', name: d.member.name };
    else if (was.here && !d.member.here) news = { kind: 'away', name: d.member.name };
    else if (!was.here && d.member.here) news = { kind: 'back', name: d.member.name };
  }
  return news;
}

/** When the present stretch began (ms, the timer's clock). A cheer stays on a desk until the stretch it came in is over. */
export function stretchStartMs(settings: TimerSettings, startedMs: number | null, timer: Pick<TimerState, 'phase' | 'round'>): number {
  if (startedMs === null || timer.phase === 'waiting') return 0;
  if (timer.phase === 'done') return startedMs + totalSec(settings) * 1000;
  return blockStartMs(settings, startedMs, timer.round - 1) + (timer.phase === 'break' ? settings.focusSec * 1000 : 0);
}
