import { View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { ExamSource } from '@/exam-centre/catalogue';
import { useT, type StringKey } from '@/i18n';

/** Where a paper comes from, on every card and page: an AI paper always says it is not an official paper. */
const LOOK: Record<ExamSource, { icon: string; bg: string; fg: string; label: StringKey }> = {
  official: { icon: 'verified', bg: '#FFF1C9', fg: '#4a3800', label: 'exams.badgeOfficial' },
  typed: { icon: 'keyboard', bg: '#dee0ff', fg: '#001356', label: 'exams.badgeTyped' },
  ai: { icon: 'auto_awesome', bg: '#e8deff', fg: '#20005f', label: 'exams.badgeAi' },
};

export function SourceBadge({ source }: { source: ExamSource }) {
  const t = useT();
  const look = LOOK[source];
  return (
    <View className="flex-row items-center gap-1 self-start rounded-lg px-2 py-1" style={{ backgroundColor: look.bg }}>
      <Icon name={look.icon} size={14} color={look.fg} />
      <Text variant="label-sm" weight="900" className="uppercase" style={{ color: look.fg, letterSpacing: 0.4 }}>
        {t(look.label)}
      </Text>
    </View>
  );
}
