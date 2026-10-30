import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { itemsWithProgress, nextItem, type PlanDay } from '@/lib/exam-plan';
import { haptic } from '@/lib/haptics';
import { planItemLabel } from '@/lib/plan-labels';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { useSettingsStore } from '@/store/settings';
import { colors } from '@/theme';

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const STATE_ICON = { done: 'check_circle', missed: 'error', today: 'radio_button_checked', upcoming: 'radio_button_unchecked', exam: 'flag' } as const;

/** The exam-countdown plan: today's list with a Start button, then every week to the exam, day by day. */
export default function StudyPlanScreen() {
  const router = useRouter();
  const t = useT();
  const locale = useSettingsStore((s) => (s.language === 'fr' ? 'fr-FR' : 'en-GB'));
  const plan = useExamPlan();
  const [week, setWeek] = useState(0);

  const open = (item: Parameters<typeof planItemHref>[0]) => {
    const href = planItemHref(item);
    if (href) {
      haptic.tap();
      router.push(href as never);
    }
  };

  if (!plan) {
    return (
      <Screen header={<FlowHeader title={t('plan.title')} />} headerPadding={8} tabBar={false} bottomPad={32}>
        <View className="gap-space-md px-gutter pt-space-md">
          <Surface className="items-center gap-2 rounded-xl bg-surface-container-lowest p-space-lg">
            <Icon name="event" size={36} color={colors.primary} />
            <Text variant="headline-sm" className="text-center">
              {t('plan.noExamTitle')}
            </Text>
            <Text variant="body-sm" className="text-center text-on-surface-variant">
              {t('plan.noExamBody')}
            </Text>
            <View className="mt-2 self-stretch">
              <TactileButton label={t('plan.noExamCta')} radius={12} labelWeight="800" onPress={() => router.push('/academic-profile')} />
            </View>
          </Surface>
        </View>
      </Screen>
    );
  }

  const shown = plan.weeks[Math.min(week, plan.weeks.length - 1)];
  const today = plan.today;
  const next = nextItem(today);
  const phaseText = plan.phase === 'foundation' ? t('plan.phaseFoundation') : plan.phase === 'revision' ? t('plan.phaseRevision') : t('plan.phaseSprint');
  const dayName = (key: string, options: Intl.DateTimeFormatOptions) => parse(key).toLocaleDateString(locale, options);

  return (
    <Screen header={<FlowHeader title={t('plan.title')} />} headerPadding={8} tabBar={false} bottomPad={32}>
      <View className="gap-space-md px-gutter pb-space-xl pt-space-sm">
        <Reveal index={0}>
          <Surface className="gap-1 rounded-xl bg-surface-container-lowest p-space-md">
            <Text variant="headline-md">{plan.daysLeft === 0 ? t('plan.examToday') : plan.daysLeft === 1 ? t('plan.dayToExam') : t('plan.daysToExam', { n: plan.daysLeft })}</Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {phaseText}
            </Text>
          </Surface>
        </Reveal>

        {today && today.state !== 'exam' ? (
          <Reveal index={1}>
            <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
              <View className="flex-row items-center justify-between">
                <Text variant="headline-sm">{t('plan.today')}</Text>
                <Text variant="label-md" weight="700" className="text-on-surface-variant">
                  {t('plan.minutes', { n: today.studied })} / {t('plan.minutes', { n: today.target })}
                </Text>
              </View>
              {itemsWithProgress(today).map((item, i) => (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={planItemLabel(item, t)} accessibilityState={{ checked: item.done }} onPress={() => open(item)} className="min-h-[44px] flex-row items-center gap-2.5">
                  <Icon name={item.done ? 'check_circle' : 'radio_button_unchecked'} size={22} color={item.done ? colors.primary : colors.outline} />
                  <Text variant="body-md" weight={item.done ? '500' : '700'} className="flex-1" style={{ color: item.done ? colors['on-surface-variant'] : colors['on-surface'], textDecorationLine: item.done ? 'line-through' : 'none' }}>
                    {planItemLabel(item, t)}
                  </Text>
                  <Text variant="label-sm" className="text-outline">
                    {t('plan.minutes', { n: item.minutes })}
                  </Text>
                </Pressable>
              ))}
              {next ? (
                <TactileButton label={t('plan.start')} trailingIcon="arrow_forward" radius={12} labelWeight="800" onPress={() => open(next)} />
              ) : (
                <Text variant="label-md" weight="800" className="text-center text-primary">
                  {t('plan.allDone')}
                </Text>
              )}
            </Surface>
          </Reveal>
        ) : null}

        <Reveal index={2}>
          <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
            <View className="flex-row items-center justify-between">
              <Text variant="headline-sm" accessibilityRole="header">
                {t('plan.week', { n: Math.min(week, plan.weeks.length - 1) + 1, total: plan.weeks.length })}
              </Text>
              <View className="flex-row items-center gap-2">
                <WeekButton icon="chevron_left" label={t('plan.prevWeek')} disabled={week <= 0} onPress={() => setWeek(week - 1)} />
                <WeekButton icon="chevron_right" label={t('plan.nextWeek')} disabled={week >= plan.weeks.length - 1} onPress={() => setWeek(week + 1)} />
              </View>
            </View>
            {shown.days.map((day) => (
              <DayRow key={day.date} day={day} t={t} dayLabel={dayName(day.date, { weekday: 'short', day: 'numeric', month: 'short' })} />
            ))}
          </Surface>
        </Reveal>

        <Text variant="body-sm" className="px-1 text-center text-on-surface-variant">
          {t('plan.adapts')}
        </Text>
      </View>
    </Screen>
  );
}

function DayRow({ day, dayLabel, t }: { day: PlanDay; dayLabel: string; t: ReturnType<typeof useT> }) {
  const isToday = day.state === 'today';
  const color = day.state === 'missed' ? colors.error : day.state === 'done' ? colors.primary : day.state === 'exam' ? colors.secondary : colors.outline;
  return (
    <View className="flex-row gap-2.5 rounded-lg p-2" style={{ backgroundColor: isToday ? `${colors.primary}14` : 'transparent' }} accessible accessibilityLabel={`${dayLabel}. ${day.state === 'missed' ? `${t('plan.missed')}. ` : ''}${day.items.map((i) => planItemLabel(i, t)).join(', ')}`}>
      <Icon name={STATE_ICON[day.state]} size={20} color={color} />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center justify-between">
          <Text variant="label-md" weight={isToday ? '900' : '700'}>
            {dayLabel}
          </Text>
          {day.state === 'exam' ? null : (
            <Text variant="label-sm" className="text-outline">
              {t('plan.minutes', { n: day.target })}
            </Text>
          )}
        </View>
        {day.items.map((item, i) => (
          <Text key={i} variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
            {planItemLabel(item, t)}
          </Text>
        ))}
      </View>
    </View>
  );
}

function WeekButton({ icon, label, onPress, disabled }: { icon: string; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={6} className="h-9 w-9 items-center justify-center rounded-full bg-surface-container" style={{ opacity: disabled ? 0.4 : 1 }}>
      <Icon name={icon} size={20} color={colors['on-surface']} />
    </Pressable>
  );
}
