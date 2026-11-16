import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

/** The design's motion on Home and the rating sheet. Everything stands still under Reduce Motion (and in tests). */

/** A soft up-and-down bob (the design's `bob`, 2.6 s, 6 px). */
export function Bob({ children, style, distance = 6, duration = 2600 }: { children: ReactNode; style?: StyleProp<ViewStyle>; distance?: number; duration?: number }) {
  const calm = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    y.value = withRepeat(withTiming(1, { duration: duration / 2, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [calm, duration, y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: -distance * y.value }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** A light band that sweeps across a button now and then (the design's `shine`). Put it first inside an `overflow: hidden` button. */
export function Shine({ width = 360, alpha = 0.6, delay = 900 }: { width?: number; alpha?: number; delay?: number }) {
  const calm = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    x.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 2600 }), withTiming(0, { duration: 0 })), -1));
  }, [calm, delay, x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: -140 + x.value * (width + 140) }, { skewX: '-20deg' }] }));
  if (calm) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 80 }, anim]}>
      <LinearGradient colors={['rgba(255,255,255,0)', `rgba(255,255,255,${alpha})`, 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** One piece of confetti that pops in and then drifts (the design's `pop` + `drift`). */
export function Confetti({ color, width, height, round, style, delay = 0, driftDelay = 0 }: { color: string; width: number; height: number; round?: boolean; style: StyleProp<ViewStyle>; delay?: number; driftDelay?: number }) {
  const calm = useReducedMotion();
  const pop = useSharedValue(calm ? 1 : 0);
  const drift = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    pop.value = withDelay(delay, withSequence(withTiming(1.18, { duration: 280 }), withTiming(1, { duration: 120 })));
    drift.value = withDelay(driftDelay, withRepeat(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [calm, delay, driftDelay, pop, drift]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value), transform: [{ scale: pop.value }, { translateY: -5 * drift.value }, { rotate: `${18 * drift.value}deg` }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width, height, borderRadius: round ? 999 : 2, backgroundColor: color }, style, anim]} />;
}

/** Springs in from small, after `delay` (the design's `pop`). */
export function Pop({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const s = useSharedValue(calm ? 1 : 0.4);
  const o = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (calm) return;
    s.value = withDelay(delay, withSequence(withTiming(1.18, { duration: 280, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 120 })));
    o.value = withDelay(delay, withTiming(1, { duration: 200 }));
  }, [calm, delay, s, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** A tactile press surface: sinks by its lip while held. */
export const sunk = (lip: number): ViewStyle => ({ transform: [{ translateY: lip }], boxShadow: 'none' });

export const Spacer = ({ h }: { h: number }) => <View style={{ height: h }} />;

/** One small four-pointed star that fades in, grows a little and fades out again, over and over, after `delay`. */
function Twinkle({ size, color, style, delay, period }: { size: number; color: string; style: StyleProp<ViewStyle>; delay: number; period: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: period * 0.35, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: period * 0.35, easing: Easing.in(Easing.quad) }), withTiming(0, { duration: period * 0.3 })), -1));
  }, [delay, period, t]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.15 + 0.75 * t.value, transform: [{ scale: 0.6 + 0.5 * t.value }, { rotate: `${45 * t.value}deg` }] }));
  const arm = { position: 'absolute' as const, backgroundColor: color, borderRadius: size };
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style, anim]}>
      <View style={[arm, { width: size, height: size * 0.28 }]} />
      <View style={[arm, { width: size * 0.28, height: size }]} />
    </Animated.View>
  );
}

const TWINKLES = [
  { size: 10, color: '#FFD34D', style: { right: 132, top: 14 }, delay: 0, period: 3200 },
  { size: 7, color: '#FFFFFF', style: { right: 18, top: 24 }, delay: 900, period: 2800 },
  { size: 8, color: '#9FB0FF', style: { right: 112, top: 92 }, delay: 1700, period: 3600 },
  { size: 6, color: '#FFFFFF', style: { right: 40, top: 128 }, delay: 2400, period: 3000 },
  { size: 9, color: '#FFD34D', style: { left: '58%', top: 8 }, delay: 1200, period: 4000 },
];

/** A few stars twinkling softly behind a navy card's content (the Home "Up next" card). Nothing shows under Reduce Motion. */
export function Twinkles() {
  const calm = useReducedMotion();
  if (calm) return null;
  return (
    <>
      {TWINKLES.map((s, i) => (
        <Twinkle key={i} size={s.size} color={s.color} style={s.style as StyleProp<ViewStyle>} delay={s.delay} period={s.period} />
      ))}
    </>
  );
}

/** A progress bar whose fill grows from empty to `value` (0–100) when it first shows, and glides to any new value. */
export function GrowBar({ value, height, track, color, delay = 350 }: { value: number; height: number; track: string; color: string; delay?: number }) {
  const calm = useReducedMotion();
  const v = Math.max(0, Math.min(100, value));
  const w = useSharedValue(calm ? v : 0);
  useEffect(() => {
    w.value = calm ? v : withDelay(delay, withTiming(v, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [calm, delay, v, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View style={{ height, borderRadius: 999, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundColor: color }, anim]} />
    </View>
  );
}
