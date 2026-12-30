import { Image } from 'expo-image';
import { memo } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { studentPicture } from '@/components/room/students';

import type { Paint } from './look';

function Wheel({ x, s, roll }: { x: number; s: number; roll: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${roll.value * 1440}deg` }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: (x - 9) * s, top: 43 * s, width: 18 * s, height: 18 * s }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 18 18">
        <Circle cx={9} cy={9} r={9} fill="#22203a" />
        <Circle cx={9} cy={9} r={4} fill="#ffffff" />
        <Path d="M9 2v3" stroke="#ffffff" strokeWidth={2} />
      </Svg>
    </Animated.View>
  );
}

/** A student in their kart, 84 x 62 in the design. `roll` goes from 0 to 1 while it drives: the wheels turn and the driver shakes. */
export const Kart = memo(function Kart({ avatar, paint, s, roll, faded }: { avatar: string | null; paint: Paint; s: number; roll: SharedValue<number>; faded?: boolean }) {
  const shake = useAnimatedStyle(() => ({ transform: [{ translateY: roll.value > 0 && roll.value < 1 ? -1 - Math.sin(roll.value * 60) : 0 }] }));
  return (
    <View style={{ width: 84 * s, height: 62 * s, opacity: faded ? 0.5 : 1 }}>
      <Animated.View style={[{ position: 'absolute', left: 16 * s, top: 0, width: 46 * s, height: 42 * s, overflow: 'hidden' }, shake]}>
        <Image source={studentPicture(avatar)} contentFit="contain" style={{ width: 46 * s, height: 46 * s }} accessible={false} accessibilityIgnoresInvertColors />
      </Animated.View>
      <Svg width={84 * s} height={62 * s} viewBox="0 0 84 62" style={{ position: 'absolute' }}>
        <Path d="M3 28h9l5 9h46c10 0 17 5 18 13H4z" fill={paint.bg} />
        <Path d="M4 50h77v3H4z" fill={paint.lip} />
        <Path d="M62 37c10 0 17 5 18 9H66z" fill="#ffffff" opacity={0.45} />
        <Rect x={0} y={24} width={15} height={5} rx={2.5} fill={paint.lip} />
      </Svg>
      <Wheel x={20} s={s} roll={roll} />
      <Wheel x={64} s={s} roll={roll} />
    </View>
  );
});
