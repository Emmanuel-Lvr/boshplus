import { useEffect, useRef, useState } from 'react';
import { PanResponder, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { kp } from '@/components/kit';
import { formatNumber } from '@/studytools/math/format';
import { niceStep } from '@/studytools/graph/plot';
import { isDark } from '@/theme';

import { Stage, toolInk } from './ToolKit';

const HEIGHT = 320;
const DW = 358;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedG = Animated.createAnimatedComponent(G);

export interface StageProps {
  value: number;
  /** The value in the other unit. It is a straight line for every quantity, temperature included. */
  convert: (v: number) => number;
  num: (text: string) => string;
  label: string;
  /** Changes when the units change: the scene plays again. */
  scene: string;
}

/** The first "round" number at or above v: the top of a scale. */
const roundUp = (v: number): number => {
  if (!(v > 0)) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(v)));
  const k = [1, 2, 4, 6, 8, 10].find((x) => x * power >= v * 0.999999) ?? 10;
  return k * power;
};
/** A number short enough to stand on a scale, or nothing. */
const mark = (v: number, num: (t: string) => string): string => {
  const text = num(formatNumber(Number(v.toPrecision(3)), 6)).replace('-', '−');
  return text.length > 6 ? '' : text;
};

/* ------------------------------------------------------------------------------------------------ volume: two jugs */

const JUG = 'M12 8L20 148Q21 158 31 158H89Q99 158 100 148L108 8';
/** Water height at the bottom and for one mark. */
const FLOOR = 150;
const NOTCH = 31;

/** The surface of the water, flat even while the jug leans: a big box turned back by the angle of the jug. */
function water(y: number, tilt: number): string {
  'worklet';
  const a = (-tilt * Math.PI) / 180;
  const at = (x: number, z: number) => {
    const dx = x - 60;
    const dz = z - 90;
    return `${(60 + dx * Math.cos(a) - dz * Math.sin(a)).toFixed(1)} ${(90 + dx * Math.sin(a) + dz * Math.cos(a)).toFixed(1)}`;
  };
  return `M${at(-140, y)}L${at(260, y)}L${at(260, y + 400)}L${at(-140, y + 400)}Z`;
}

