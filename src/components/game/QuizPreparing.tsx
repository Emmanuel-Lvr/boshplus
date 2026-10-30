import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Float } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import type { PreparedSet } from '@/questions/session';
import type { EnsureStatus } from '@/questions/service';
import { colors } from '@/theme';

const STEP_MS = 2400;

/**
 * Shown while the AI writes (or checks) the questions for a quiz. The three steps are the real pipeline (read the material, write
 * the questions, check every answer a second time); they advance on a timer, because the server reports no progress, and the last
 * one keeps working until the questions arrive. Never a percentage, which would be a made-up number.
 */
export function QuizPreparing({ lesson, unit, revise = false }: { lesson: boolean; unit: boolean; revise?: boolean }) {
  const what = revise ? 'your revision questions' : lesson ? 'your lesson quiz' : unit ? 'your unit test' : "today's questions";
  const steps = [
    revise ? 'Looking at the lessons you finished' : lesson ? 'Reading your lesson' : unit ? 'Reading the whole unit' : 'Picking from what you have learned',
    'Writing questions just for you',
    'Checking every answer a second time',
  ];
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (active >= steps.length - 1) return;
    const id = setTimeout(() => setActive((n) => n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [active, steps.length]);

  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title="Getting ready" />}>
      <View className="items-center gap-space-md px-gutter pt-12" accessibilityRole="progressbar" accessibilityLabel={`Professor Ollie is writing ${what}`}>
        <Float>
          <Image source={images.reading} contentFit="contain" style={{ width: 150, height: 160 }} accessibilityLabel="Professor Ollie reading" />
        </Float>
        <Text variant="headline-sm" weight="800" className="text-center">
          Ollie is writing {what}
        </Text>
        <View className="w-full max-w-[420px] gap-space-xs rounded-xl bg-surface-container-low p-space-md">
          {steps.map((label, i) => {
            const done = i < active;
            const current = i === active;
            return (
              <View key={label} className="flex-row items-center gap-space-sm" style={{ opacity: done || current ? 1 : 0.45 }}>
                <View className="h-7 w-7 items-center justify-center">
                  {done ? <Icon name="check_circle" size={22} color="#16a34a" /> : current ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name="radio_button_unchecked" size={22} color={colors.outline} />}
                </View>
                <Text variant="body-md" weight={current ? '700' : undefined} className={done ? 'text-on-surface-variant' : 'text-on-surface'}>
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
        <Text variant="body-sm" className="text-center text-on-surface-variant">
          Made for you from what you are studying. This takes a few seconds.
        </Text>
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
