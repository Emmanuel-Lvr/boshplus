import { useEffect, useState, type ReactNode } from 'react';
import { PixelRatio, type StyleProp, type ViewStyle } from 'react-native';
import { Circle, Path } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

/**
 * Motion for the six-slide onboarding (canvas "BoshPlus onboarding — 6 slides"). One primitive, `Moves`, plays a little
 * keyframe animation: once when it appears, for ever (`loop`), or each time `trigger` goes up (a tap). With the phone's
 * Reduce Motion on, and in tests, everything sits at its last frame at once and nothing loops.
 */

export type Frames = Partial<Record<'x' | 'y' | 'scale' | 'scaleX' | 'scaleY' | 'rotate' | 'rotateX' | 'rotateY' | 'opacity', number[]>>;

const EASE = {
  out: Easing.out(Easing.cubic),
  inOut: Easing.inOut(Easing.ease),
  in: Easing.in(Easing.quad),
  linear: Easing.linear,
} as const;
export type Ease = keyof typeof EASE;

export function Moves({
  frames,
  at,
  duration,
  delay = 0,
  loop = false,
  trigger,
  ease = 'out',
  origin,
  perspective,
  snap = false,
  style,
  pointerEvents,
  children,
}: {
  /** Each property's value at each step; rotations in degrees. Every list has the same length as `at`. */
  frames: Frames;
  /** Where each step falls, 0 to 1 (evenly spread when left out). */
  at?: number[];
  duration: number;
  delay?: number;
  loop?: boolean;
  /** Play each time this goes up (0 = not yet). Left out: play once when the view appears. */
  trigger?: number;
  ease?: Ease;
  /** transformOrigin, e.g. 'bottom' so a squash keeps the feet on the ground. */
  origin?: string;
  perspective?: number;
  /** Round x/y moves to whole screen pixels, so text inside stays sharp while it drifts (use with x/y-only frames). */
  snap?: boolean;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  children?: ReactNode;
}) {
  const calm = useReducedMotion();
  const ratio = PixelRatio.get();
  const steps = Object.values(frames)[0]?.length ?? 2;
  const points = at ?? Array.from({ length: steps }, (_, i) => i / (steps - 1));
  const p = useSharedValue(calm || trigger !== undefined ? 1 : 0);

  useEffect(() => {
    // At rest (or when a trigger drops back to 0 before its run finished) the view sits at its last frame.
    if (calm || trigger === 0) {
      p.value = 1;
      return;
    }
    p.value = 0;
    const run = withTiming(1, { duration, easing: EASE[ease] });
    p.value = withDelay(delay, loop ? withRepeat(run, -1, false) : run);
    return () => cancelAnimation(p);
  }, [calm, trigger, delay, duration, loop, ease, p]);

  const animated = useAnimatedStyle(() => {
    const v = (list: number[] | undefined, rest: number) => (list ? interpolate(p.value, points, list) : rest);
    const transform: Record<string, number | string>[] = [];
    // Perspective only while actually turning in 3D: left on at rest it makes iOS resample the view (blurry text).
    const turning = (frames.rotateX && v(frames.rotateX, 0) !== 0) || (frames.rotateY && v(frames.rotateY, 0) !== 0);
    if (perspective && turning) transform.push({ perspective });
    const px = (n: number) => (snap ? Math.round(n * ratio) / ratio : n);
    if (frames.x) transform.push({ translateX: px(v(frames.x, 0)) });
    if (frames.y) transform.push({ translateY: px(v(frames.y, 0)) });
    if (frames.rotateX) transform.push({ rotateX: `${v(frames.rotateX, 0)}deg` });
    if (frames.rotateY) transform.push({ rotateY: `${v(frames.rotateY, 0)}deg` });
    if (frames.rotate) transform.push({ rotate: `${v(frames.rotate, 0)}deg` });
    if (frames.scale) transform.push({ scale: v(frames.scale, 1) });
    if (frames.scaleX) transform.push({ scaleX: v(frames.scaleX, 1) });
    if (frames.scaleY) transform.push({ scaleY: v(frames.scaleY, 1) });
    return { opacity: v(frames.opacity, 1), transform };
  });

  return (
    <Animated.View pointerEvents={pointerEvents} style={[origin ? { transformOrigin: origin } : null, style, animated]}>
      {children}
    </Animated.View>
  );
}

