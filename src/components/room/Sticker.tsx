import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { cubic, kf } from '@/components/moments/kit';
import type { Cheer } from '@/rooms/constants';

import { CheerPicture } from './art';

const FLIGHT_MS = 1500;
const SIZE = 36;

/**
 * A cheer on the corner of a desk, where it stays until the break. A new one flies there in an arc (`from`, in the scene's own
 * points) and lands with a small squash; one that was already there when the room opened, or came with others, is just there.
 */
export const Sticker = memo(function Sticker({ kind, x, y, scale, from }: { kind: Cheer; x: number; y: number; scale: number; from: { x: number; y: number } | null }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm || !from ? FLIGHT_MS : 0);
  useEffect(() => {
    if (!calm && from) v.value = withTiming(FLIGHT_MS, { duration: FLIGHT_MS, easing: Easing.linear });
    // Only its first look decides whether it flies.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dx = from ? from.x - x : 0;
  const dy = from ? from.y - y : 0;
  const peak = Math.min(dy, 0) - 70;
  const style = useAnimatedStyle(() => {
    const p = v.value / FLIGHT_MS;
    const up = cubic(0.2, 0.6, 0.4, 1, Math.min(1, p / 0.48));
    const fall = cubic(0.6, 0, 0.8, 0.5, Math.min(1, Math.max(0, (p - 0.48) / 0.38)));
    const top = p < 0.48 ? dy + (peak - dy) * up : peak * (1 - fall);
    const hop = kf(p * 100, 100, [[86, 0], [94, -5], [100, 0]]);
    const grow = kf(p * 100, 100, [[0, 0.85], [48, 1.35], [86, 1], [100, 1]]);
    return {
      transform: [
        { translateX: dx * (1 - p) },
        { translateY: top + hop },
        { rotate: `${kf(p * 100, 100, [[0, 0], [48, -10], [86, 0]])}deg` },
        { scaleX: grow },
        { scaleY: grow * kf(p * 100, 100, [[48, 1], [86, 0.8], [94, 1]]) },
      ],
    };
  });
  return (
    <Animated.View exiting={FadeOut.duration(500)} pointerEvents="none" style={{ position: 'absolute', left: x - SIZE / 2, top: y - SIZE / 2 }}>
      <Animated.View style={style}>
        <View style={{ transform: [{ scale: Math.max(0.8, scale) }] }}>
          <CheerPicture kind={kind} size={SIZE} />
        </View>
      </Animated.View>
    </Animated.View>
  );
});

/** Where a cheer sits on a desk, in the scene's points. */
export const stickerSpot = (spot: { x: number; y: number; scale: number }) => ({ x: spot.x - 55 * spot.scale, y: spot.y - 68 * spot.scale });
