import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { colors } from '@/theme';

export interface SegmentedProgressProps {
  total: number;
  filled: number;
  height?: number;
  filledColor?: string;
  emptyColor?: string;
}

/** One pill: its colour wipes in from the left, a beat after the pill before it. */
function Segment({ on, delay, filledColor, emptyColor }: { on: boolean; delay: number; filledColor: string; emptyColor: string }) {
  const calm = useReducedMotion();
  const fill = useSharedValue(calm || on ? (on ? 1 : 0) : 0);
  useEffect(() => {
    fill.value = calm ? (on ? 1 : 0) : withDelay(on ? delay : 0, withTiming(on ? 1 : 0, { duration: 380, easing: Easing.out(Easing.cubic) }));
  }, [on, delay, calm, fill]);
  const anim = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={{ flex: 1, borderRadius: 9999, backgroundColor: emptyColor, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: 9999, backgroundColor: filledColor }, anim]} />
    </View>
  );
}

/** Lesson-step progress: one pill per step, filled up to the current one. */
export function SegmentedProgress({
  total,
  filled,
  height = 8,
  filledColor = colors['secondary-container'],
  emptyColor = colors['surface-container-highest'],
}: SegmentedProgressProps) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: filled }}
      style={{ flexDirection: 'row', gap: 4, height, width: '100%' }}
    >
      {Array.from({ length: total }, (_, i) => (
        <Segment key={i} on={i < filled} delay={i * 90} filledColor={filledColor} emptyColor={emptyColor} />
      ))}
    </View>
  );
}