/* ---------- ready-made moves ---------- */

/** Pops in from nothing with a little overshoot. */
export const POP: Frames = { scale: [0, 1.16, 1], opacity: [0, 1, 1] };
/** Comes up from a little below while fading in. */
export const RISE: Frames = { y: [22, 0], opacity: [0, 1] };
/** Drops in from above and lands with a squash (set origin 'bottom'). */
export const LAND = { frames: { y: [-170, -170, 0, 0, 0], scaleX: [0.9, 0.9, 1.13, 0.96, 1], scaleY: [1.12, 1.12, 0.85, 1.05, 1], opacity: [0, 1, 1, 1, 1] } as Frames, at: [0, 0.12, 0.55, 0.75, 1] };
/** A jump with squash and stretch, for a tap (origin 'bottom'). */
export const HOP = { frames: { y: [0, 0, -46, 0, 0], scaleX: [1, 1.1, 0.94, 1.07, 1], scaleY: [1, 0.9, 1.07, 0.93, 1] } as Frames, at: [0, 0.22, 0.55, 0.8, 1] };
/** A no-no shake, for a wrong answer. */
export const SHAKE: Frames = { x: [0, -10, 9, -6, 5, -3, 0] };
/** Breathing in and out on the spot (origin 'bottom'), looped. */
export const BREATHE: Frames = { scaleX: [1, 1.02, 1], scaleY: [1, 0.985, 1] };
/** Floating up and down, looped. */
export const BOB: Frames = { y: [0, -6, 0] };

/** Ollie standing in the picture: he arrives with `enter`, then breathes. */
export function Breathing({ children, delay = 1300, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Moves frames={BREATHE} duration={3400} delay={delay} loop ease="inOut" origin="bottom" style={style}>
      {children}
    </Moves>
  );
}

/**
 * Milliseconds since the view appeared (or since `restart` last changed), ticking until `stopAt`. Drives the little
 * typed-out moments. With Reduce Motion on it is "for ever", so every moment shows finished.
 */
export function useElapsed(stopAt: number, restart?: unknown): number {
  const calm = useReducedMotion();
  const [tick, setTick] = useState<{ key: unknown; ms: number }>({ key: restart, ms: 0 });
  useEffect(() => {
    if (calm) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const ms = Date.now() - t0;
      setTick({ key: restart, ms });
      if (ms > stopAt) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [calm, stopAt, restart]);
  if (calm) return Number.POSITIVE_INFINITY;
  return tick.key === restart ? tick.ms : 0;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * An SVG line that draws itself, like a pen marking a paper: a path (`d`) or a circle (`r` at `cx`, `cy`). `length` is
 * the line's length in points. Put it inside an <Svg>.
 */
export function DrawStroke({ d, cx, cy, r, length, color, width, delay = 0, duration = 450, fill = 'none' }: { d?: string; cx?: number; cy?: number; r?: number; length: number; color: string; width: number; delay?: number; duration?: number; fill?: string }) {
  const calm = useReducedMotion();
  const left = useSharedValue(calm ? 0 : length);
  useEffect(() => {
    if (calm) return;
    left.value = withDelay(delay, withTiming(0, { duration, easing: EASE.out }));
    return () => cancelAnimation(left);
  }, [calm, delay, duration, left]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: left.value }));
  const common = { stroke: color, strokeWidth: width, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, strokeDasharray: [length, length], fill, animatedProps: props };
  return d ? <AnimatedPath d={d} {...common} /> : <AnimatedCircle cx={cx} cy={cy} r={r} {...common} />;
}
