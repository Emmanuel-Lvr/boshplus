import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { PopIn } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { colors } from '@/theme';

/**
 * Log In's streak, in one compact row: the flame, "12-day streak · study today to keep it", and seven dots for the
 * last seven days (orange = studied, a dashed ring = today, not yet). Only shown when this phone already knows the
 * streak; a new phone or a new student never sees a made-up one.
 */
export function StreakStrip({ streak, studiedToday }: { streak: number; studiedToday: boolean }) {
  // The streak covers today (if studied) and the days before it, so the filled dots are the last `streak` days.
  const before = Math.min(6, Math.max(0, studiedToday ? streak - 1 : streak));
  const dots = Array.from({ length: 7 }, (_, i) => (i === 6 ? (studiedToday ? 'done' : 'today') : i >= 6 - before ? 'done' : 'missed'));
  const label = `${streak}-day streak. ${studiedToday ? 'You studied today.' : 'Study today to keep it.'}`;
  return (
    <View
      accessible
      accessibilityLabel={label}
      className="mb-4 flex-row items-center gap-2.5 rounded-2xl bg-surface-container-lowest px-3 py-2.5"
      style={{ borderWidth: 1.5, borderColor: colors['surface-container-highest'], boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: 'rgba(255,143,31,0.16)' }}>
        <FlameMark size={22} color="#FF8F1F" />
      </View>
      <View className="min-w-0 flex-1 gap-1.5">
        <Text variant="label-lg" numberOfLines={1}>
          {`${streak}-day streak `}
          <Text variant="label-md" className="text-on-surface-variant">
            {studiedToday ? '· done for today' : '· study today to keep it'}
          </Text>
        </Text>
        <View className="flex-row gap-1.5">
          {dots.map((kind, i) =>
            kind === 'today' ? (
              <View key={i} className="h-4 w-4 rounded-full" style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: '#FF8F1F' }} />
            ) : (
              <PopIn key={i} delay={250 + i * 50}>
                <View className="h-4 w-4 rounded-full" style={{ backgroundColor: kind === 'done' ? '#FF8F1F' : colors['surface-container-highest'] }} />
              </PopIn>
            ),
          )}
        </View>
      </View>
    </View>
  );
}

/** The solid flame of the streak (the outlined icon font has no filled flame). */
export function FlameMark({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path
        fill={color}
        d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67z"
      />
    </Svg>
  );
}
