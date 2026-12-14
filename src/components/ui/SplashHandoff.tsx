import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions, type HostInstance, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, cancelAnimation, interpolateColor, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop as GradientStop } from 'react-native-svg';

import { cubic, EASE, kf, type Curve, type Stop } from '@/components/moments/kit';
import { useT } from '@/i18n';

/**
 * The animated splash (canvas "BoshPlus splash screen v2", board "The splash"). On pure white, Professor Ollie drops in on
 * his open book with speed streaks behind him and lands with a squash: the screen jolts, impact lines flick out, a ring
 * spreads on the ground, dust clouds roll both ways and sparks fly up. His eyes pop wide, he blinks, looks down at his name,
 * left, right and back at you with a gold sparkle, then keeps blinking and glancing around. BoshPlus pops up letter by
 * letter in the app's rounded font and waves once, and the tagline rises word by word between two gold rules. A tiny quest
 * path loads near the bottom while the app gets ready; once it is ready (and the intro has had its time) a circle opens
 * from Ollie onto the first screen.
 *
 * The finer details (round 3): a soft shadow under Ollie grows as he falls and squashes when he lands; a lavender glow
 * blooms behind him and keeps breathing; three note pages fly out of the book and flutter away; he gives a little shake-off
 * wiggle, then breathes; a shine sweeps across BoshPlus; a gold swoosh draws itself under the second half of the tagline;
 * faint study doodles drift at the edges; and each dot on the loading path sends out a small ring as it lights up.
 *
 * It sits over everything from the moment the fonts are loaded, so it also covers the wait for the login service and stored
 * data. Under Reduce Motion it shows the finished frame at once and fades out in 0.2 s.
 *
 * Kept light so it stays smooth while the app loads underneath: every piece runs on the UI thread from one clock, every
 * keyframe list is built once (never inside a frame), the landing effects are removed once they have played, and Ollie
 * only drops once the app underneath has been built and the first frame is on screen, so the drop never stutters or starts
 * half way down.
 */

const W = 136;
const H = 156;
/** Middle of Ollie, and the ground he lands on, inside his box. */
const MID = W / 2;
const GROUND = H;
/** Size of the soft glow behind Ollie. */
const GLOW = 200;
const pics = {
  owl: require('../../../assets/images/splash/owl.webp'),
  book: require('../../../assets/images/splash/book.webp'),
  tassel: require('../../../assets/images/splash/tassel.webp'),
  irisLeft: require('../../../assets/images/splash/iris-left.webp'),
  irisRight: require('../../../assets/images/splash/iris-right.webp'),
};

/** The design's timings, in ms from the start. */
const CLOCK_END = 20000;
/** About 5 s in all: 4.3 s of the intro, then the 0.7 s circle opening (longer only if the app is still loading). */
const MIN_ON_SCREEN = 4300;
const CALM_MIN_ON_SCREEN = 700;
const EXIT_MS = 700;
const CALM_EXIT_MS = 200;
/** Under Reduce Motion the clock is parked here: everything has landed and the eyes are open. */
const CALM_FRAME = 4000;
/** The moment Ollie hits the ground. */
const IMPACT = 610;
/** By now every landing effect (the flying pages last) has played out, so they are removed. */
const LANDING_OVER = 2050;
/**
 * Ollie only drops once the app underneath has built its first screen (that build is the heaviest moment of the launch, and
 * the drop is the moment that must not stutter), but never waits longer than this on a white screen.
 */
const WAIT_FOR_APP = 1200;

const drop: Curve = (x) => {
  'worklet';
  return cubic(0.5, 0, 0.5, 1, x);
};
const spring: Curve = (x) => {
  'worklet';
  return cubic(0.3, 0.8, 0.3, 1.2, x);
};
const opening: Curve = (x) => {
  'worklet';
  return cubic(0.6, 0, 0.3, 1, x);
};
const easeIn: Curve = (x) => {
  'worklet';
  return cubic(0.42, 0, 1, 1, x);
};
const puff: Curve = (x) => {
  'worklet';
  return cubic(0.2, 0.7, 0.3, 1, x);
};
const fling: Curve = (x) => {
  'worklet';
  return cubic(0.2, 0.6, 0.4, 1, x);
};

/** Where the clock is inside one run of a track that starts `at` ms in (or inside the current lap, for a looping one). */
function local(t: number, at: number, length: number, repeat: boolean) {
  'worklet';
  const v = t - at;
  return repeat ? (v < 0 ? 0 : v % length) : v;
}

type Tracks = {
  opacity?: readonly Stop[];
  x?: readonly Stop[];
  y?: readonly Stop[];
  scale?: readonly Stop[];
  scaleX?: readonly Stop[];
  scaleY?: readonly Stop[];
  rotate?: readonly Stop[];
};

/**
 * One animated piece: keyframe tracks (built once, outside any frame) played from `at` ms over `length` ms, once or on a
 * loop. Every frame it only reads the clock and looks up the tracks; when nothing changes, nothing is sent to the screen.
 */
