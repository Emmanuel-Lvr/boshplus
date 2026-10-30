import { View } from 'react-native';

import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import type { MasteryRow } from '@/data/profile';
import { colors } from '@/theme';

/**
 * One subject on the Profile screen: its name and status badge, the score, a progress bar and the counts under it.
 *
 * Subject names and scores are long ("Mathematics (GCE A-Level)", "17% Lesson quizzes"), so the name and badge share the
 * space the score leaves and wrap onto a second line when they must; the score never shrinks. Without this the three
 * items sat in one non-wrapping row and ran off the right edge of the card.
 */
export function MasteryRowView({ row: m }: { row: MasteryRow }) {
  const tone = m.weak ? colors.error : colors['on-surface'];
  return (
    <View className="gap-1.5">
      <View className="flex-row items-start justify-between gap-2">
        <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
          <Text variant="label-lg" className="shrink">
            {m.name}
          </Text>
          <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: m.weak ? colors['error-container'] : colors['surface-container'] }}>
            <Text variant="label-sm" weight={m.weak ? '700' : undefined} style={{ color: m.weak ? colors.error : colors['on-surface-variant'] }}>
              {m.badge}
            </Text>
          </View>
        </View>
        <Text variant="label-md" weight="900" className="shrink-0" style={{ color: tone }}>
          {m.quiz}
        </Text>
      </View>
      <ProgressBar value={m.pct} height={10} color={m.fill} />
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="body-sm" className="shrink text-on-surface-variant">
          {m.detailLeft}
        </Text>
        <Text variant="body-sm" weight="700" className="shrink-0" style={{ color: tone }}>
          {m.detailRight}
        </Text>
      </View>
    </View>
  );
}
