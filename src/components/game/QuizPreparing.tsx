import { Image } from 'expo-image';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { PreparedSet } from '@/questions/session';
import type { EnsureStatus } from '@/questions/service';
import { colors } from '@/theme';

/** Shown while the AI writes (or checks) the questions for a quiz. */
export function QuizPreparing({ lesson, unit }: { lesson: boolean; unit: boolean }) {
  const what = lesson ? 'your lesson quiz' : unit ? 'your unit test' : "today's questions";
  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title="Getting ready" />}>
      <View className="items-center gap-space-md px-gutter pt-16" accessibilityRole="progressbar" accessibilityLabel={`Professor Ollie is writing ${what}`}>
        <Image source={images.reading} contentFit="contain" style={{ width: 150, height: 160 }} accessibilityLabel="Professor Ollie reading" />
        <Text variant="headline-sm" weight="800" className="text-center">
          Ollie is writing {what}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          Questions made for you from what you are studying, then checked a second time. This takes a few seconds.
        </Text>
        <ActivityIndicator color={colors.primary} />
      </View>
    </Screen>
  );
}

/** Tells the student where a quiz's questions came from: written by AI and double-checked, or the built-in backup set. */
export function SourceChip({ source, status }: { source: PreparedSet['source']; status: EnsureStatus }) {
  const text =
    source === 'ai'
      ? 'AI-written · checked'
      : source === 'mixed'
        ? 'AI-written + backup'
        : status === 'offline'
          ? 'Backup set · offline'
          : status === 'no-consent'
            ? 'Backup set · AI off'
            : 'Backup set';
  const ai = source !== 'backup';
  return (
    <View accessible accessibilityLabel={text} className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: ai ? colors['tertiary-fixed'] : colors['surface-container-high'] }}>
      <Icon name={ai ? 'auto_awesome' : 'inventory_2'} size={13} color={ai ? colors.tertiary : colors['on-surface-variant']} />
      <Text variant="label-sm" weight="800" style={{ color: ai ? colors.tertiary : colors['on-surface-variant'], letterSpacing: 0.2 }}>
        {text}
      </Text>
    </View>
  );
}
