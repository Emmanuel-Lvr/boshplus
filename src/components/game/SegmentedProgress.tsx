import { View } from 'react-native';

import { segmentStates, type SegmentState } from '@/data/quiz-progress';
import { colors } from '@/theme';

const fill = (s: SegmentState) => ({ correct: '#22c55e', wrong: '#ff4d6d', current: colors.primary, todo: colors['surface-container-high'] })[s];

/**
 * One segment per question: green for a right answer, rose for a wrong one, blue for the question the student is on and grey for the
 * ones still to come. The whole session's history is readable at a glance.
 */
export function SegmentedProgress({ results, total, showCurrent = true }: { results: readonly boolean[]; total: number; showCurrent?: boolean }) {
  const states = segmentStates(results, total, showCurrent);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Question ${Math.min(results.length + 1, total)} of ${total}, ${results.filter(Boolean).length} right so far`}
      className="flex-row"
      style={{ gap: 3 }}
    >
      {states.map((s, i) => (
        <View key={i} style={{ flex: 1, height: s === 'current' ? 10 : 8, borderRadius: 5, backgroundColor: fill(s), alignSelf: 'center' }} />
      ))}
    </View>
  );
}
