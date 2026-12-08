import { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/**
 * The design's `pulse`: a soft ring that grows 16 px out of a round control and fades, every 1.6 s. Put it right before
 * the control, inside the same positioned box. Nothing is drawn under Reduce Motion.
 */
export function Pulse({ size, color = 'rgba(61,90,254,0.45)', spread = 16, style }: { size: number; color?: string; spread?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [calm, v]);
  const anim = useAnimatedStyle(() => ({ opacity: 1 - v.value, transform: [{ scale: 1 + (v.value * spread * 2) / size }] }));
  if (calm) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: 999, backgroundColor: color }, style, anim]} />;
}