function Jug({ side, marks, level, tilt }: { side: 0 | 1; marks: string[]; level: SharedValue<number>; tilt: SharedValue<number> }) {
  const c = toolInk();
  const ink = isDark() ? '#ffffff' : '#0b2b52';
  const fill = useAnimatedProps(() => ({ d: water(level.value, tilt.value) }));
  const top = useAnimatedProps(() => ({ d: water(level.value, tilt.value).replace(/L(\S+ \S+)L.*$/, 'L$1') }));
  return (
    <Svg width={160} height={172} viewBox="-22 -8 160 172">
      <Defs>
        <ClipPath id={`jug${side}`}>
          <Path d={`${JUG}Z`} />
        </ClipPath>
      </Defs>
      <Path d={side === 0 ? 'M15 40C-14 38-12 112 20 112' : 'M105 40c29-2 27 72-5 72'} fill="none" stroke={c.glass} strokeWidth={8} />
      <Path d={`${JUG}Z`} fill={c.glassFill} />
      <G clipPath={`url(#jug${side})`}>
        <AnimatedPath animatedProps={fill} fill="#38a3f5" />
        <AnimatedPath animatedProps={top} fill="none" stroke="#8fd0ff" strokeWidth={6} />
      </G>
      {marks.map((m, i) => (
        <G key={i}>
          <Path d={`M60 ${FLOOR - NOTCH * (i + 1)}h${i % 2 ? 16 : 22}`} stroke={c.glass} strokeWidth={2.5} strokeLinecap="round" />
          <SvgText x={54} y={FLOOR + 5 - NOTCH * (i + 1)} textAnchor="end" fontSize={m.length > 5 ? 11 : 13} fontWeight="900" fill={ink}>
            {m}
          </SvgText>
        </G>
      ))}
      <Path d={JUG} fill="none" stroke={c.glass} strokeWidth={4.5} strokeLinejoin="round" />
      <Path d={side === 0 ? 'M12 8h92l14-7' : 'M108 8H16L2 1'} fill="none" stroke={c.glass} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const smooth = (a: number) => {
  'worklet';
  return a * a * (3 - 2 * a);
};

/** One jug poured into the other. The water stands at the same height in both: it is the same amount. */
export function Jugs({ value, convert, num, label, scene }: StageProps) {
  const calm = useReducedMotion();
  const { width } = useWindowDimensions();
  const scale = Math.min(1.15, (Math.min(width, 640) - 32) / DW);
  const max = roundUp(value);
  const full = Math.max(0, Math.min(1, value / max)) * NOTCH * 4;
  const height = useSharedValue(full);
  const k = useSharedValue(calm ? 1 : 0);
  const zero = useSharedValue(0);
  useEffect(() => {
    height.value = calm ? full : withTiming(full, { duration: 350 });
  }, [calm, full, height]);
  useEffect(() => {
    if (calm) return;
    k.value = 0;
    k.value = withDelay(500, withTiming(1, { duration: 2600, easing: Easing.linear }));
  }, [calm, k, scene]);

  // 0–22 % the jug leans, 22–78 % the water runs, 78–100 % it stands up again.
  const lean = useSharedValue(0);
  const tilt = useAnimatedStyle(() => {
    const up = smooth(Math.min(1, k.value / 0.22)) - smooth(Math.max(0, Math.min(1, (k.value - 0.78) / 0.22)));
    lean.value = 66 * up;
    return { transform: [{ translateX: 136 * up }, { translateY: -68 * up }, { rotate: `${66 * up}deg` }] };
  });
  const left = useSharedValue(FLOOR - (calm ? -400 : full));
  const right = useSharedValue(calm ? FLOOR - full : 400);
  const run = useAnimatedStyle(() => {
    const d = Math.max(0, Math.min(1, (k.value - 0.22) / 0.56));
    const stay = 1 - d;
    left.value = d >= 1 ? 400 : FLOOR - height.value * stay - (lean.value / 66) * (26 - 40 * (1 - stay));
    right.value = d <= 0 ? 400 : FLOOR - height.value * d;
    const on = d > 0 && d < 1 && height.value > 1;
    return { opacity: on ? 1 : 0, height: Math.max(0, 160 + right.value - 104) };
  });
  const marks = [1, 2, 3, 4].map((i) => (max * i) / 4);
  return (
    <Stage height={HEIGHT}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ position: 'absolute', left: '50%', bottom: 0, width: DW, height: HEIGHT, marginLeft: -DW / 2, transform: [{ scale }], transformOrigin: 'bottom' }}>
        <View style={{ position: 'absolute', left: 212 - 22, top: 160 - 8 }}>
          <Jug side={1} marks={marks.map((m) => mark(convert(m), num))} level={right} tilt={zero} />
        </View>
        <Animated.View style={[{ position: 'absolute', left: 265.5, top: 104, width: 11, borderRadius: 6, backgroundColor: '#38a3f5' }, run]} />
        <Animated.View style={[{ position: 'absolute', left: 26 - 22, top: 160 - 8, width: 160, height: 172, transformOrigin: '130px 16px' }, tilt]}>
          <Jug side={0} marks={marks.map((m) => mark(m, num))} level={left} tilt={lean} />
        </Animated.View>
      </View>
    </Stage>
  );
}

/* ------------------------------------------------------------------------------------- temperature: two thermometers */

const TOP = 34;
const BOTTOM = 254;

