import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

// Mirrors the expo-splash-screen plugin settings in app.json, so the first frame matches the native splash exactly.
const SPLASH_BG = '#fcf8ff';
const SPLASH_IMAGE_WIDTH = 200;
const splashImage = require('../../../assets/images/splash-icon.png');

/** The splash, native part included, is on screen for this long in total (counted from when the JS starts). */
const TOTAL_MS = 3000;
const OUT_MS = 500;
const STARTED_AT = Date.now();

/**
 * The hand-off from the native splash to the app: it sits over the first screen looking exactly like the splash until the splash has been up for 3 seconds, then
 * the owl drifts up and fades while the backdrop dissolves to reveal the app. It never takes a tap, and under Reduce Motion
 * it simply disappears at the 3 seconds instead of fading.
 */
export function SplashHandoff() {
  const calm = useReducedMotion();
  const [done, setDone] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    const hold = Math.max(0, TOTAL_MS - OUT_MS - (Date.now() - STARTED_AT));
    if (!calm) progress.set(withDelay(hold, withTiming(1, { duration: OUT_MS, easing: Easing.out(Easing.cubic) })));
    const id = setTimeout(() => setDone(true), hold + (calm ? 0 : OUT_MS + 50));
    return () => clearTimeout(id);
  }, [calm, progress]);

  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - progress.get() }));
  const owl = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [{ translateY: -16 * progress.get() }],
  }));

  if (done) return null;

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, backdrop]}>
      <Animated.Image source={splashImage} resizeMode="contain" style={[styles.owl, owl]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Same 200 x 200 aspect-fit box as the native splash storyboard, so the owl never changes size at the hand-off.
  owl: { width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: SPLASH_BG },
});
