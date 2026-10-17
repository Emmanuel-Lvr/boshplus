import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components/ui/Text';

/** A ring that fills as the student climbs towards the next level, with the level number in the middle. Drawn for a dark card. */
export function LevelRing({ percent, level, size = 72, stroke = 7 }: { percent: number; level: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, percent));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={`Level ${level}, ${Math.round(pct)}% to the next level`} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.16)" strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#4FD1C5" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} fill="none" />
      </Svg>
      <Text variant="label-sm" weight="700" style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10, lineHeight: 12 }}>
        LEVEL
      </Text>
      <Text variant="headline-sm" weight="900" style={{ color: '#ffffff', lineHeight: 24 }}>
        {level}
      </Text>
    </View>
  );
}
