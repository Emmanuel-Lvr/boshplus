import { StatusBar } from 'expo-status-bar';
import { memo, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useGlide } from '@/components/room/glide';

import { BULB, stageLook, type StageSize } from './look';

/** Every other bulb dims in turn, like the lights round a show's stage. Stands still under Reduce Motion. */
function Bulbs({ w, h, spots, turn, dark }: { w: number; h: number; spots: { x: number; y: number }[]; turn: 0 | 1; dark?: boolean }) {
  const calm = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (calm || dark) return;
    const step = { duration: 60, easing: Easing.linear };
    const hold = { duration: 640, easing: Easing.linear };
    const [a, b] = turn ? [0.35, 1] : [1, 0.35];
    o.value = withRepeat(withSequence(withTiming(a, step), withTiming(a, hold), withTiming(b, step), withTiming(b, hold)), -1, false);
  }, [calm, dark, o, turn]);
  const style = useAnimatedStyle(() => ({ opacity: dark ? 0.2 : o.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={w} height={h}>
        {spots.map((s, i) => (i % 2 === turn ? <Circle key={i} cx={s.x} cy={s.y} r={4} fill={BULB} /> : null))}
      </Svg>
    </Animated.View>
  );
}

/** The curtain's scalloped top edge with its string of bulbs. */
export const Valance = memo(function Valance({ size, dark }: { size: StageSize; dark?: boolean }) {
  const c = stageLook();
  const { w } = size;
  const base = size.y(84);
  const n = Math.max(6, Math.round(w / 65));
  const step = w / n;
  const h = Math.ceil(base + 30);
  const spots = useMemo(() => Array.from({ length: n * 2 + 1 }, (_, i) => ({ x: (i * step) / 2, y: base + (i % 2 ? 22 : 0) })), [base, n, step]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      <Svg width={w} height={h}>
        <Path d={`M0 0H${w}V${base}${`a${step / 2} 22 0 0 1 ${-step} 0`.repeat(n)}Z`} fill={c.fold} />
        <Path d={`M0 ${base - 7}H${w}`} stroke={c.trim} strokeWidth={3} />
      </Svg>
      <Bulbs w={w} h={h} spots={spots} turn={0} dark={dark} />
      <Bulbs w={w} h={h} spots={spots} turn={1} dark={dark} />
    </View>
  );
});

/** A beam of light from the top of the stage, swaying a few times and then resting. */
function Beam({ size, floor, x, turn }: { size: StageSize; floor: number; x: number; turn: 1 | -1 }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    const s = (to: number, ms: number) => withTiming(to, { duration: ms, easing: Easing.inOut(Easing.sin) });
    v.value = withSequence(s(-5 * turn, 1200), s(6 * turn, 2500), s(-5 * turn, 2500), s(0, 1500));
  }, [calm, turn, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value}deg` }] }));
  const w = 200 * size.k;
  const foot = size.h - floor + 20 * size.k;
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, left: size.x(x), width: w, height: size.h, transformOrigin: '50% 0%' }, style]}>
      <Svg width={w} height={size.h}>
        <Path d={`M${w * 0.47} ${size.y(60)}H${w * 0.53}L${w * 0.85} ${foot}H${w * 0.15}Z`} fill="#ffffff" opacity={0.1} />
      </Svg>
    </Animated.View>
  );
}

export interface StageProps {
  size: StageSize;
  /** The floor's height, in the design's points. */
  floor?: number;
  beams?: boolean;
  /** The curtains tied back at the sides. */
  sides?: boolean;
  valance?: boolean;
  /** The lights are out: no signal. */
  dark?: boolean;
  children?: ReactNode;
}

const Backdrop = memo(function Backdrop({ size, floor, sides }: { size: StageSize; floor: number; sides: boolean }) {
  const c = stageLook();
  const { w, h, k } = size;
  const f = h - floor;
  const stripes = Math.ceil(w / (70 * k)) + 1;
  const folds = (
    <>
      <Path d={`M0 0H46C40 ${h * 0.35} 44 ${h * 0.6} 18 ${f + 10}L0 ${f + 14}Z`} fill={c.curtain} />
      <Path d={`M14 0C14 ${h * 0.4} 14 ${h * 0.7} 5 ${f}M30 0C28 ${h * 0.4} 28 ${h * 0.6} 14 ${f}`} stroke={c.fold} strokeWidth={4} fill="none" />
    </>
  );
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      {Array.from({ length: stripes }, (_, i) => (
        <Rect key={i} x={size.x(60 + (i - Math.floor((stripes - 5) / 2)) * 70) - 13 * k} y={0} width={26 * k} height={h} fill={c.stripe} />
      ))}
      <Rect x={0} y={f} width={w} height={floor} fill={c.floor} />
      <Rect x={0} y={f} width={w} height={6} fill={c.edge} />
      {sides ? (
        <>
          <G>{folds}</G>
          <G transform={`translate(${w} 0) scale(-1 1)`}>{folds}</G>
        </>
      ) : null}
    </Svg>
  );
});

/** The flat game-show stage every part of a battle happens on. Decoration only: what is on it says who is who. */
export function Stage({ size, floor = 60, beams = true, sides = true, valance = true, dark, children }: StageProps) {
  const c = stageLook();
  const fl = floor * size.k;
  return (
    <View style={{ width: size.w, height: size.h, overflow: 'hidden', backgroundColor: c.wall }}>
      {/* The stage is dark in both themes, so the phone's clock and signs are light on it. */}
      <StatusBar style="light" />
      <Backdrop size={size} floor={fl} sides={sides} />
      {beams && !dark ? (
        <>
          <Beam size={size} floor={fl} x={10} turn={1} />
          <Beam size={size} floor={fl} x={180} turn={-1} />
        </>
      ) : null}
      {children}
      {valance ? <Valance size={size} dark={dark} /> : null}
    </View>
  );
}

/** One half of the big curtain, `open` from 0 (shut) to 1 (gone). */
function CurtainHalf({ w, h, left, open, ms }: { w: number; h: number; left: boolean; open: number; ms: number }) {
  const c = stageLook();
  const v = useGlide(open, { ms });
  const width = w / 2 + 8;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: (left ? -1 : 1) * v.value * (width - 6) }] }));
  const folds = Math.ceil(width / 42);
  return (
    <Animated.View style={[{ position: 'absolute', top: 0, width, height: h }, left ? { left: 0 } : { right: 0 }, style]}>
      <Svg width={width} height={h}>
        <G transform={left ? undefined : `translate(${width} 0) scale(-1 1)`}>
          <Rect width={width} height={h} fill={c.fold} />
          {Array.from({ length: folds }, (_, i) => (
            <Rect key={i} x={12 + i * 42} width={18} height={h} fill={c.curtain} />
          ))}
          <Rect x={width - 16} width={16} height={h} fill={c.fold} />
          <Rect x={width - 8} width={8} height={h} fill="#FFC93C" />
        </G>
      </Svg>
    </Animated.View>
  );
}

export function Curtain({ w, h, open, ms = 900 }: { w: number; h: number; open: number; ms?: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <CurtainHalf w={w} h={h} left open={open} ms={ms} />
      <CurtainHalf w={w} h={h} left={false} open={open} ms={ms} />
    </View>
  );
}
