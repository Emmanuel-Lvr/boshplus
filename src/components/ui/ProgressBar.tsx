import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors } from '@/theme';

export interface ProgressBarProps {
  /** 0–100 */
  value: number;
  /** Track height in px (Stitch uses 8 for rows, 12 for the level bar). */
  height?: number;
  /** Solid fill colour. Ignored when `gradient` is set. */
  color?: string;
  /** Three-stop gradient fill, like the Level progress bar on Home. */
  gradient?: [string, string, string];
  /** Inner padding between track and fill (the level bar uses 2px). */
  inset?: number;
  trackColor?: string;
  /** Translucent white highlight over the fill (Stitch's level bar). */
  gloss?: boolean;
}

export function ProgressBar({
  value,
  height = 8,
  color = colors['primary-container'],
  gradient,
  inset = 0,
  trackColor = colors['surface-container'],
  gloss = false,
}: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value));
  // The fill grows to its value when the bar appears, and glides when the value changes.
  const calm = useReducedMotion();
  const filled = useSharedValue(calm ? pct : 0);
  useEffect(() => {
    filled.value = calm ? pct : withTiming(pct, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [pct, calm, filled]);
  const fill = useAnimatedStyle(() => ({ width: `${filled.value}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={{ height, borderRadius: 9999, backgroundColor: trackColor, overflow: 'hidden', padding: inset }}
    >
      <Animated.View style={[{ height: '100%', borderRadius: 9999, overflow: 'hidden', backgroundColor: color }, fill]}>
        {gradient ? (
          <LinearGradient
            colors={gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1 }}
          />
        ) : null}
        {gloss ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.2)' }]} />
        ) : null}
      </Animated.View>
    </View>
  );
}
