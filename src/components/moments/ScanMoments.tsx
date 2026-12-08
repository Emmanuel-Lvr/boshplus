import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { K } from '@/components/kit';
import { ArtIcon } from '@/components/ui/ArtIcon';

import { useMayPlay } from './kit';

/**
 * SmartScan's moments (canvas "BoshPlus app animations", board 9). A new photo snaps in with a white flash and the corner
 * brackets lock on; once the words are read, a green frame with a tick pops round what was found, Ollie peeks in from the side
 * and the status chip bumps. Nothing moves under Reduce Motion: the frame and Ollie simply show.
 */

/** The white flash over the viewfinder when a photo arrives. Keyed on the photo, so each new one flashes. */
export function ScanFlash() {
  const mayPlay = useMayPlay();
  const o = useSharedValue(0);
  useEffect(() => {
    if (!mayPlay) return;
    o.value = withSequence(withTiming(0.9, { duration: 70 }), withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) }));
  }, [mayPlay, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  if (!mayPlay) return null;
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff' }, anim]} />;
}

/** The corner brackets close in from a little wider when a photo arrives. Keyed on the photo. */
export function LockOn({ children }: { children: ReactNode }) {
  const mayPlay = useMayPlay();
  const s = useSharedValue(mayPlay ? 1.12 : 1);
  useEffect(() => {
    if (!mayPlay) return;
    s.value = withDelay(120, withSpring(1, { damping: 12, stiffness: 160 }));
  }, [mayPlay, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: Math.min(1, 1 - (s.value - 1) * 4) }));
  return <Animated.View style={[StyleSheet.absoluteFill, anim]}>{children}</Animated.View>;
}

/** Round what was found: a green frame that pops with a tick. Mounted when the words are back. */
export function FoundFrame() {
  const mayPlay = useMayPlay();
  const f = useSharedValue(mayPlay ? 0 : 1);
  const tick = useSharedValue(mayPlay ? 0 : 1);
  useEffect(() => {
    if (!mayPlay) return;
    f.value = withSpring(1, { damping: 10, stiffness: 170 });
    tick.value = withDelay(220, withSpring(1, { damping: 8, stiffness: 200 }));
  }, [mayPlay, f, tick]);
  const frame = useAnimatedStyle(() => ({ opacity: Math.min(1, f.value * 1.4), transform: [{ scale: 1.15 - 0.15 * f.value }] }));
  const tickStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, tick.value), transform: [{ scale: tick.value }, { rotate: `${-30 + 30 * tick.value}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 10, right: 10, top: 10, bottom: 10, borderRadius: 12, borderWidth: 3, borderColor: K.mint, backgroundColor: 'rgba(34,197,94,0.1)' }, frame]}>
      <Animated.View style={[{ position: 'absolute', right: -14, top: -14 }, tickStyle]}>
        <ArtIcon name="ui-done" size={30} />
      </Animated.View>
    </Animated.View>
  );
}

/** Ollie peeks in at the viewfinder's lower right once the words are back. */
export function OlliePeek() {
  const mayPlay = useMayPlay();
  const x = useSharedValue(mayPlay ? 0 : 1);
  useEffect(() => {
    if (!mayPlay) return;
    x.value = withDelay(350, withSpring(1, { damping: 11, stiffness: 140 }));
  }, [mayPlay, x]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, x.value * 2), transform: [{ translateX: 70 * (1 - x.value) }, { rotate: `${12 * (1 - x.value)}deg` }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', right: -6, bottom: 52 }, anim]}>
      <Image source={images.scan} contentFit="contain" style={{ width: 96, height: 96 }} accessible={false} />
    </Animated.View>
  );
}

/** A quick bump for the status chip when the words are back (`on`). */
export function Bump({ on, children }: { on: boolean; children: ReactNode }) {
  const mayPlay = useMayPlay() && on;
  const s = useSharedValue(1);
  useEffect(() => {
    if (!mayPlay) return;
    s.value = withDelay(450, withSequence(withTiming(1.12, { duration: 140 }), withSpring(1, { damping: 9, stiffness: 220 })));
  }, [mayPlay, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}
