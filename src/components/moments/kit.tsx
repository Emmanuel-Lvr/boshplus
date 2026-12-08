import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Stop as SvgStop } from 'react-native-svg';

import { kp } from '@/components/kit';

/**
 * The toolkit behind the app's big moments (canvas "BoshPlus app animations"). Each board on the canvas is a CSS loop with
 * keyframes in percent; here one clock runs once through the same loop and every part reads its keyframes from that clock, so
 * the timings match the design exactly. Under Reduce Motion (and in tests) nothing plays: the moment is skipped and the screen
 * simply shows how things now stand.
 */

/** A CSS cubic-bezier timing curve at `x` (0–1), solved on the spot so it needs nothing from outside the worklet. */
export function cubic(x1: number, y1: number, x2: number, y2: number, x: number): number {
  'worklet';
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Find t where the curve's x equals `x` (Newton steps, then bisection if needed), then return its y.
  let t = x;
  for (let i = 0; i < 6; i++) {
    const u = 1 - t;
    const cx = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t - x;
    const dx = 3 * u * u * x1 + 6 * u * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(cx) < 1e-5) break;
    if (Math.abs(dx) < 1e-6) break;
    t -= cx / dx;
  }
  if (t < 0 || t > 1) {
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 20; i++) {
      const u = 1 - t;
      const cx = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t;
      if (cx < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
  }
  const u = 1 - t;
  return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
}

/** The canvas timing curves, as plain worklets. */
export const EASE = {
  back: (x: number) => {
    'worklet';
    return cubic(0.34, 1.56, 0.64, 1, x);
  },
  inOut: (x: number) => {
    'worklet';
    return cubic(0.45, 0.05, 0.55, 0.95, x);
  },
  cubic: (x: number) => {
    'worklet';
    return cubic(0.65, 0, 0.35, 1, x);
  },
  out: (x: number) => {
    'worklet';
    return cubic(0, 0, 0.58, 1, x);
  },
  in: (x: number) => {
    'worklet';
    return cubic(0.5, 0, 0.75, 0, x);
  },
  soft: (x: number) => {
    'worklet';
    return cubic(0.2, 0.8, 0.2, 1, x);
  },
  pop: (x: number) => {
    'worklet';
    return cubic(0.3, 0.6, 0.4, 1, x);
  },
  linear: (x: number) => {
    'worklet';
    return x;
  },
};
export type Curve = (x: number) => number;

/** One keyframe: [percent of the loop, value]. */
export type Stop = readonly [number, number];

/**
 * The value of a CSS-style keyframe track at `t` ms into a loop `length` ms long. Like CSS, `curve` eases each step between
 * two keyframes, and the value holds before the first and after the last.
 */
export function kf(t: number, length: number, stops: readonly Stop[], curve?: Curve): number {
  'worklet';
  const pct = (t / length) * 100;
  if (pct <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const b = stops[i];
    if (pct <= b[0]) {
      const a = stops[i - 1];
      const x = b[0] === a[0] ? 1 : (pct - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * (curve ? curve(x) : x);
    }
  }
  return stops[stops.length - 1][1];
}

/** A point on a cubic Bézier curve (the canvas's `offset-path` flights). */
export function bez(v: number, p0: number, p1: number, p2: number, p3: number): number {
  'worklet';
  const u = 1 - v;
  return u * u * u * p0 + 3 * u * u * v * p1 + 3 * u * v * v * p2 + v * v * v * p3;
}

/** The fade every board has: in over the first 4 %, out from 90 % to 96 %. */
export const STAGE: readonly Stop[] = [
  [0, 0],
  [4, 1],
  [90, 1],
  [96, 0],
];

/** How far through its one run a moment is, in ms (0 → `end`). Starts when `play` turns true. */
export function useMomentClock(end: number, play: boolean): SharedValue<number> {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!play) return;
    t.value = 0;
    t.value = withTiming(end, { duration: end, easing: Easing.linear });
    return () => cancelAnimation(t);
  }, [end, play, t]);
  return t;
}

/** Calls `fn` once, `ms` after `play` turns true. */
export function useAfter(play: boolean, ms: number, fn: () => void) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => latest.current(), ms);
    return () => clearTimeout(id);
  }, [play, ms]);
}

/** True only while a moment may play: never under Reduce Motion. */
export function useMayPlay(): boolean {
  return !useReducedMotion();
}

/**
 * A full-screen moment: the page colour covers the screen and the design's 390 × 560 board sits in the middle (scaled down on a
 * narrow phone). It plays its loop once to the fade (`STAGE`), then calls `onDone`. A tap skips it. Renders nothing under Reduce
 * Motion and calls `onDone` straight away, so the flow carries on.
 */
export function MomentOverlay(props: { length: number; onDone: () => void; label: string; children: (t: SharedValue<number>) => ReactNode }) {
  const mayPlay = useMayPlay();
  return mayPlay ? <PlayingOverlay {...props} /> : <SkipMoment onDone={props.onDone} />;
}

/** Under Reduce Motion a moment is skipped: the flow carries on at once. */
function SkipMoment({ onDone }: { onDone: () => void }) {
  useAfter(true, 0, onDone);
  return null;
}