function Anim({ clock, at, length, curve, repeat = false, tracks, style, children }: { clock: SharedValue<number>; at: number; length: number; curve?: Curve; repeat?: boolean; tracks: Tracks; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const a = useAnimatedStyle(() => {
    const v = local(clock.get(), at, length, repeat);
    const transform: Record<string, number | string>[] = [];
    if (tracks.x) transform.push({ translateX: kf(v, length, tracks.x, curve) });
    if (tracks.y) transform.push({ translateY: kf(v, length, tracks.y, curve) });
    if (tracks.scale) transform.push({ scale: kf(v, length, tracks.scale, curve) });
    if (tracks.scaleX) transform.push({ scaleX: kf(v, length, tracks.scaleX, curve) });
    if (tracks.scaleY) transform.push({ scaleY: kf(v, length, tracks.scaleY, curve) });
    if (tracks.rotate) transform.push({ rotate: `${kf(v, length, tracks.rotate, curve)}deg` });
    const out: Record<string, unknown> = {};
    if (tracks.opacity) out.opacity = kf(v, length, tracks.opacity, curve);
    if (transform.length) out.transform = transform;
    return out;
  });
  return (
    <Animated.View pointerEvents="none" style={[style, a]}>
      {children}
    </Animated.View>
  );
}

/* Keyframe tracks shared by many pieces (percent, value). */
const T_SHAKE: readonly Stop[] = [[0, 0], [20, 5], [45, -2], [70, 1], [100, 0]];
const T_STREAK_FADE: readonly Stop[] = [[0, 0], [35, 0.8], [100, 0]];
const T_STREAK_Y: readonly Stop[] = [[0, -70], [100, 30]];
const T_STREAK_SY: readonly Stop[] = [[0, 0.4], [100, 1]];
const T_RING_FADE: readonly Stop[] = [[0, 0], [1, 0.9], [100, 0]];
const T_RING_SCALE: readonly Stop[] = [[0, 0.25], [100, 1.7]];
const T_HIT_FADE: readonly Stop[] = [[0, 0], [1, 0], [30, 1], [100, 0]];
const T_HIT_SX: readonly Stop[] = [[0, 0.2], [30, 1], [100, 0.6]];
const T_DUST_FADE: readonly Stop[] = [[0, 0], [12, 0.95], [100, 0]];
const T_SPARK_FADE: readonly Stop[] = [[0, 0], [8, 1], [45, 1], [100, 0]];
const T_SPARK_SCALE: readonly Stop[] = [[0, 0.3], [45, 1], [100, 0.6]];
const T_SPARK_TURN: readonly Stop[] = [[0, 0], [45, 90], [100, 200]];
const T_DROP_Y: readonly Stop[] = [[0, -480], [62, 0], [72, 0], [84, -12], [93, 0], [100, 0]];
const T_DROP_SX: readonly Stop[] = [[0, 0.94], [62, 0.94], [72, 1.12], [84, 0.97], [93, 1.02], [100, 1]];
const T_DROP_SY: readonly Stop[] = [[0, 1.08], [62, 1.08], [72, 0.84], [84, 1.04], [93, 0.98], [100, 1]];
const T_TASSEL: readonly Stop[] = [[0, 0], [18, 22], [38, -14], [58, 8], [78, -3], [100, 0]];
const T_STAR: readonly Stop[] = [[0, 0], [40, 1], [70, 0.6], [100, 0]];
const T_STAR_TURN: readonly Stop[] = [[0, 0], [40, 45], [70, 80], [100, 0]];
const T_RISE_FADE: readonly Stop[] = [[0, 0], [60, 1], [100, 1]];
const T_RISE_Y: readonly Stop[] = [[0, 24], [60, -5], [100, 0]];
const T_RISE_SCALE: readonly Stop[] = [[0, 0.6], [60, 1.08], [100, 1]];
const T_RISE_TURN: readonly Stop[] = [[0, -8], [60, 3], [100, 0]];
const T_WAVE: readonly Stop[] = [[0, 0], [40, -6], [100, 0]];
const T_WORD_FADE: readonly Stop[] = [[0, 0], [70, 1], [100, 1]];
const T_WORD_Y: readonly Stop[] = [[0, 14], [70, -2], [100, 0]];
const T_GROW: readonly Stop[] = [[0, 0], [100, 1]];
const T_HOP_FADE: readonly Stop[] = [[0, 1], [88, 1], [94, 0], [95, 0], [100, 1]];
const T_HOP_X: readonly Stop[] = [[0, 0], [7, 9], [14, 18], [21, 27], [28, 36], [35, 45], [42, 54], [49, 63], [56, 72], [88, 72], [94, 72], [95, 0], [100, 0]];
const T_HOP_Y: readonly Stop[] = [[0, 0], [7, -7], [14, 0], [21, -7], [28, 0], [35, -7], [42, 0], [49, -7], [56, 0], [100, 0]];
const T_IDLE_X: readonly Stop[] = [[0, 0], [30, 0], [36, -3], [48, -3], [54, 3], [68, 3], [76, 0], [88, 0], [100, 0]];
const T_IDLE_Y: readonly Stop[] = [[0, 0], [30, 0], [36, 1.5], [48, 1.5], [54, 0], [68, 0], [76, -1.5], [88, -1.5], [100, 0]];
const T_LOOK_X: readonly Stop[] = [[0, 0], [10, 0], [24, 0], [34, -4], [46, -4], [56, 4], [68, 4], [80, 0], [90, 0], [100, 0]];
const T_LOOK_Y: readonly Stop[] = [[0, 0], [10, 3], [24, 3], [34, 1], [46, 1], [56, 1], [68, 1], [80, -2], [90, 0.5], [100, 0]];
const T_POP: readonly Stop[] = [[0, 1], [30, 1.22], [60, 0.95], [80, 1.03], [100, 1]];
const T_BLINK: readonly Stop[] = [[0, 0], [3, 1], [6, 0], [55, 0], [58, 1], [61, 0], [64, 1], [67, 0], [100, 0]];
const T_GLINT_FADE: readonly Stop[] = [[0, 0], [35, 1], [100, 0]];
const T_GLINT_SCALE: readonly Stop[] = [[0, 0], [35, 1.2], [100, 0.3]];
const T_GLINT_TURN: readonly Stop[] = [[0, 0], [35, 45], [100, 120]];
const T_SHADOW_FADE: readonly Stop[] = [[0, 0], [62, 0.9], [72, 1], [84, 0.55], [93, 0.8], [100, 0.75]];
const T_SHADOW_SX: readonly Stop[] = [[0, 0.3], [62, 1.12], [72, 1.25], [84, 0.88], [93, 1.03], [100, 1]];
const T_SHADOW_SY: readonly Stop[] = [[0, 0.6], [62, 1], [72, 0.85], [84, 0.9], [93, 1], [100, 1]];
const T_BLOOM_FADE: readonly Stop[] = [[0, 0], [40, 1], [100, 0.8]];
const T_BLOOM_SCALE: readonly Stop[] = [[0, 0.4], [40, 1.08], [100, 1]];
const T_GLOW_FADE: readonly Stop[] = [[0, 1], [50, 0.7], [100, 1]];
const T_GLOW_SCALE: readonly Stop[] = [[0, 1], [50, 1.06], [100, 1]];
const T_PAGE_FADE: readonly Stop[] = [[0, 0], [15, 1], [100, 0]];
const T_PAGE_SCALE: readonly Stop[] = [[0, 0.5], [40, 1], [100, 0.9]];
const T_WIGGLE: readonly Stop[] = [[0, 0], [20, -4], [45, 3], [70, -1.5], [100, 0]];
const T_BREATHE_X: readonly Stop[] = [[0, 1], [50, 1.012], [100, 1]];
const T_BREATHE_Y: readonly Stop[] = [[0, 1], [50, 1.028], [100, 1]];
const T_GLOSS_FADE: readonly Stop[] = [[0, 0], [15, 0.8], [85, 0.8], [100, 0]];
const T_GLOSS_X: readonly Stop[] = [[0, -90], [100, 90]];
const T_DOODLE_IN: readonly Stop[] = [[0, 0], [100, 1]];
const T_DOODLE_GROW: readonly Stop[] = [[0, 0.6], [100, 1]];
const T_DOODLE_Y: readonly Stop[] = [[0, 0], [50, -10], [100, 0]];
const T_BURST_FADE: readonly Stop[] = [[0, 0], [4, 0], [5, 0.9], [22, 0], [100, 0]];
const T_BURST_SCALE: readonly Stop[] = [[0, 0.5], [4, 0.5], [5, 0.7], [22, 2.4], [100, 2.4]];
const NODE_STOPS: readonly Stop[] = [[0, 0], [4, 0], [12, 1], [86, 1], [100, 0]];

const LETTERS = 'BoshPlus'.split('').map((ch, i) => ({
  ch,
  face: i < 4 ? '#2f5bff' : '#ffb400',
  edge: i < 4 ? '#1a37c9' : '#d98a00',
  rise: 950 + i * 55,
  wave: 1950 + i * 60,
}));

/** Speed streaks above Ollie as he falls: left, height, start. */
const STREAKS = [
  [MID - 19, 46, 220],
  [MID, 64, 260],
  [MID + 19, 40, 300],
] as const;
/** Impact lines either side of the book, each with its own drift track. */
const HITS = [-1, 1].flatMap((side) =>
  [-1, 0, 1].map((step) => ({ side, step, drift: [[0, 0], [30, 0], [100, side * 14]] as readonly Stop[] })),
);
/** Dust clouds rolling both ways from the book, then small gold specks thrown further. */
type Dust = { x: number; y: number; z: number; colour: string; shine: string | null; at: number; length: number; tx: readonly Stop[]; ty: readonly Stop[]; grow: readonly Stop[] };
const DUST: Dust[] = [
  ...[-1, 1].flatMap((side) =>
    Array.from({ length: 11 }, (_, i): Dust => {
      const z = 14 + (i % 4) * 6;
      const gold = i % 3 === 1;
      return {
        x: MID + side * (4 + i * 3) - z / 2,
        y: GROUND - 4 - z / 2 - (i % 2) * 4,
        z,
        colour: gold ? '#ffcb47' : '#d9d3f1',
        shine: gold ? '#fff1c2' : '#f6f4fe',
        at: 600 + i * 10,
        length: 750 + (i % 3) * 140,
        tx: [[0, 0], [100, side * (24 + i * 11)]],
        ty: [[0, 0], [100, -(2 + (i % 4) * 7)]],
        grow: [[0, 0.3], [100, 1.4 + (i % 3) * 0.3]],
      };
    }),
  ),
  ...[-1, 1].flatMap((side) =>
    Array.from({ length: 6 }, (_, i): Dust => ({
      x: MID - 2 + side * 6,
      y: GROUND - 8,
      z: 4 + (i % 2) * 2,
      colour: '#ffb400',
      shine: null,
      at: 610 + i * 15,
      length: 800,
      tx: [[0, 0], [100, side * (40 + i * 16)]],
      ty: [[0, 0], [100, -(18 + (i % 3) * 16)]],
      grow: [[0, 0.3], [100, 1]],
    })),
  ),
];
/** Sparks that fly up in arcs: side, size, colour, mid-point (x, y), end (x, y). */
const SPARKS = (
  [
    [-1, 8, '#ffc93c', 40, -70, 64, -40],
    [1, 8, '#ffc93c', 46, -78, 70, -44],
    [-1, 7, '#ff7aa8', 70, -52, 102, -10],
    [1, 7, '#26c6da', 78, -56, 110, -12],
    [-1, 6, '#7c4dff', 22, -92, 34, -70],
    [1, 6, '#ffc93c', 18, -96, 30, -76],
    [-1, 9, '#ffc93c', 96, -34, 128, 8],
    [1, 9, '#ff7aa8', 92, -38, 124, 6],
  ] as const
).map(([side, z, colour, mx, my, dx, dy], i) => ({
  z,
  colour,
  at: 600 + (i % 4) * 20,
  tx: [[0, 0], [45, side * mx], [100, side * dx]] as readonly Stop[],
  ty: [[0, 0], [45, my], [100, dy]] as readonly Stop[],
}));
/** Sparkles round Ollie: left, top, size, colour, loop length, first start. */
const STARS = [
  [-31, 20, 18, '#ffc93c', 2400, 1200],
  [155, 0, 14, '#ff7aa8', 2800, 1400],
  [159, 110, 16, '#26c6da', 2200, 1700],
  [-37, 122, 12, '#7c4dff', 3000, 2000],
] as const;
/** Note pages thrown out of the book on landing: mid-point (x, y), end (x, y), turn at mid and end, start. */
const PAGES = (
  [
    [-92, -70, -128, -8, -40, -130, 620],
    [88, -84, 124, -20, 32, 115, 660],
    [-58, -150, -76, -96, 14, -70, 700],
  ] as const
).map(([mx, my, dx, dy, r1, r2, at]) => ({
  at,
  x: [[0, 0], [40, mx], [100, dx]] as readonly Stop[],
  y: [[0, 0], [40, my], [100, dy]] as readonly Stop[],
  turn: [[0, 0], [40, r1], [100, r2]] as readonly Stop[],
}));
/** Faint study doodles at the edges (place as a share of the screen): pencil, atom, A+, bulb, x squared. */
const DOODLES = (
  [
    [0.108, 0.175, 'M4 20 L5 15 L16 4 L20 8 L9 19 Z M14 6 L18 10', 4400, -8, 1100],
    [0.826, 0.206, 'M12 12 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 M3 12 a9 3.5 0 1 0 18 0 a9 3.5 0 1 0 -18 0 M7.5 4.2 a9 3.5 60 1 0 9 15.6 a9 3.5 60 1 0 -9 -15.6', 5000, 10, 1250],
    [0.087, 0.685, 'M3 20 L8 5 L13 20 M5 15 L11 15 M16 10 L22 10 M19 7 L19 13', 4700, 7, 1400],
    [0.841, 0.664, 'M9 18 L15 18 M10 21 L14 21 M12 3 a6 6 0 0 0 -3.5 10.9 L9 16 L15 16 L15.5 13.9 A6 6 0 0 0 12 3 Z', 5300, -9, 1550],
    [0.769, 0.085, 'M3 8 L11 18 M11 8 L3 18 M14 7 Q 16 4 18 6 Q 19 8 14 11 L19 11', 4200, 6, 1700],
  ] as const
).map(([x, y, d, length, turn, at]) => ({ x, y, d, length, at, turn: [[0, 0], [50, turn], [100, 0]] as readonly Stop[] }));
const AnimatedPath = Animated.createAnimatedComponent(Path);
const STAR_PATH = 'M10 0 L12.4 7.6 L20 10 L12.4 12.4 L10 20 L7.6 12.4 L0 10 L7.6 7.6 Z';
const NODE_OFF = '#e8e5fb';
const NODE_OFF_EDGE = '#cfcaf0';
const NODE_ON = '#3d5afe';
const NODE_ON_EDGE = '#2337b8';

export function SplashHandoff({ fontsReady, appReady }: { fontsReady: boolean; appReady: boolean }) {
  const calm = useReducedMotion();
  const t = useT();
  const lead = t('splash.tagline1').split(' ');
  const strong = t('splash.tagline2').split(' ');
  const { width, height } = useWindowDimensions();
  const clock = useSharedValue(0);
  const out = useSharedValue(0);
  const shownAt = useRef<number | null>(null);
  const owlRef = useRef<HostInstance>(null);
  const [centre, setCentre] = useState({ x: width / 2, y: height * 0.42 });
  const [strongWidth, setStrongWidth] = useState(0);
  const [waitedEnough, setWaitedEnough] = useState(false);
  const [started, setStarted] = useState(false);
  const [landingOver, setLandingOver] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!fontsReady) return;
    const id = setTimeout(() => setWaitedEnough(true), WAIT_FOR_APP);
    return () => clearTimeout(id);
  }, [fontsReady]);

  // The intro starts once the fonts are in and the app underneath has been built (or the short wait is over); the screen is
  // plain white until then, like the native splash, so nothing jumps. The clock then waits two more frames so the first
  // frame is really on screen: starting it while things are still being drawn would skip part of the drop.
  useEffect(() => {
    if (!fontsReady || started || !(appReady || waitedEnough)) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        shownAt.current = Date.now();
        clock.set(calm ? CALM_FRAME : withTiming(CLOCK_END, { duration: CLOCK_END, easing: Easing.linear }));
        setStarted(true);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [fontsReady, appReady, waitedEnough, calm, clock, started]);

  // The landing effects are removed once they have played, so they cost nothing for the rest of the splash.
  useEffect(() => {
    if (!started || calm) return;
    const id = setTimeout(() => setLandingOver(true), LANDING_OVER);
    return () => clearTimeout(id);
  }, [started, calm]);

  useEffect(() => () => cancelAnimation(clock), [clock]);

  // Leaves once the app is ready, but never before the intro has played to the tagline.
  useEffect(() => {
    if (!started || !appReady || leaving) return;
    const min = calm ? CALM_MIN_ON_SCREEN : MIN_ON_SCREEN;
    const wait = Math.max(0, min - (Date.now() - (shownAt.current ?? Date.now())));
    const id = setTimeout(() => setLeaving(true), wait);
    return () => clearTimeout(id);
  }, [started, appReady, leaving, calm]);

  useEffect(() => {
    if (!leaving) return;
    const ms = calm ? CALM_EXIT_MS : EXIT_MS;
    out.set(withTiming(1, { duration: ms, easing: Easing.linear }));
    const id = setTimeout(() => {
      cancelAnimation(clock);
      setDone(true);
    }, ms + 50);
    return () => clearTimeout(id);
  }, [leaving, calm, out, clock]);

  // The opening is a white sheet with a round hole in it that grows from Ollie until it passes the farthest corner.
  const reach = Math.hypot(Math.max(centre.x, width - centre.x), Math.max(centre.y, height - centre.y)) + 8;
  const hole = useAnimatedProps(() => {
    const r = Math.max(0.01, opening(out.get()) * reach);
    const { x, y } = centre;
    return { d: `M0 0H${width}V${height}H0Z M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z` };
  });
  const content = useAnimatedStyle(() => ({ opacity: calm ? 1 : 1 - Math.min(1, out.get() * 4) }));
  const whole = useAnimatedStyle(() => ({ opacity: calm ? 1 - out.get() : 1 }));

  if (done) return null;

  const showRing = leaving && !calm;
  return (
    <Animated.View pointerEvents={leaving ? 'none' : 'auto'} accessible accessibilityRole="image" accessibilityLabel={t('splash.a11y')} style={[StyleSheet.absoluteFill, whole]}>
      {showRing ? (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <AnimatedPath fill="#ffffff" fillRule="evenodd" animatedProps={hole} />
        </Svg>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.white]} />
      )}
      {fontsReady ? (
        <View testID="splash-stage" style={[StyleSheet.absoluteFill, started ? null : styles.waiting]}>
          <Animated.View style={[StyleSheet.absoluteFill, content]}>
            {DOODLES.map((g, i) => (
              <Anim key={`doodle${i}`} clock={clock} at={g.at} length={600} curve={EASE.out} tracks={{ opacity: T_DOODLE_IN, scale: T_DOODLE_GROW }} style={[styles.doodle, { left: g.x * width, top: g.y * height }]}>
                <Anim clock={clock} at={g.at} length={g.length} curve={EASE.inOut} repeat tracks={{ y: T_DOODLE_Y, rotate: g.turn }}>
                  <Svg width={26} height={26} viewBox="0 0 24 24">
                    <Path d={g.d} fill="none" stroke="#dcd8fb" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </Anim>
              </Anim>
            ))}
            <View style={styles.column}>
              {/* The screen jolts when he lands. */}
              <Anim clock={clock} at={IMPACT} length={320} curve={EASE.out} tracks={{ y: T_SHAKE }} style={styles.group}>
                <View
                  ref={owlRef}
                  style={styles.owlBox}
                  onLayout={() =>
                    owlRef.current?.measureInWindow((x: number, y: number, w: number) => {
                      if (w > 0) setCentre({ x: x + W / 2, y: y + H / 2 });
                    })
                  }
                >
                  {/* A soft glow blooms behind him as he lands, then keeps breathing. */}
                  <Anim clock={clock} at={IMPACT} length={700} curve={EASE.out} tracks={{ opacity: T_BLOOM_FADE, scale: T_BLOOM_SCALE }} style={styles.glow}>
                    <Anim clock={clock} at={1400} length={2600} curve={EASE.inOut} repeat tracks={{ opacity: T_GLOW_FADE, scale: T_GLOW_SCALE }} style={StyleSheet.absoluteFill}>
                      <Svg width={GLOW} height={GLOW}>
                        <Defs>
                          <RadialGradient id="splashGlow" cx="50%" cy="50%" r="50%">
                            <GradientStop offset="0" stopColor="#eceeff" stopOpacity={1} />
                            <GradientStop offset="0.64" stopColor="#f4f5ff" stopOpacity={1} />
                            <GradientStop offset="1" stopColor="#ffffff" stopOpacity={0} />
                          </RadialGradient>
                        </Defs>
                        <Ellipse cx={GLOW / 2} cy={GLOW / 2} rx={GLOW / 2} ry={GLOW / 2} fill="url(#splashGlow)" />
                      </Svg>
                    </Anim>
                  </Anim>
                  {/* His shadow on the ground grows as he falls and squashes when he lands. */}
                  <Anim clock={clock} at={150} length={750} curve={drop} tracks={{ opacity: T_SHADOW_FADE, scaleX: T_SHADOW_SX, scaleY: T_SHADOW_SY }} style={styles.shadow}>
                    <Svg width={110} height={14}>
                      <Defs>
                        <RadialGradient id="splashShadow" cx="50%" cy="50%" rx="50%" ry="50%">
                          <GradientStop offset="0" stopColor="#3d5afe" stopOpacity={0.2} />
                          <GradientStop offset="1" stopColor="#3d5afe" stopOpacity={0} />
                        </RadialGradient>
                      </Defs>
                      <Ellipse cx={55} cy={7} rx={55} ry={7} fill="url(#splashShadow)" />
                    </Svg>
                  </Anim>
                  {landingOver || calm ? null : <Landing clock={clock} />}
                  <Anim clock={clock} at={150} length={750} curve={drop} tracks={{ y: T_DROP_Y, scaleX: T_DROP_SX, scaleY: T_DROP_SY }} style={styles.owl}>
                    {/* Breathes gently once he has settled, after a little shake-off wiggle. */}
                    <Anim clock={clock} at={2500} length={2800} curve={EASE.inOut} repeat tracks={{ scaleX: T_BREATHE_X, scaleY: T_BREATHE_Y }} style={styles.owlInner}>
                      <Anim clock={clock} at={1000} length={500} curve={EASE.out} tracks={{ rotate: T_WIGGLE }} style={styles.owlInner}>
                        <Image source={pics.owl} style={styles.layer} fadeDuration={0} />
                        <Eye clock={clock} source={pics.irisLeft} left={36.3} top={54.4} size={24.9} glint={17} />
                        <Eye clock={clock} source={pics.irisRight} left={74.1} top={54.1} size={25.4} glint={18} />
                        <Anim clock={clock} at={650} length={1300} curve={EASE.out} tracks={{ rotate: T_TASSEL }} style={[styles.layer, styles.tassel]}>
                          <Image source={pics.tassel} style={styles.fill} fadeDuration={0} />
                        </Anim>
                        <Image source={pics.book} style={styles.layer} fadeDuration={0} />
                      </Anim>
                    </Anim>
                  </Anim>
                  {landingOver || calm ? null : <Pages clock={clock} />}
                  {STARS.map(([x, y, s, colour, length, at], i) => (
                    <Anim key={`star${i}`} clock={clock} at={at} length={length} curve={EASE.inOut} repeat tracks={{ opacity: T_STAR, scale: T_STAR, rotate: T_STAR_TURN }} style={{ position: 'absolute', left: x, top: y, width: s, height: s }}>
                      <Svg width={s} height={s} viewBox="0 0 20 20">
                        <Path d={STAR_PATH} fill={colour} />
                      </Svg>
                    </Anim>
                  ))}
                </View>

                <View style={styles.name}>
                  {LETTERS.map((l, i) => (
                    <Anim key={i} clock={clock} at={l.wave} length={500} curve={EASE.inOut} tracks={{ y: T_WAVE }}>
                      <Anim clock={clock} at={l.rise} length={450} curve={spring} tracks={{ opacity: T_RISE_FADE, y: T_RISE_Y, scale: T_RISE_SCALE, rotate: T_RISE_TURN }}>
                        <Letter ch={l.ch} face={l.face} edge={l.edge} />
                      </Anim>
                    </Anim>
                  ))}
                  {/* A shine sweeps across the name (white on the white page, so it only shows over the letters). */}
                  <Anim clock={clock} at={2150} length={600} curve={EASE.inOut} tracks={{ opacity: T_GLOSS_FADE, x: T_GLOSS_X }} style={styles.gloss}>
                    <Svg width={24} height={56} style={styles.glossBar}>
                      <Defs>
                        <LinearGradient id="splashGloss" x1="0" y1="0" x2="1" y2="0">
                          <GradientStop offset="0" stopColor="#ffffff" stopOpacity={0} />
                          <GradientStop offset="0.5" stopColor="#ffffff" stopOpacity={0.85} />
                          <GradientStop offset="1" stopColor="#ffffff" stopOpacity={0} />
                        </LinearGradient>
                      </Defs>
                      <Rect x={0} y={0} width={24} height={56} fill="url(#splashGloss)" />
                    </Svg>
                  </Anim>
                </View>

                <View style={styles.taglineRow}>
                  <Anim clock={clock} at={1900} length={350} curve={EASE.out} tracks={{ scaleX: T_GROW }} style={[styles.rule, styles.ruleLeft]} />
                  <View style={styles.words}>
                    {lead.map((word, i) => (
                      <Anim key={i} clock={clock} at={1450 + i * 80} length={400} curve={spring} tracks={{ opacity: T_WORD_FADE, y: T_WORD_Y }}>
                        <Text style={styles.word} maxFontSizeMultiplier={1.2}>
                          {word}
                        </Text>
                      </Anim>
                    ))}
                    <View style={styles.words} onLayout={(e) => setStrongWidth(e.nativeEvent.layout.width)}>
                      {strong.map((word, i) => (
                        <Anim key={i} clock={clock} at={1450 + (lead.length + i) * 80} length={400} curve={spring} tracks={{ opacity: T_WORD_FADE, y: T_WORD_Y }}>
                          <Text style={styles.wordStrong} maxFontSizeMultiplier={1.2}>
                            {word}
                          </Text>
                        </Anim>
                      ))}
                      {strongWidth > 0 ? <Swoosh clock={clock} width={strongWidth} /> : null}
                    </View>
                  </View>
                  <Anim clock={clock} at={1900} length={350} curve={EASE.out} tracks={{ scaleX: T_GROW }} style={[styles.rule, styles.ruleRight]} />
                </View>
              </Anim>
            </View>

            <Anim clock={clock} at={1900} length={400} curve={EASE.out} tracks={{ opacity: T_GROW }} style={styles.loading}>
              <View style={styles.path}>
                <View style={styles.pathLine} />
                {[0, 1, 2, 3, 4].map((i) => (
                  <Node key={i} clock={clock} index={i} />
                ))}
                <Anim clock={clock} at={2100} length={2500} repeat tracks={{ opacity: T_HOP_FADE, x: T_HOP_X, y: T_HOP_Y }} style={styles.hopper}>
                  <Image source={pics.owl} style={styles.fill} fadeDuration={0} />
                </Anim>
              </View>
              <Text style={styles.loadingText} maxFontSizeMultiplier={1.2}>
                {t('splash.loading')}
              </Text>
            </Anim>
          </Animated.View>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** Everything that happens as Ollie hits the ground. Removed once it has all played out, so it costs nothing after. */
function Landing({ clock }: { clock: SharedValue<number> }) {
  return (
    <>
      {STREAKS.map(([x, h, at], i) => (
        <Anim key={`streak${i}`} clock={clock} at={at} length={420} curve={easeIn} tracks={{ opacity: T_STREAK_FADE, y: T_STREAK_Y, scaleY: T_STREAK_SY }} style={[styles.streak, { left: x - 1.5, top: -80, height: h }]} />
      ))}
      <Anim clock={clock} at={IMPACT} length={600} curve={EASE.out} tracks={{ opacity: T_RING_FADE, scale: T_RING_SCALE }} style={styles.ring}>
        <Svg width={144} height={22}>
          <Ellipse cx={72} cy={11} rx={71} ry={10} stroke="#c9ceff" strokeWidth={2} fill="none" />
        </Svg>
      </Anim>
      {HITS.map(({ side, step, drift }, i) => (
        <View key={`hit${i}`} style={[styles.hitSlot, { left: MID + side * 84 - 9, top: GROUND - 10 - step * 10, transform: [{ rotate: `${side * step * 22}deg` }] }]}>
          <Anim clock={clock} at={IMPACT} length={380} curve={EASE.out} tracks={{ opacity: T_HIT_FADE, x: drift, scaleX: T_HIT_SX }} style={[styles.hit, side < 0 ? styles.fromRight : styles.fromLeft]} />
        </View>
      ))}
      {DUST.map((d, i) => (
        <Anim key={`dust${i}`} clock={clock} at={d.at} length={d.length} curve={puff} tracks={{ opacity: T_DUST_FADE, x: d.tx, y: d.ty, scale: d.grow }} style={{ position: 'absolute', left: d.x, top: d.y, width: d.z, height: d.z, borderRadius: d.z / 2, backgroundColor: d.colour }}>
          {d.shine ? <View style={[styles.dustShine, { backgroundColor: d.shine, borderRadius: d.z / 4 }]} /> : null}
        </Anim>
      ))}
      {SPARKS.map((s, i) => (
        <Anim key={`spark${i}`} clock={clock} at={s.at} length={800} curve={fling} tracks={{ opacity: T_SPARK_FADE, x: s.tx, y: s.ty, scale: T_SPARK_SCALE, rotate: T_SPARK_TURN }} style={{ position: 'absolute', left: MID - s.z / 2, top: GROUND - 18, width: s.z, height: s.z }}>
          <Svg width={s.z} height={s.z} viewBox="0 0 20 20">
            <Path d={STAR_PATH} fill={s.colour} />
          </Svg>
        </Anim>
      ))}
    </>
  );
}

/** Three note pages fly out of the book as he lands and flutter away. Removed with the other landing effects. */
function Pages({ clock }: { clock: SharedValue<number> }) {
  return (
    <>
      {PAGES.map((pg, i) => (
        <Anim key={`page${i}`} clock={clock} at={pg.at} length={1300} curve={fling} tracks={{ opacity: T_PAGE_FADE, x: pg.x, y: pg.y, rotate: pg.turn, scale: T_PAGE_SCALE }} style={styles.page}>
          <View style={styles.pageLine} />
          <View style={styles.pageLine} />
          <View style={[styles.pageLine, styles.pageLineGold]} />
        </Anim>
      ))}
    </>
  );
}

/** A gold swoosh that draws itself under the second half of the tagline. */
function Swoosh({ clock, width }: { clock: SharedValue<number>; width: number }) {
  const long = width + 20;
  const line = useAnimatedProps(() => ({ strokeDashoffset: long * (1 - kf(clock.get() - 2000, 450, T_GROW, EASE.out)) }));
  return (
    <Svg width={width} height={8} style={styles.swoosh} pointerEvents="none">
      <AnimatedPath d={`M2 6 Q ${width * 0.26} 2 ${width * 0.5} 5 T ${width - 2} 4`} fill="none" stroke="#ffc93c" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={[long, long]} animatedProps={line} />
    </Svg>
  );
}

/** One eye: pops wide at the landing, looks around, then keeps glancing; a lid blinks over it and a sparkle flashes once. */
function Eye({ clock, source, left, top, size, glint }: { clock: SharedValue<number>; source: ImageSourcePropType; left: number; top: number; size: number; glint: number }) {
  return (
    <View style={{ position: 'absolute', left, top, width: size, height: size }}>
      <Anim clock={clock} at={2400} length={4000} curve={EASE.inOut} repeat tracks={{ x: T_IDLE_X, y: T_IDLE_Y }} style={StyleSheet.absoluteFill}>
        <Anim clock={clock} at={950} length={1300} curve={EASE.inOut} tracks={{ x: T_LOOK_X, y: T_LOOK_Y }} style={StyleSheet.absoluteFill}>
          <Anim clock={clock} at={600} length={500} curve={EASE.out} tracks={{ scale: T_POP }} style={StyleSheet.absoluteFill}>
            <Image source={source} style={styles.fill} fadeDuration={0} />
          </Anim>
        </Anim>
      </Anim>
      <View style={[styles.lidHole, { borderRadius: (size + 2) / 2 }]}>
        <Anim clock={clock} at={700} length={3600} curve={EASE.inOut} repeat tracks={{ scaleY: T_BLINK }} style={[styles.lid, { borderBottomLeftRadius: size / 2, borderBottomRightRadius: size / 2 }]} />
      </View>
      <Anim clock={clock} at={2050} length={600} curve={EASE.out} tracks={{ opacity: T_GLINT_FADE, scale: T_GLINT_SCALE, rotate: T_GLINT_TURN }} style={{ position: 'absolute', left: glint, top: -3, width: 8, height: 8 }}>
        <Svg width={8} height={8} viewBox="0 0 20 20">
          <Path d={STAR_PATH} fill="#ffc93c" />
        </Svg>
      </Anim>
    </View>
  );
}

/** One letter of the name in the app's rounded font, on a slim edge in its darker shade (the app's pressed-button look). */
function Letter({ ch, face, edge }: { ch: string; face: string; edge: string }) {
  return (
    <View>
      <Text style={[styles.letter, styles.letterBack, { color: edge, top: 2.5 }]} allowFontScaling={false}>
        {ch}
      </Text>
      <Text style={[styles.letter, { color: face }]} allowFontScaling={false}>
        {ch}
      </Text>
    </View>
  );
}

function Node({ clock, index }: { clock: SharedValue<number>; index: number }) {
  const at = 2100 + index * 350;
  const face = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(kf(local(clock.get(), at, 2500, true), 2500, NODE_STOPS), [0, 1], [NODE_OFF, NODE_ON]) }));
  const lip = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(kf(local(clock.get(), at, 2500, true), 2500, NODE_STOPS), [0, 1], [NODE_OFF_EDGE, NODE_ON_EDGE]) }));
  const left = index * 18;
  return (
    <>
      {/* A small ring bursts out as the dot lights up. */}
      <Anim clock={clock} at={at} length={2500} repeat tracks={{ opacity: T_BURST_FADE, scale: T_BURST_SCALE }} style={[styles.burst, { left }]} />
      <Animated.View style={[styles.node, { left, top: 2 }, lip]} />
      <Animated.View style={[styles.node, { left, top: 0 }, face]} />
    </>
  );
}

