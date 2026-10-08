import { ActivityIndicator, Pressable, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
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
            Write me a new paper
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            A set of exam-style questions from across your syllabus, each one checked a second time.
          </Text>
        </View>
      </View>

      {busy ? (
        <View accessibilityRole="progressbar" accessibilityLabel={`Professor Ollie is writing your ${active?.name ?? ''} paper`} className="flex-row items-center gap-3 rounded-2xl bg-surface-container-low p-3">
          <ActivityIndicator color={colors.tertiary} />
          <Text variant="label-md" weight="700" className="min-w-0 flex-1">
            {`Ollie is writing your ${active?.name ?? ''} paper. This takes about 20 seconds.`}
          </Text>
        </View>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {options.map((o) => (
            <Pressable
              key={o.subjectId}
              accessibilityRole="button"
              accessibilityLabel={`Write ${o.name} Practice Paper ${o.number}${o.locked ? ', needs Premium' : ''}`}
              onPress={() => onWrite(o)}
              className="flex-row items-center gap-1.5 rounded-full bg-tertiary-fixed px-3.5 py-2"
            >
              <Icon name={o.locked ? 'lock' : 'add'} size={16} color={colors.tertiary} />
              <Text variant="label-md" weight="800" numberOfLines={1} className="shrink text-tertiary">
                {`${o.name} · Paper ${o.number}`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </Card>
  );
}
