import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { explainMistakePrompt } from '@/data/tutor-handoff';
import { useT } from '@/i18n';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import type { MistakeEntry } from '@/data/mistakes';
import { colors, isDark, subjects } from '@/theme';

/** One question in the bank: tap to reveal the correct answer and the explanation. */
export function MistakeCard({ entry }: { entry: MistakeEntry }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const { mistake, origin, subject, question } = entry;
  const accent = subjects[subject.key];

  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${subject.name}, ${origin.label}. ${question.prompt}`} onPress={() => {
      haptic.tap();
      setOpen((v) => !v);
    }}>
      <Card lip={colors['outline-variant']} radius={16} className="overflow-hidden p-space-md">
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, backgroundColor: accent.color }} />
        <View className="gap-2.5 pl-1">
          <View className="flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
              <View className="rounded-full px-2.5 py-0.5" style={{ backgroundColor: `${accent.color}1f` }}>
                <Text variant="label-sm" weight="800" style={{ color: accent.edge, letterSpacing: 0.3 }}>
                  {subject.name.toUpperCase()}
                </Text>
              </View>
              <Text variant="label-sm" weight="600" numberOfLines={1} className="shrink text-on-surface-variant" style={{ letterSpacing: 0 }}>
                {origin.label}
              </Text>
            </View>
            {mistake.wrongCount > 1 ? (
              <View className="rounded-full bg-error-container px-2 py-0.5">
                <Text variant="label-sm" weight="800" className="text-on-error-container" style={{ letterSpacing: 0 }}>
                  Missed {mistake.wrongCount}×
                </Text>
              </View>
            ) : null}
          </View>

          <Text variant="body-md" weight="700">
            {question.prompt}
          </Text>

          {open ? (
            <View className="gap-2">
              <View className="flex-row items-start gap-2 rounded-lg p-2.5" style={{ backgroundColor: isDark() ? '#2a1219' : '#fff1f2' }}>
                <Icon name="cancel" size={18} color={colors.error} />
                <Text variant="body-sm" className="flex-1" style={{ color: isDark() ? '#fecdd3' : '#881337' }}>
                  <Text variant="body-sm" weight="800" style={{ color: isDark() ? '#fecdd3' : '#881337' }}>
                    Your answer:{' '}
                  </Text>
                  {question.options[mistake.lastPicked]}
                </Text>
              </View>
              <View className="flex-row items-start gap-2 rounded-lg p-2.5" style={{ backgroundColor: isDark() ? '#10281a' : '#f0fdf4' }}>
                <Icon name="check_circle" size={18} color="#16A34A" />
                <Text variant="body-sm" className="flex-1" style={{ color: isDark() ? '#bbf7d0' : '#14532d' }}>
                  <Text variant="body-sm" weight="800" style={{ color: isDark() ? '#bbf7d0' : '#14532d' }}>
                    Correct answer:{' '}
                  </Text>
                  {question.options[question.correct]}
                </Text>
              </View>
              <Text variant="body-sm" className="text-on-surface-variant" style={{ lineHeight: 19 }}>
                {question.explanation.map((seg) => seg.text).join('')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  haptic.tap();
                  openTutorWith(explainMistakePrompt(question, mistake.lastPicked, language));
                }}
                className="h-10 flex-row items-center justify-center gap-1.5 rounded-xl bg-tertiary-fixed"
              >
                <Icon name="smart_toy" size={18} color={colors['on-tertiary-fixed']} />
                <Text variant="label-md" weight="800" className="text-on-tertiary-fixed">
                  {t('mistakes.explain')}
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View className="flex-row items-center gap-1">
            <Icon name={open ? 'expand_less' : 'expand_more'} size={18} color={colors.primary} />
            <Text variant="label-sm" weight="800" className="text-primary" style={{ letterSpacing: 0 }}>
              {open ? 'Hide answer' : 'Show answer'}
            </Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}
