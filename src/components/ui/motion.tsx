import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/** Gentle vertical bounce (Tailwind `animate-bounce`). */
export function Bounce({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 500, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 500, easing: Easing.in(Easing.quad) }),
      ),
      -1,
    );
  }, [y]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

/** Expanding, fading ring (Tailwind `animate-ping`). Render absolutely behind a node. */
export function Ping({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }), -1);
  }, [t]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - t.value), transform: [{ scale: 1 + t.value * 0.35 }] }));
  return <Animated.View pointerEvents="none" style={[{ backgroundColor: color }, anim, style]} />;
}

/** Soft opacity pulse (Tailwind `animate-pulse`). */
export function Pulse({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.4, { duration: 1000 }), withTiming(1, { duration: 1000 })), -1);
  }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

/** Soft coloured halo behind an element. React Native has no CSS blur, so a wide box-shadow stands in. */
export function Glow({ color, size, style }: { color: string; size: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      pointerEvents="none"
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, boxShadow: `0 0 ${size / 2}px ${size / 4}px ${color}` }, style]}
    />
  );
}

/** Gentle float + tilt loop for decorative badges (the onboarding hero chips). */
export function Float({
  children,
  style,
  amplitude = 6,
  tilt = 2,
  duration = 3200,
  delay = 0,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  amplitude?: number;
  tilt?: number;
  duration?: number;
  delay?: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: duration / 2, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [t, duration, delay]);
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateY: -amplitude * t.value }, { rotate: `${tilt * t.value}deg` }],
  }));
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}
