import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeInRight,
  FadeInUp,
  FadeOutUp,
  SlideInDown,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

/**
 * Motion for the whole app. Every effect here stands still when the phone is set to reduce motion
 * (Settings > Accessibility > Motion), and in tests, so screens show their final state at once.
 */

/** Things that come in one after another: entrance of a list item, with a small delay per place (the first few only). */
export function Reveal({ children, index = 0, step = 55, style, className }: { children: ReactNode; index?: number; step?: number; style?: StyleProp<ViewStyle>; className?: string }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : FadeInDown.delay(Math.min(index, 8) * step).duration(340)} style={style} className={className}>
      {children}
    </Animated.View>
  );
}

/** Drops in from the top edge and lifts away again: a toast. Unmount it to play the exit. */
export function DropIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : FadeInDown.springify().damping(15).stiffness(190)} exiting={calm ? undefined : FadeOutUp.duration(220)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Slides in from the right: the next question taking the place of the last one. Remount it (change its `key`) to play it again. */
export function SwapIn({ children, style, className }: { children: ReactNode; style?: StyleProp<ViewStyle>; className?: string }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : FadeInRight.duration(280)} style={style} className={className}>
      {children}
    </Animated.View>
  );
}

/** Springs in with a little overshoot: a badge that has just appeared, a card that has just been added. */
export function PopIn({ children, delay = 0, style, pointerEvents }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle>; pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only' }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : ZoomIn.delay(delay).springify().damping(11).stiffness(170)} style={style} pointerEvents={pointerEvents}>
      {children}
    </Animated.View>
  );
}

/** A quick swell and settle each time `trigger` changes (not on the first render): the like button when it is tapped. */
export function usePop(trigger: unknown, peak = 1.3) {
  const calm = useReducedMotion();
  const scale = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (calm) return;
    scale.value = withSequence(withTiming(peak, { duration: 110 }), withSpring(1, { damping: 7, stiffness: 240 }));
  }, [trigger, peak, calm, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}

/** A short side-to-side shake each time `trigger` changes to a truthy value: a wrong answer. */
export function useShake(trigger: boolean) {
  const calm = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!trigger || calm) return;
    x.value = withSequence(withTiming(-9, { duration: 50 }), withRepeat(withTiming(9, { duration: 90 }), 4, true), withTiming(0, { duration: 50 }));
  }, [trigger, calm, x]);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
}

/** A pressable that shrinks a little under the finger and springs back. */
export function PressScale({
  children,
  scaleTo = 0.97,
  style,
  containerStyle,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  /** Style of the pressable itself (the animated view inside takes `style`). Needed to let it fill a flex row. */
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const calm = useReducedMotion();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      {...rest}
      style={containerStyle}
      onPressIn={(e) => {
        if (!calm) scale.set(withSpring(scaleTo, { damping: 16, stiffness: 320 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, { damping: 12, stiffness: 260 }));
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[anim, style]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A bar that grows up from nothing to `height`, after `delay` ms: a column of a small chart. */
export function GrowBar({ height, delay = 0, style }: { height: number; delay?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const h = useSharedValue(calm ? height : 0);
  useEffect(() => {
    h.value = calm ? height : withDelay(delay, withTiming(height, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, [height, delay, calm, h]);
  const anim = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[style, anim]} />;
}

/** Slides up from the bottom of the screen with a soft spring: a bottom sheet. */
export function SlideUp({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : SlideInDown.springify().damping(20).stiffness(170)} style={style}>
      {children}
    </Animated.View>
  );
}

/**
 * A sheet that is already docked to the bottom edge (the quiz's answer sheet) arriving in place: it rises a short way while it fades
 * in, so it settles smoothly instead of crossing the whole screen.
 */
export function SheetIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : FadeInUp.duration(380).easing(Easing.out(Easing.cubic))} style={style}>
      {children}
    </Animated.View>
  );
}

/** One piece of a sheet's content, coming in after the sheet: give each piece a later `delay` and they follow one another. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  return (
    <Animated.View entering={calm ? undefined : FadeInUp.delay(delay).duration(320).easing(Easing.out(Easing.cubic))} style={style}>
      {children}
    </Animated.View>
  );
}

/** A number that counts up to `target` (and from the old number to a new one) instead of jumping. */
export function useCountUp(target: number, duration = 750): number {
  const calm = useReducedMotion();
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (calm) return;
    const begin = from.current;
    const startedAt = Date.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - startedAt) / duration);
      const next = Math.round(begin + (target - begin) * (1 - Math.pow(1 - t, 3)));
      from.current = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, calm]);
  return calm ? target : value;
}

/** Gentle vertical bounce (Tailwind `animate-bounce`). */
export function Bounce({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    y.value = withRepeat(
      withSequence(
        withTiming(-6, { duration: 500, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 500, easing: Easing.in(Easing.quad) }),
      ),
      -1,
    );
  }, [y, calm]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}

/** Expanding, fading ring (Tailwind `animate-ping`). Render absolutely behind a node. */
export function Ping({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    t.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }), -1);
  }, [t, calm]);
  const anim = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - t.value), transform: [{ scale: 1 + t.value * 0.35 }] }));
  return <Animated.View pointerEvents="none" style={[{ backgroundColor: color }, anim, style]} />;
}

/** Soft opacity pulse (Tailwind `animate-pulse`). */
export function Pulse({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const calm = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (calm) return;
    o.value = withRepeat(withSequence(withTiming(0.4, { duration: 1000 }), withTiming(1, { duration: 1000 })), -1);
  }, [o, calm]);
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
  const calm = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    t.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: duration / 2, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [t, duration, delay, calm]);
  const anim = useAnimatedStyle(() => ({
    transform: [{ translateY: -amplitude * t.value }, { rotate: `${tilt * t.value}deg` }],
  }));
  return <Animated.View style={[anim, style]}>{children}</Animated.View>;
}