const styles = StyleSheet.create({
  white: { backgroundColor: '#ffffff' },
  // Drawn (so it is ready the moment the clock starts) but not seen while the splash waits for the app.
  waiting: { opacity: 0 },
  // Ollie, the name and the tagline sit together in the middle of the phone; the loading path sits near the bottom.
  column: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 30 },
  group: { alignItems: 'center' },
  owlBox: { width: W, height: H },
  owl: { position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: 'bottom' } as ViewStyle,
  owlInner: { position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: 'bottom' } as ViewStyle,
  layer: { position: 'absolute', left: 0, top: 0, width: W, height: H },
  glow: { position: 'absolute', left: MID - GLOW / 2, top: H / 2 - GLOW / 2, width: GLOW, height: GLOW },
  shadow: { position: 'absolute', left: MID - 55, top: GROUND - 8, width: 110, height: 14 },
  page: { position: 'absolute', left: MID - 9, top: GROUND - 34, width: 18, height: 23, borderRadius: 3, borderWidth: 2, borderColor: '#a9b4ff', backgroundColor: '#ffffff', paddingTop: 4, paddingHorizontal: 2, gap: 3 },
  pageLine: { height: 2, borderRadius: 1, backgroundColor: '#8f9cff' },
  pageLineGold: { width: '60%', backgroundColor: '#ffb400' },
  doodle: { position: 'absolute', width: 26, height: 26 },
  gloss: { position: 'absolute', left: '50%', marginLeft: -12, top: -4, width: 24, height: 56 },
  glossBar: { transform: [{ skewX: '-20deg' }] },
  swoosh: { position: 'absolute', left: 0, bottom: -7 },
  burst: { position: 'absolute', top: 0, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: '#3d5afe' },
  tassel: { transformOrigin: '89.4% 28.4%' } as ViewStyle,
  fill: { width: '100%', height: '100%' },
  streak: { position: 'absolute', width: 3, borderRadius: 2, backgroundColor: '#d6d9ff' },
  ring: { position: 'absolute', left: MID - 72, top: GROUND - 14, width: 144, height: 22 },
  hitSlot: { position: 'absolute', width: 18, height: 4 },
  hit: { width: 18, height: 4, borderRadius: 2, backgroundColor: '#c9ceff' },
  fromRight: { transformOrigin: 'right' } as ViewStyle,
  fromLeft: { transformOrigin: 'left' } as ViewStyle,
  dustShine: { position: 'absolute', left: '15%', top: '15%', width: '45%', height: '45%', opacity: 0.85 },
  lidHole: { position: 'absolute', left: -1, top: -1, right: -1, bottom: -1, overflow: 'hidden' },
  lid: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#2a50e0', borderBottomWidth: 2, borderColor: '#10268a', transformOrigin: 'top' } as ViewStyle,
  name: { flexDirection: 'row', marginTop: 8 },
  letter: { fontFamily: 'NunitoSans_900Black', fontSize: 38, lineHeight: 48, letterSpacing: -0.6 },
  letterBack: { position: 'absolute', left: 0 },
  taglineRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  rule: { width: 16, height: 2, borderRadius: 1, backgroundColor: '#ffc93c' },
  ruleLeft: { transformOrigin: 'right' } as ViewStyle,
  ruleRight: { transformOrigin: 'left' } as ViewStyle,
  words: { flexDirection: 'row', gap: 4 },
  word: { fontFamily: 'NunitoSans_800ExtraBold', fontSize: 13, lineHeight: 18, letterSpacing: 0.2, color: '#45465c' },
  wordStrong: { fontFamily: 'NunitoSans_900Black', fontSize: 13, lineHeight: 18, letterSpacing: 0.2, color: '#183ce6' },
  loading: { position: 'absolute', left: 0, right: 0, bottom: 72, alignItems: 'center' },
  path: { width: 80, height: 10 },
  pathLine: { position: 'absolute', left: 4, right: 4, top: 4, height: 2, borderRadius: 1, backgroundColor: '#ebe8fb' },
  node: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  hopper: { position: 'absolute', left: -3, top: -16, width: 14, height: 16 },
  loadingText: { marginTop: 6, fontFamily: 'NunitoSans_800ExtraBold', fontSize: 9, lineHeight: 12, letterSpacing: 1, textTransform: 'uppercase', color: '#183ce6' },
});
