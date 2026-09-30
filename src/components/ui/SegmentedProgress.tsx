import { View } from 'react-native';

import { colors } from '@/theme';

export interface SegmentedProgressProps {
  total: number;
  filled: number;
  height?: number;
  filledColor?: string;
  emptyColor?: string;
}

/** Lesson-step progress: one pill per step, filled up to the current one. */
export function SegmentedProgress({
  total,
  filled,
  height = 8,
  filledColor = colors['secondary-container'],
  emptyColor = colors['surface-container-highest'],
}: SegmentedProgressProps) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: filled }}
      style={{ flexDirection: 'row', gap: 4, height, width: '100%' }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ flex: 1, borderRadius: 9999, backgroundColor: i < filled ? filledColor : emptyColor }} />
      ))}
    </View>
  );
}
