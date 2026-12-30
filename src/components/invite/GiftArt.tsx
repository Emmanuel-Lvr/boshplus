import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { T } from '@/components/kit';

/** The drawn gift of "Invite a friend" (canvas boards 1 to 6): a gold box, and a lid that can leave it. */

const BOW_LEFT = 'M60 34C40 34 28 26 32 14c4-10 22-4 28 20z';
const BOW_RIGHT = 'M60 34c20 0 32-8 28-20-4-10-22-4-28 20z';

const Box = memo(function Box({ size, shadow }: { size: number; shadow: boolean }) {
  return (
    <Svg width={size} height={(size * 124) / 120} viewBox="0 0 120 124">
      {shadow ? <Ellipse cx={60} cy={118} rx={48} ry={6} fill="#000000" opacity={0.16} /> : null}
      <Rect x={14} y={50} width={92} height={66} rx={10} fill="#FFC93C" />
      <Path d="M14 98h92v8a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z" fill="#eeb01c" />
      <Rect x={51} y={50} width={18} height={66} fill="#ff5d7d" />
      <Path d="M18 48h84a4 4 0 0 1 0 9H18a4 4 0 0 1 0-9z" fill="#a86f06" />
    </Svg>
  );
});

const Lid = memo(function Lid({ size }: { size: number }) {
  return (
    <Svg width={size} height={(size * 124) / 120} viewBox="0 0 120 124">
      <Path d={BOW_LEFT} fill="#ff5d7d" />
      <Path d={BOW_RIGHT} fill="#ff5d7d" />
      <Rect x={7} y={34} width={106} height={24} rx={8} fill="#ffd968" />
      <Rect x={51} y={34} width={18} height={24} fill="#ff7a95" />
      <Circle cx={60} cy={31} r={7.5} fill="#d93a5c" />
    </Svg>
  );
});

/** `lid` moves the lid (an animated style). */
export function Gift({ size, lid, shadow = true, style }: { size: number; lid?: StyleProp<AnimatedStyle<ViewStyle>>; shadow?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessible={false} pointerEvents="none" style={[{ width: size, height: (size * 124) / 120 }, style]}>
      <Box size={size} shadow={shadow} />
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, lid]}>
        <Lid size={size} />
      </Animated.View>
    </View>
  );
}

/** A little gold pass: "3 days / Premium". */
export function Pass({ days, width = 74 }: { days: string; width?: number }) {
  return (
    <View style={{ width, height: (width * 44) / 74, borderRadius: 10, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 0 0 #d9a313' }}>
      <T w="900" size={14} lh={17} color="#4a3700" maxFontSizeMultiplier={1}>
        {days}
      </T>
      <T w="800" size={11} lh={13} color="#4a3700" maxFontSizeMultiplier={1}>
        Premium
      </T>
    </View>
  );
}

export const Heart = memo(function Heart({ size, color = '#ff5d7d' }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 20S4 14.5 4 9.2A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 20 9.2C20 14.5 12 20 12 20z" fill={color} />
    </Svg>
  );
});

/** Pale rays behind a gift, brightest near the middle. */
export const PaleRays = memo(function PaleRays({ size, opacity = 0.3 }: { size: number; opacity?: number }) {
  const c = size / 2;
  const d = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    const b = ((i * 30 + 13) * Math.PI) / 180;
    return `M${c} ${c}L${c + c * Math.cos(a)} ${c + c * Math.sin(a)}L${c + c * Math.cos(b)} ${c + c * Math.sin(b)}Z`;
  }).join('');
  return (
    <Svg width={size} height={size}>
      <Path d={d} fill="#ffffff" opacity={opacity} />
    </Svg>
  );
});