/** Six marks that hold the value: 0–50 for 37, 0–500 for 300, −50–0 for −20. */
export function degreeMarks(value: number): number[] {
  const step = [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((x) => x >= 10 && value <= (Math.floor(Math.min(value, 0) / x) + 5) * x) ?? Math.pow(10, Math.ceil(Math.log10(Math.abs(value) || 1)));
  const low = Math.floor(Math.min(value, 0) / step) * step;
  return Array.from({ length: 6 }, (_, i) => low + i * step);
}

function Thermometer({ cx, side, marks, tip }: { cx: number; side: 1 | -1; marks: string[]; tip: SharedValue<number> }) {
  const c = toolInk();
  const col = useAnimatedProps(() => ({ y2: tip.value }));
  return (
    <G>
      <Path d={`M${cx - 15} ${TOP - 6}a15 15 0 0 1 30 0V${BOTTOM + 8}a27 27 0 1 1-30 0z`} fill={c.glassFill} stroke={c.glass} strokeWidth={4.5} />
      <Circle cx={cx} cy={BOTTOM + 29} r={18} fill="#e5383b" />
      <AnimatedLine x1={cx} y1={BOTTOM + 24} x2={cx} animatedProps={col} stroke="#e5383b" strokeWidth={13} strokeLinecap="round" />
      {marks.map((m, i) => {
        const y = BOTTOM - ((BOTTOM - TOP) * i) / 5;
        return (
          <G key={i}>
            <Path d={`M${cx + side * 22} ${y}h${side * 12}`} stroke={c.glass} strokeWidth={2.5} strokeLinecap="round" />
            <SvgText x={cx + side * 40} y={y + 5} textAnchor={side < 0 ? 'end' : 'start'} fontSize={15} fontWeight="900" fill={kp().sub}>
              {m}
            </SvgText>
          </G>
        );
      })}
    </G>
  );
}

/** The same warmth on two thermometers: the red stands at one height, only the numbers differ. */
export function Thermometers({ value, convert, num, label, scene }: StageProps) {
  const calm = useReducedMotion();
  const { width } = useWindowDimensions();
  const scale = Math.min(1.15, (Math.min(width, 640) - 32) / DW);
  const marks = degreeMarks(value);
  const goal = BOTTOM - (BOTTOM - TOP) * Math.max(0, Math.min(1, (value - marks[0]) / (marks[5] - marks[0])));
  const tip = useSharedValue(calm ? goal : BOTTOM);
  const seen = useRef('');
  useEffect(() => {
    if (calm) {
      tip.value = goal;
      return;
    }
    const first = seen.current !== scene;
    seen.current = scene;
    if (first) tip.value = BOTTOM;
    // Runs a little past the mark and settles, like a real one.
    const by = first ? 900 : 350;
    tip.value = withDelay(first ? 400 : 0, withSequence(withTiming(Math.max(TOP - 4, goal - 9), { duration: by, easing: Easing.out(Easing.cubic) }), withTiming(goal, { duration: 320, easing: Easing.inOut(Easing.quad) })));
  }, [calm, goal, scene, tip]);
  const dash = useAnimatedProps(() => ({ y1: tip.value, y2: tip.value }));
  return (
    <Stage height={HEIGHT}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ position: 'absolute', left: '50%', bottom: 0, width: DW, height: HEIGHT, marginLeft: -DW / 2, transform: [{ scale }], transformOrigin: 'bottom' }}>
        <Svg width={DW} height={HEIGHT}>
          <Thermometer cx={92} side={-1} marks={marks.map((m) => num(formatNumber(m, 6)).replace('-', '−'))} tip={tip} />
          <Thermometer cx={266} side={1} marks={marks.map((m) => num(formatNumber(Number(convert(m).toFixed(1)), 6)).replace('-', '−'))} tip={tip} />
          <AnimatedLine x1={112} x2={246} animatedProps={dash} stroke="#e5383b" strokeWidth={3} strokeDasharray="3 7" strokeLinecap="round" />
        </Svg>
      </View>
    </Stage>
  );
}

/* ---------------------------------------------------------------------------------------- everything else: two rulers */

const EDGE = 18;

