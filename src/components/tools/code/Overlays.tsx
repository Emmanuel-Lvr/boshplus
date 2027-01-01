import { useEffect } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { PAD_TOP } from '@/components/code/CodeEditor';

/** The things that move over a student's code: the light of a run, the bug on a wrong line, the arrow of a loop with no end. */

/** How long the light takes to run down the code. A quick program waits for it, so the output never beats the light. */
export const BEAM_MS = 750;

export function Beam({ lines, lineHeight }: { lines: number; lineHeight: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  const far = Math.max(1, lines) * lineHeight;
  useEffect(() => {
    if (calm) return undefined;
    v.value = withRepeat(withTiming(1, { duration: BEAM_MS, easing: Easing.linear }), -1);
    return () => cancelAnimation(v);
  }, [calm, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value > 0.92 ? (1 - v.value) * 12 : 1, transform: [{ translateY: v.value * far }] }));
  if (calm) return null;
  return <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: PAD_TOP, height: lineHeight, backgroundColor: 'rgba(255,201,60,.38)', borderLeftWidth: 6, borderLeftColor: '#FFC93C' }, anim]} />;
}

const Ladybird = () => (
  <Svg width={46} height={38} viewBox="0 0 46 38">
    <Path d="M10 14L3 9M9 21H1M11 28l-6 6M27 10l1-7M33 28l5 6" stroke="#8f8fb5" strokeWidth={2.6} strokeLinecap="round" fill="none" />
    <Ellipse cx={25} cy={21} rx={16} ry={13.5} fill="#FF4D6D" stroke="#191930" strokeWidth={2.6} />
    <Path d="M41 21H16" stroke="#191930" strokeWidth={2.4} />
    <G fill="#191930">
      <Circle cx={26} cy={14} r={2.6} />
      <Circle cx={33} cy={16.5} r={2.3} />
      <Circle cx={26} cy={28} r={2.6} />
      <Circle cx={33} cy={25.5} r={2.3} />
      <Circle cx={11} cy={21} r={8.5} />
    </G>
    <Circle cx={8.5} cy={18.5} r={2.5} fill="#ffffff" />
    <Circle cx={8.5} cy={24} r={2.5} fill="#ffffff" />
  </Svg>
);

/** A ladybird walks in from the right to the line that went wrong and sits there. When the line is fixed (`gone`) it jumps off. */
export function CodeBug({ line, lineHeight, gone }: { line: number; lineHeight: number; gone: boolean }) {
  const calm = useReducedMotion();
  const walk = useSharedValue(calm ? 1 : 0);
  const wiggle = useSharedValue(0);
  const off = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    walk.value = 0;
    walk.value = withTiming(1, { duration: 1500, easing: Easing.linear });
    wiggle.value = withSequence(withRepeat(withTiming(1, { duration: 130 }), 12, true), withRepeat(withSequence(withTiming(0.5, { duration: 250 }), withTiming(0, { duration: 250 })), 3));
  }, [calm, line, walk, wiggle]);
  useEffect(() => {
    off.value = gone ? (calm ? 1 : withDelay(60, withTiming(1, { duration: 700, easing: Easing.in(Easing.quad) }))) : 0;
  }, [calm, gone, off]);
  const anim = useAnimatedStyle(() => ({
    opacity: off.value >= 1 ? 0 : 1,
    transform: [{ translateX: (1 - walk.value) * 150 + off.value * 120 }, { translateY: Math.sin((1 - walk.value) * 6) * 5 - off.value * 240 }, { rotate: `${wiggle.value * -10 + off.value * 40}deg` }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', right: 16, top: PAD_TOP + (line - 1) * lineHeight + (lineHeight - 38) / 2 }, anim]}>
      <Ladybird />
    </Animated.View>
  );
}

/** A gold arrow going round and round while a program runs on, and swaying to a stop when it is stopped. */
export function LoopArrow({ spinning, size = 64 }: { spinning: boolean; size?: number }) {
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (calm) return undefined;
    turn.value = spinning ? withRepeat(withTiming(360, { duration: 900, easing: Easing.linear }), -1) : withSequence(withTiming(-26, { duration: 1 }), withTiming(16, { duration: 240 }), withTiming(-7, { duration: 240 }), withTiming(0, { duration: 220 }));
    return () => {
      cancelAnimation(turn);
      turn.value = 0;
    };
  }, [calm, spinning, turn]);
  const anim = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size, opacity: spinning ? 1 : 0.5 }, anim]}>
      <Svg width={size} height={size} viewBox="0 0 76 76">
        <Path d="M62 38a24 24 0 1 1-8-18" fill="none" stroke="#FFC93C" strokeWidth={7} strokeLinecap="round" />
        <Path d="M58 6l2 18-18-3z" fill="#FFC93C" />
      </Svg>
    </Animated.View>
  );
}