function PlayingOverlay({ length, onDone, label, children }: { length: number; onDone: () => void; label: string; children: (t: SharedValue<number>) => ReactNode }) {
  const end = Math.round(length * 0.96);
  const t = useMomentClock(end, true);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  useAfter(true, end, finish);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scale = Math.min(1, (width - 8) / 390, (height - insets.top - insets.bottom) / 560);
  const veil = useAnimatedStyle(() => ({ opacity: kf(t.value, length, [[0, 0], [3, 1], [92, 1], [96, 0]]) }));
  const stage = useAnimatedStyle(() => ({ opacity: kf(t.value, length, STAGE) }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Tap to skip" onPress={finish} style={[StyleSheet.absoluteFill, { zIndex: 50, elevation: 50 }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: kp().bg }, veil]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Animated.View style={[{ width: 390, height: 560, transform: [{ scale }] }, stage]}>{children(t)}</Animated.View>
      </View>
    </Pressable>
  );
}

/** A part of a board that reads its look from the moment clock. */
export function Part({ t, style, anim, children, pointerEvents = 'none' }: { t: SharedValue<number>; style?: StyleProp<ViewStyle>; anim: (t: number) => ViewStyle; children?: ReactNode; pointerEvents?: 'none' | 'auto' }) {
  const a = useAnimatedStyle(() => anim(t.value) as Record<string, unknown>);
  return (
    <Animated.View pointerEvents={pointerEvents} style={[style, a]}>
      {children}
    </Animated.View>
  );
}

/** The design's popping entrance: from small and hidden at `from` %, overshoot at `peak` %, settled at `to` %. */
export function popIn(t: number, length: number, from: number, peak: number, to: number, start = 0.5): ViewStyle {
  'worklet';
  return {
    opacity: kf(t, length, [
      [from, 0],
      [peak, 1],
    ]),
    transform: [
      {
        scale: kf(
          t,
          length,
          [
            [from, start],
            [peak, 1.1],
            [to, 1],
          ],
          EASE.back,
        ),
      },
    ],
  };
}

/** Five little pieces that shoot out from a point at `at` % and fade (the padlock bits, badge sparks). */
export function BurstBits({ t, length, at, end, shift = 0, distance = 70, colors = ['#FFC93C', '#7C4DFF', '#FFC93C', '#22C55E', '#FF5C9E'], angles = [20, 100, 180, 260, 320] }: { t: SharedValue<number>; length: number; at: number; end: number; shift?: number; distance?: number; colors?: readonly string[]; angles?: readonly number[] }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0 }}>
      {angles.map((a, i) => (
        <Part
          key={i}
          t={t}
          style={{ position: 'absolute', left: -5, top: -6, width: i % 2 ? 8 : 10, height: i % 2 ? 12 : 10, borderRadius: 3, backgroundColor: colors[i % colors.length] }}
          anim={(v0) => {
            'worklet';
            const v = v0 + shift;
            const d = kf(v, length, [[at, 0], [end, -distance]], EASE.soft);
            return { opacity: kf(v, length, [[at, 0], [at + 2, 1], [end, 0]]), transform: [{ rotate: `${a}deg` }, { translateY: d }] };
          }}
        />
      ))}
    </View>
  );
}

/** Text that rolls from one value to the next like a counter, between `from` % and `to` % of the loop. */
export function RollText({ t, length, from, to, height, children }: { t: SharedValue<number>; length: number; from: number; to: number; height: number; children: [ReactNode, ReactNode] }) {
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Part
        t={t}
        anim={(v) => {
          'worklet';
          return { transform: [{ translateY: kf(v, length, [[from, 0], [to, -height]], EASE.cubic) }] };
        }}
      >
        <View style={{ height, justifyContent: 'center' }}>{children[0]}</View>
        <View style={{ height, justifyContent: 'center' }}>{children[1]}</View>
      </Part>
    </View>
  );
}

/** Sun rays: twelve gold wedges that fade out from the middle, like the canvas's masked conic gradient. */
export function Rays({ size, id = 'mo-rays' }: { size: number; id?: string }) {
  const c = size / 2;
  const wedges = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    const b = ((i * 30 + 12) * Math.PI) / 180;
    return `M ${c} ${c} L ${c + c * Math.cos(a)} ${c + c * Math.sin(a)} L ${c + c * Math.cos(b)} ${c + c * Math.sin(b)} Z`;
  });
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <SvgStop offset="0.3" stopColor="#FFC93C" stopOpacity={0.55} />
          <SvgStop offset="1" stopColor="#FFC93C" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {wedges.map((d, i) => (
        <Path key={i} d={d} fill={`url(#${id})`} />
      ))}
    </Svg>
  );
}

/**
 * A counter that steps through several values: `at` lists, for each value after the first, the % of the loop by which it has
 * rolled in (each roll takes `step` %). Every value is drawn at the same `height`.
 */
export function StepRoll({ t, length, at, height, step = 3, children }: { t: SharedValue<number>; length: number; at: readonly number[]; height: number; step?: number; children: ReactNode[] }) {
  const stops: Stop[] = [[0, 0]];
  at.forEach((pct, i) => {
    stops.push([Math.max(stops[stops.length - 1][0], pct - step), -height * i]);
    stops.push([pct, -height * (i + 1)]);
  });
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Part
        t={t}
        anim={(v) => {
          'worklet';
          return { transform: [{ translateY: kf(v, length, stops, EASE.cubic) }] };
        }}
      >
        {children.map((c, i) => (
          <View key={i} style={{ height, justifyContent: 'center' }}>
            {c}
          </View>
        ))}
      </Part>
    </View>
  );
}

/** A line or shape that draws itself on between `from` % and `to` % (an SVG path with a dash as long as `length` points). */
export function useDraw(t: SharedValue<number>, loop: number, from: number, to: number, pathLength: number) {
  return useAnimatedProps(() => ({ strokeDashoffset: pathLength * (1 - kf(t.value, loop, [[from, 0], [to, 1]], EASE.out)) }));
}
