import { Image } from 'expo-image';
import { memo, useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { T } from '@/components/kit';
import { cubic } from '@/components/moments/kit';
import { useGlide } from '@/components/room/glide';
import { studentPicture } from '@/components/room/students';

import type { Paint } from './look';

/** The design's box round one buzzer stand. */
export const STAND = { w: 120, h: 158 };

const spring = (x: number) => {
  'worklet';
  return cubic(0.3, 1.25, 0.45, 1, x);
};

export interface StandProps {
  avatar: string | null | undefined;
  name: string;
  paint: Paint;
  /** The middle of the stand's foot, in the screen's own points. */
  x: number;
  y: number;
  /** How big: everything is drawn at this size, because a scaled-up view is blurred on iOS. */
  s: number;
  /** The buzzer is pressed: green light, and the student leaning on it. */
  on?: boolean;
  /** Rises out of the floor when it first shows (after `delay` ms). */
  rise?: boolean;
  delay?: number;
  /** Nobody stands here yet. */
  empty?: boolean;
  /** Not here just now, or left. */
  faded?: boolean;
  /** Once per change: jump for joy, or sink a little. */
  mood?: 'joy' | 'sad' | null;
  /** Said by the screen reader; without it the stand is decoration. */
  label?: string;
}

/** A student behind a quiz-show buzzer. The same stands go from the waiting room through every question. */
export const Stand = memo(function Stand({ avatar, name, paint, x, y, s, on = false, rise, delay = 0, empty, faded, mood, label }: StandProps) {
  const calm = useReducedMotion();
  const z = (v: number) => Math.round(v * s * 10) / 10;
  const h = z(STAND.h);

  const up = useSharedValue(calm || !rise ? 1 : 0);
  useEffect(() => {
    if (!calm && rise) up.value = withDelay(delay, withTiming(1, { duration: 700, easing: Easing.linear }));
    // Only its first look decides whether it rises.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Leaning over the buzzer: 0 upright, 1 leaning. A press swings past and settles.
  const lean = useSharedValue(on ? 1 : 0);
  const push = useSharedValue(0);
  const ring = useSharedValue(0);
  const was = useRef(on);
  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (calm || !on) {
      lean.value = withTiming(on ? 1 : 0, { duration: calm ? 0 : 250 });
      return;
    }
    lean.value = withSequence(withTiming(2.4, { duration: 180, easing: Easing.out(Easing.quad) }), withTiming(0.6, { duration: 135 }), withTiming(1, { duration: 135 }));
    push.value = withDelay(120, withSequence(withTiming(1, { duration: 140 }), withTiming(0, { duration: 180 })));
    ring.value = 0;
    ring.value = withDelay(200, withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }));
  }, [calm, lean, on, push, ring]);

  const hop = useSharedValue(0);
  useEffect(() => {
    if (calm || !mood) {
      hop.value = 0;
      return;
    }
    hop.value =
      mood === 'joy'
        ? withRepeat(withSequence(withTiming(-16 * s, { duration: 200, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 300, easing: Easing.in(Easing.quad) })), 2)
        : withTiming(6 * s, { duration: 350 });
  }, [calm, hop, mood, s]);

  // Changing team, or making room for someone new: the stand walks to its new place.
  const gx = useGlide(x - z(60), { ms: 600 });
  const gy = useGlide(y - h, { ms: 600 });
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: gx.value }, { translateY: gy.value }] }));

  const lit = useGlide(on ? 1 : 0, { ms: 220, delay: on ? 120 : 0 });
  const here = useGlide(empty ? 0 : 1, { ms: 500 });
  const body = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - spring(up.value)) * h * 1.04 }] }));
  const bust = useAnimatedStyle(() => ({
    transform: [{ translateX: 3 * s * lean.value }, { translateY: 2 * s * lean.value + hop.value + (1 - here.value) * 105 * s }, { rotate: `${5 * lean.value - (hop.value > 0 ? 4 : 0)}deg` }],
  }));
  const dome = useAnimatedStyle(() => ({ transform: [{ translateY: 7 * s * push.value }] }));
  const green = useAnimatedStyle(() => ({ opacity: lit.value }));
  const halo = useAnimatedStyle(() => ({ opacity: ring.value === 0 || ring.value === 1 ? 0 : 0.9 * (1 - ring.value), transform: [{ scale: 0.3 + 1.2 * ring.value }] }));

  const font = Math.max(12, z(16));
  const domeBox = { position: 'absolute' as const, left: z(82), top: z(78), width: z(26), height: z(14) };
  return (
    <Animated.View
      pointerEvents="none"
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessibilityElementsHidden={!label}
      style={[{ position: 'absolute', left: 0, top: 0, width: z(STAND.w), height: h, overflow: 'hidden' }, place]}
    >
      <Animated.View style={[{ width: '100%', height: '100%' }, body]}>
        <View style={{ position: 'absolute', left: z(8), top: 0, width: z(104), height: z(100), overflow: 'hidden' }}>
          <Animated.View style={[{ width: '100%', height: '100%', transformOrigin: '50% 100%', opacity: faded ? 0.35 : 1 }, bust]}>
            <Image source={studentPicture(avatar)} contentFit="contain" contentPosition="bottom" style={{ width: '100%', height: '100%' }} accessible={false} accessibilityIgnoresInvertColors />
          </Animated.View>
        </View>
        <Animated.View style={[domeBox, dome]}>
          <Svg width="100%" height="100%" viewBox="82 78 26 14">
            <Path d="M82 92a13 13 0 0 1 26 0z" fill="#ff4d6d" />
          </Svg>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }, green]}>
            <Svg width="100%" height="100%" viewBox="82 78 26 14">
              <Path d="M82 92a13 13 0 0 1 26 0z" fill="#35e08a" />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Svg width={z(120)} height={z(68)} viewBox="0 90 120 68" style={{ position: 'absolute', left: 0, top: z(90) }}>
          <Rect x={79} y={90} width={32} height={6} rx={3} fill="#ffffff" />
          <Path d="M10 104H110L102 158H18Z" fill={paint.bg} />
          <Path d="M10 104H110L108.500 114H11.500Z" fill={paint.lip} />
          <Rect x={2} y={94} width={116} height={13} rx={6.5} fill={paint.bg} />
          <Rect x={2} y={94} width={116} height={5} rx={2.5} fill="#ffffff" opacity={0.28} />
        </Svg>
        <Animated.View style={[{ position: 'absolute', left: z(73), top: z(64), width: z(44), height: z(44) }, halo]}>
          <Svg width="100%" height="100%" viewBox="0 0 44 44">
            <Circle cx={22} cy={22} r={19} fill="none" stroke="#35e08a" strokeWidth={5} />
          </Svg>
        </Animated.View>
        <T size={font} lh={Math.round(font * 1.25)} w="900" center color={paint.ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1} style={{ position: 'absolute', left: z(16), right: z(16), top: z(118) }}>
          {name}
        </T>
      </Animated.View>
    </Animated.View>
  );
});
