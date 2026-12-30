import { Image } from 'expo-image';
import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { T } from '@/components/kit';
import { haptic } from '@/lib/haptics';
import type { Spot } from '@/rooms/scene';

import { Cup, Lamp, LampCone, OpenBook } from './art';
import { useGlide } from './glide';

const LIGHT = require('../../../assets/images/room/lamp-light.webp');
/** How long a desk takes to go: the student gets up, then the desk slides out. */
export const LEAVE_MS = 1900;

export interface DeskProps {
  spot: Spot;
  picture: number;
  /** Ollie's own picture is taller than a student's. */
  ollie?: boolean;
  /** What stands on the name plate. */
  plate: string;
  label: string;
  you?: boolean;
  /** The lamp is on: the student is here and the room hears from them. */
  on: boolean;
  /** How far the lamp's light reaches, 0 to 1 (more as it gets dark). */
  light: number;
  /** The student is away: still at the desk, but faint. */
  faint?: boolean;
  /** Nobody sits here any more. */
  empty?: boolean;
  leaving?: boolean;
  /** Slides in from the side when it first appears (someone joined), instead of just being there. */
  arriving?: boolean;
  /** Waits this long before its lamp goes on or off, so a room lights up one desk after another. */
  delay?: number;
  tea?: boolean;
  selected?: boolean;
  onPress?: () => void;
}

/** A desk with a lamp on it and the student behind it: 150 × 134 times `spot.scale`, its bottom middle at the spot. */
export const Desk = memo(function Desk({ spot, picture, ollie, plate, label, you, on, light, faint, empty, leaving, arriving, delay = 0, tea = false, selected = false, onPress }: DeskProps) {
  const calm = useReducedMotion();
  const k = spot.scale;
  const small = k < 0.8;
  const x = useGlide(spot.x);
  const y = useGlide(spot.y);
  const scale = useGlide(k);
  const out = useSharedValue(arriving && !calm ? 1 : 0);
  const down = useSharedValue(arriving && !calm ? 1 : empty ? 1 : 0);
  const lamp = useSharedValue(on && calm ? 1 : 0);
  const glow = useGlide(light, { ms: 1200, from: 0.04 });
  const dim = useGlide(faint ? 0.32 : 1, { ms: 900 });
  const cup = useGlide(tea ? 1 : 0, { ms: 600, delay: 700 });
  const ring = useGlide(selected ? 1 : 0, { ms: 250 });

  useEffect(() => {
    if (leaving) out.value = calm ? 1 : withDelay(900, withTiming(1, { duration: 1000, easing: Easing.in(Easing.cubic) }));
    else out.value = calm ? 0 : withTiming(0, { duration: 1000, easing: Easing.out(Easing.cubic) });
  }, [calm, leaving, out]);
  useEffect(() => {
    const gone = Boolean(empty || leaving);
    if (calm) down.value = gone ? 1 : 0;
    else down.value = withDelay(arriving && !gone ? 900 : 0, withTiming(gone ? 1 : 0, { duration: gone ? 700 : 800, easing: gone ? Easing.in(Easing.cubic) : Easing.out(Easing.back(1.3)) }));
  }, [arriving, calm, down, empty, leaving]);
  useEffect(() => {
    const lit = on && !leaving;
    if (calm) {
      lamp.value = lit ? 1 : 0;
      return;
    }
    const to = (value: number, duration: number) => withTiming(value, { duration });
    // An old lamp catching: it blinks twice before it stays on.
    lamp.value = withDelay(delay + (arriving && lit ? 1500 : 0), lit ? withSequence(to(1, 100), to(0.15, 60), to(1, 110), to(0.4, 60), to(1, 370)) : to(0, 500));
  }, [arriving, calm, delay, lamp, leaving, on]);

  // The desk is laid out at its real size, so this scale is 1 except while the desks move up for one another.
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: x.value - 75 * k + out.value * 330 }, { translateY: y.value - 134 * k }, { scale: scale.value / k }], opacity: 1 - out.value * 0.6 }));
  const student = useAnimatedStyle(() => ({ opacity: dim.value, transform: [{ translateY: down.value * 104 * k }] }));
  const halo = useAnimatedStyle(() => ({ opacity: lamp.value * glow.value }));
  const beam = useAnimatedStyle(() => ({ opacity: lamp.value }));
  const mug = useAnimatedStyle(() => ({ opacity: cup.value, transform: [{ translateY: -14 * (1 - cup.value) }] }));
  const chosen = useAnimatedStyle(() => ({ opacity: ring.value, transform: [{ scale: 1.06 - 0.06 * ring.value }] }));

  const plateH = (small ? 30 : 24) * k;
  const body = (
    <>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -18 * k, top: -34 * k, width: 186 * k, height: 170 * k }, halo]}>
        <Image source={LIGHT} style={StyleSheet.absoluteFill} accessible={false} />
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: -26 * k, width: 150 * k, height: 118 * k, overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', left: (ollie ? 9 : 18) * k, top: (ollie ? 12 : 26) * k }, student]}>
          <Image source={picture} contentFit="contain" style={ollie ? { width: 118 * k, height: 134 * k } : { width: 96 * k, height: 96 * k }} accessible={false} />
        </Animated.View>
      </View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 14 * k }, beam]}>
        <LampCone k={k} />
      </Animated.View>
      <Lamp k={k} />
      <OpenBook k={k} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 8 * k, top: 60 * k }, mug]}>
        <Cup k={k} />
      </Animated.View>
      <View style={{ position: 'absolute', left: 8 * k, top: 101 * k, width: 134 * k, height: 33 * k, borderBottomLeftRadius: 10 * k, borderBottomRightRadius: 10 * k, backgroundColor: '#d98a3c' }} />
      <View style={{ position: 'absolute', left: 0, top: 89 * k, width: 150 * k, height: 12 * k, borderRadius: 6 * k, backgroundColor: '#f7b768' }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: (small ? 103 : 106) * k, alignItems: 'center' }}>
        <View style={{ maxWidth: 128 * k, minWidth: plate ? undefined : 44 * k, height: plateH, justifyContent: 'center', paddingHorizontal: (small ? 7 : 9) * k, borderRadius: 8 * k, backgroundColor: you ? '#FFC93C' : '#ffffff' }}>
          <T size={(small ? 22 : 15) * k} lh={(small ? 26 : 20) * k} w="900" color={you ? '#3f2f00' : '#191930'} maxFontSizeMultiplier={1} numberOfLines={1}>
            {plate}
          </T>
        </View>
      </View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -2 * k, top: 8 * k, width: 154 * k, height: 132 * k, borderWidth: 4, borderColor: '#FFC93C', borderRadius: 22 * k }, chosen]} />
    </>
  );
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 150 * k, height: 134 * k, transformOrigin: '50% 100%' }, place]}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected }}
          onPress={() => {
            haptic.select();
            onPress();
          }}
          style={StyleSheet.absoluteFill}
        >
          {body}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={label} style={StyleSheet.absoluteFill}>
          {body}
        </View>
      )}
    </Animated.View>
  );
});
