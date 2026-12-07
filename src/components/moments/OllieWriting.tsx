import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { images } from '@/assets';
import { ArtIcon } from '@/components/ui/ArtIcon';

/** The three scribbled lines on the notepad and where each one starts and ends (for the pencil). */
const LINES = [
  { d: 'M 16 34 q 10 -6 20 0 t 20 0 t 20 0 t 20 0 t 20 0', y: 34, end: 116 },
  { d: 'M 16 52 q 10 -6 20 0 t 20 0 t 20 0 t 20 0 t 20 0', y: 52, end: 116 },
  { d: 'M 16 70 q 10 -6 20 0 t 20 0 t 20 0 t 16 0', y: 70, end: 92 },
] as const;
const LENGTH = 130;
/** One round of writing: three lines, a beat for the sparkle, then the page clears. */
const ROUND = 2800;
const AnimatedPath = Animated.createAnimatedComponent(Path);

/** How far through its line the pencil is in this round (0–1), for line `i`. Lines take 26 % of the round each. */
function lineProgress(v: number, i: number) {
  'worklet';
  const start = 0.04 + i * 0.26;
  return Math.min(1, Math.max(0, (v - start) / 0.24));
}

function Line({ cycle, i }: { cycle: SharedValue<number>; i: number }) {
  const props = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - lineProgress(cycle.value, i)), strokeOpacity: cycle.value > 0.95 ? (1 - cycle.value) * 20 : 1 }));
  return <AnimatedPath d={LINES[i].d} fill="none" stroke="#7C4DFF" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${LENGTH} ${LENGTH}`} animatedProps={props} />;
}

/**
 * Professor Ollie writing (canvas "BoshPlus app animations", board 8): while an answer is on its way and no words have arrived
 * yet, Ollie bobs beside a little notepad, the pencil scribbles line after line, and a sparkle pings when a page is full. It
 * keeps going until the first words arrive; the answer bubble then takes its place. Still under Reduce Motion.
 */
export function OllieWriting({ label }: { label: string }) {
  const calm = useReducedMotion();
  const cycle = useSharedValue(calm ? 0.8 : 0);
  const bob = useSharedValue(0);
  const pad = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (calm) return;
    pad.value = withSpring(1, { damping: 11, stiffness: 180 });
    cycle.value = withRepeat(withTiming(1, { duration: ROUND, easing: Easing.linear }), -1, false);
    bob.value = withRepeat(withSequence(withTiming(1, { duration: 450, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 450, easing: Easing.inOut(Easing.quad) })), -1, false);
  }, [calm, cycle, bob, pad]);

  const ollie = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * bob.value }, { rotate: `${-2 + 4 * bob.value}deg` }] }));
  const padStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pad.value * 1.5), transform: [{ scale: 0.6 + 0.4 * pad.value }] }));
  const pencil = useAnimatedStyle(() => {
    const v = cycle.value;
    const i = v < 0.3 ? 0 : v < 0.56 ? 1 : 2;
    const f = lineProgress(v, i);
    const line = LINES[i];
    const x = 16 + (line.end - 16) * f;
    const wiggle = Math.sin(f * Math.PI * 10) * 3;
    return { opacity: v > 0.82 ? 0 : 1, transform: [{ translateX: x - 4 }, { translateY: line.y - 20 + wiggle }] };
  });
  const bulb = useAnimatedStyle(() => {
    const v = cycle.value;
    const k = v < 0.8 ? 0 : v < 0.86 ? (v - 0.8) / 0.06 : v < 0.95 ? 1 : (1 - v) / 0.05;
    return { opacity: k, transform: [{ scale: 0.4 + 0.7 * k }, { rotate: `${-12 + 12 * k}deg` }] };
  });

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <Animated.View style={ollie}>
        <Image source={images.tutor} contentFit="contain" style={{ width: 72, height: 72 }} accessible={false} />
      </Animated.View>
      <View style={{ width: 176, height: 112, justifyContent: 'flex-end' }}>
        <Animated.View style={[{ width: 160, height: 96, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4, backgroundColor: '#FFF8D6', boxShadow: '0 3px 0 0 #F0D98A', overflow: 'hidden', transformOrigin: '0% 100%' }, padStyle]}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 12, backgroundColor: '#FFC93C' }} />
          <Svg width={160} height={96} viewBox="0 0 160 96" style={{ position: 'absolute', left: 0, top: 0 }}>
            {LINES.map((_, i) => (
              <Line key={i} cycle={cycle} i={i} />
            ))}
          </Svg>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, pencil]}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d="M3 21l3.5-1 11-11-2.5-2.5-11 11z" fill="#FFC93C" stroke="#8A6100" strokeWidth={1.5} />
              <Path d="M14 6l2.5 2.5 2-2a1.8 1.8 0 0 0-2.5-2.5z" fill="#FF8FA3" stroke="#8A6100" strokeWidth={1.5} />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 140, bottom: 82 }, bulb]}>
          <ArtIcon name="ui-sparkles" size={30} />
        </Animated.View>
      </View>
    </View>
  );
}
