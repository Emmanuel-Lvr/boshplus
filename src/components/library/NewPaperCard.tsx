import { ActivityIndicator, Pressable, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { colors } from '@/theme';

export interface NewPaperOption {
  subjectId: string;
  name: string;
  /** The number the next paper in this series gets. */
  number: number;
  /** Needs Premium before it can be written. */
  locked: boolean;
}

export interface NewPaperCardProps {
  options: NewPaperOption[];
  /** The subject being written right now, or null. */
  writing: string | null;
  onWrite: (option: NewPaperOption) => void;
}

/** Asks Ollie to write a new exam-style paper for one of the student's subjects. */
export function NewPaperCard({ options, writing, onWrite }: NewPaperCardProps) {
  const t = useT();
  const busy = writing !== null;
  const active = options.find((o) => o.subjectId === writing);
  return (
    <Card lip={colors['tertiary-fixed-dim']} radius={20} className="gap-3 p-space-md">
      <View className="flex-row items-center gap-3">
        <View className="h-11 w-11 items-center justify-center rounded-xl bg-tertiary-fixed">
          <Icon name="auto_awesome" size={24} color={colors.tertiary} />
        </View>
        <View className="min-w-0 flex-1">
          <Text variant="headline-sm" weight="800">
            {t('papers.newTitle')}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            {t('papers.newBody')}
          </Text>
        </View>
      </View>

      {busy ? (
        <View accessibilityRole="progressbar" accessibilityLabel={t('papers.writingA11y', { subject: active?.name ?? '' })} className="flex-row items-center gap-3 rounded-2xl bg-surface-container-low p-3">
          <ActivityIndicator color={colors.tertiary} />
          <Text variant="label-md" weight="700" className="min-w-0 flex-1">
            {t('papers.writing', { subject: active?.name ?? '' })}
          </Text>
        </View>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {options.map((o) => (
            <Pressable
              key={o.subjectId}
              accessibilityRole="button"
              accessibilityLabel={t(o.locked ? 'papers.writeA11yLocked' : 'papers.writeA11y', { subject: o.name, n: o.number })}
              onPress={() => onWrite(o)}
              className="flex-row items-center gap-1.5 rounded-full bg-tertiary-fixed px-3.5 py-2"
            >
              <Icon name={o.locked ? 'lock' : 'add'} size={16} color={colors.tertiary} />
              <Text variant="label-md" weight="800" numberOfLines={1} className="shrink text-tertiary">
                {t('papers.paperN', { subject: o.name, n: o.number })}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}