/** Two rulers laid against each other. The red marker can be dragged along them. */
export function Rulers({ value, convert, num, label, scene, onSlide, onTouch }: StageProps & { onSlide: (v: number) => void; onTouch: (on: boolean) => void }) {
  const calm = useReducedMotion();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 640) - 32;
  const long = W - 8;
  const span = long - EDGE * 2;
  // The scale stays put while the marker moves inside it, and changes only when the value leaves it.
  const size = Math.abs(value);
  const [held, setHeld] = useState(() => roundUp(size * 1.3));
  let max = held;
  if (!(size <= held && size >= held * 0.04) && size > 0) {
    max = roundUp(size * 1.3);
    if (max !== held) setHeld(max);
  }
  const x = useSharedValue(calm ? (size / max) * span : 0);
  const dragging = useRef(false);
  const seen = useRef('');
  useEffect(() => {
    const goal = (Math.min(size, max) / max) * span;
    if (calm || dragging.current) {
      x.value = goal;
      return;
    }
    const first = seen.current !== scene;
    seen.current = scene;
    if (first) x.value = 0;
    x.value = withDelay(first ? 400 : 0, withTiming(goal, { duration: first ? 1500 : 350, easing: first ? Easing.out(Easing.back(1.2)) : Easing.out(Easing.quad) }));
  }, [calm, max, scene, size, span, x]);
  const live = useRef({ span, max, size, onSlide, onTouch });
  const start = useRef(0);
  useEffect(() => {
    live.current = { span, max, size, onSlide, onTouch };
  });
  // The refs are only read inside the touch handlers, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const stop = () => {
      dragging.current = false;
      live.current.onTouch(false);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        dragging.current = true;
        start.current = live.current.size;
        live.current.onTouch(true);
      },
      onPanResponderMove: (_e, g) => {
        const now = live.current;
        const v = Math.max(now.max * 0.05, Math.min(now.max, start.current + (g.dx / now.span) * now.max));
        // A hundred steps along the ruler: 9.8 cm, not 9.8127 cm.
        const step = niceStep(now.max, 100);
        now.onSlide(Number((Math.round(v / step) * step).toPrecision(6)));
      },
      onPanResponderRelease: stop,
      onPanResponderTerminate: stop,
    });
  });
  const marker = useAnimatedProps(() => ({ transform: [{ translateX: EDGE + 4 + x.value }] }) as never);
  const grab = useAnimatedStyle(() => ({ transform: [{ translateX: EDGE + 4 + x.value - 24 }] }));

  const other = Math.abs(convert(max));
  const lines = (top: number, big: number, y: number, down: 1 | -1, ink: string) => {
    const step = niceStep(top, 6);
    const small = big;
    const n = Math.floor(top / (step / small) + 1e-6);
    return Array.from({ length: n + 1 }, (_, i) => {
      const at = EDGE + 4 + ((i * step) / small / top) * span;
      const whole = i % small === 0;
      const text = whole ? mark((i / small) * step, num) : '';
      return (
        <G key={i}>
          <Path d={`M${at.toFixed(1)} ${y}v${down * (whole ? 26 : i % (small / 2) === 0 ? 18 : 12)}`} stroke={ink} strokeWidth={whole ? 2.5 : 1.8} />
          {text && at < W - 14 ? (
            <SvgText x={at} y={y + (down > 0 ? 46 : -36)} textAnchor="middle" fontSize={14} fontWeight="900" fill={ink}>
              {text}
            </SvgText>
          ) : null}
        </G>
      );
    });
  };
  return (
    <Stage height={HEIGHT}>
      <Svg width={W} height={HEIGHT} accessible accessibilityRole="image" accessibilityLabel={label}>
        <G transform="translate(0 32)">
          <Rect x={4} y={60} width={long} height={58} rx={8} fill="#FFD766" />
          <Rect x={4} y={126} width={long} height={58} rx={8} fill="#9ed0ff" />
          {lines(max, 10, 118, -1, '#4a3700')}
          {other > 0 && Number.isFinite(other) ? lines(other, 4, 126, 1, '#0b2b52') : null}
          <AnimatedG animatedProps={marker}>
            <Path d="M0 44V64M0 90V156M0 178V200" stroke="#c2183f" strokeWidth={4} strokeLinecap="round" />
            <Path d="M-13 22h26v14L0 48-13 36z" fill="#c2183f" />
            <Circle cx={0} cy={214} r={22} fill="#c2183f" />
            <Path d="M-8 207l-6 7 6 7M8 207l6 7-6 7" fill="none" stroke="#ffffff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </AnimatedG>
        </G>
      </Svg>
      <Animated.View {...pan.panHandlers} style={[{ position: 'absolute', left: 0, top: 40, width: 48, height: HEIGHT - 50 }, grab]} />
    </Stage>
  );
}
