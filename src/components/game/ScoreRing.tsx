import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useCountUp } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface ScoreRingProps {
  /** 0–100 */
  percent: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
}

/** Circular score meter: neutral track, coloured arc, big percentage in the middle. */
export function ScoreRing({ percent, size = 132, stroke = 12, color = colors['primary-container'], label }: ScoreRingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, percent));
  // The arc draws itself round from empty and the number counts up with it.
  const calm = useReducedMotion();
  const drawn = useSharedValue(calm ? pct : 0);
  useEffect(() => {
    drawn.value = calm ? pct : withDelay(150, withTiming(pct, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [pct, calm, drawn]);
  const arc = useAnimatedProps(() => ({ strokeDasharray: `${(c * drawn.value) / 100} ${c}` }));
  const shown = useCountUp(Math.round(pct), 900);
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors['surface-container-high']} strokeWidth={stroke} fill="none" />
        <AnimatedCircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} strokeLinecap="round" animatedProps={arc} fill="none" />
      </Svg>
      <Text variant="display-hero" weight="900" style={{ fontSize: 34, lineHeight: 40, letterSpacing: 0 }}>
        {shown}%
      </Text>
      {label ? (
        <Text variant="label-sm" weight="800" className="uppercase text-on-surface-variant">
          {label}
        </Text>
      ) : null}
    </View>
  );
}
