import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { isDark } from '@/theme';

export type BulbState = 'off' | 'on' | 'bad';

const RAYS = [0, 1, 2, 3, 4].map((i) => {
  const a = i * (Math.PI / 4) - Math.PI;
  return `M${(30 + 20 * Math.cos(a)).toFixed(1)} ${(30 + 20 * Math.sin(a)).toFixed(1)}L${(30 + 27 * Math.cos(a)).toFixed(1)} ${(30 + 27 * Math.sin(a)).toFixed(1)}`;
}).join('');

/**
 * A light bulb for one test or one task: grey until it is solved, gold and shining when it is, red with a cross face when a test
 * fails. It pops as it comes on, flickers as it fails, and `beckon` makes it swell now and then: the one to do next.
 */
export function Bulb({ state, size = 60, beckon, delay = 0, play = true }: { state: BulbState; size?: number; beckon?: boolean; delay?: number; play?: boolean }) {
  const calm = useReducedMotion() || !play;
  const scale = useSharedValue(1);
  const glow = useSharedValue(1);
  useEffect(() => {
    if (calm) return undefined;
    if (state === 'on') scale.value = withSequence(withTiming(1, { duration: delay }), withTiming(1.35, { duration: 60 }), withTiming(1, { duration: 260 }));
    if (state === 'bad') glow.value = withSequence(withTiming(1, { duration: delay }), withRepeat(withSequence(withTiming(0.2, { duration: 80 }), withTiming(1, { duration: 80 })), 3));
    if (state === 'off' && beckon) scale.value = withRepeat(withSequence(withTiming(1.14, { duration: 320 }), withTiming(1, { duration: 320 }), withTiming(1, { duration: 1400 })), -1);
    return () => {
      cancelAnimation(scale);
      cancelAnimation(glow);
      scale.value = 1;
      glow.value = 1;
    };
  }, [beckon, calm, delay, glow, scale, state]);
  const anim = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: scale.value }] }));
  const dark = isDark();
  const glass = state === 'on' ? '#FFC93C' : state === 'bad' ? '#ff9db0' : dark ? '#3b3b58' : '#d9d5ea';
  const line = state === 'on' ? '#d9a313' : state === 'bad' ? '#c2183f' : dark ? '#7f7fa3' : '#a8a2c6';
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
      <Animated.View style={anim}>
        <Svg width={size} height={size} viewBox="0 0 60 60">
          {state === 'on' ? <Path d={RAYS} stroke="#FFC93C" strokeWidth={3.5} strokeLinecap="round" /> : null}
          <Path d="M30 11a16 16 0 0 0-9 29v4h18v-4a16 16 0 0 0-9-29z" fill={glass} stroke={dark ? '#23233d' : '#ffffff'} strokeWidth={3} />
          <Path d={state === 'bad' ? 'M24 27l4 5-3 5M36 24l-4 6 4 5' : 'M25 31l5 5 5-5M30 36v7'} stroke={line} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M23 45h14v4H23zM25 51h10v3H25z" fill="#6b6b88" />
        </Svg>
      </Animated.View>
    </View>
  );
}
