import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Surface } from '@/components/ui/Surface';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { examDaysLeft } from '@/data/home';
import { useT } from '@/i18n';
import { addDays, dayKey } from '@/lib/progress';
import { nextItem } from '@/lib/exam-plan';
import { planItemLabel } from '@/lib/plan-labels';
import { heldFreezes } from '@/lib/streak-freeze';
import { minutesOf } from '@/lib/study-time';
import { dueCount, hasReport, reportLine, todayPlan, weeklyReport } from '@/lib/today';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { useAcademicProfile } from '@/store/academic';
import { useRevisionStore } from '@/store/revision';
import { minutesByDay, secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { colors } from '@/theme';

/**
 * "Today" at a glance: minutes studied against the day's target (the weekly goal spread over seven days), the review cards
 * due, the days left to the exam, and one button for the most useful next thing. A line underneath sums up last week.
 */
export function TodayCard() {
  const router = useRouter();
  const t = useT();
  const profile = useAcademicProfile();
  const days = useStudyLog((s) => s.days);
  const weeklyGoal = useStudyLog((s) => s.weeklyGoal);
  const cards = useRevisionStore((s) => s.cards);
  const today = dayKey();
  const frozenDays = useUserStore((s) => s.frozenDays);
  const freezes = useUserStore((s) => heldFreezes(s.freezesEarned, s.frozenDays));
  const lastActive = useUserStore((s) => s.lastActive);
  // Shown until the student studies again: a freeze covered yesterday.
  const savedYesterday = frozenDays.includes(addDays(today, -1)) && lastActive !== today;

  const plan = todayPlan({ minutesToday: minutesOf(secOf(days[today])), weeklyGoal, due: dueCount(cards, today), examDays: examDaysLeft(profile.examDate) });
  const report = weeklyReport(today, minutesByDay(days), weeklyGoal);
  const last = reportLine(report, { up: t('today.up', { n: '{n}' }), down: t('today.down', { n: '{n}' }), same: t('today.same') });

  // With an exam date there is a plan: the button starts the next thing on today's list. Without one, review comes first, then more study.
  const examPlan = useExamPlan();
  const next = nextItem(examPlan?.today ?? null);
  const nextHref = next ? planItemHref(next) : null;
  const planned = !!examPlan?.today && examPlan.today.state === 'today';
  const go = () => router.push((planned ? (nextHref ?? '/study-plan') : plan.action === 'revise' ? '/revise' : plan.action === 'learn' ? '/learn' : '/study-time') as never);
  const label = planned
    ? next
      ? planItemLabel(next, t)
      : t('today.done')
    : plan.action === 'revise'
      ? plan.due === 1
        ? t('today.reviewOne')
        : t('today.reviewMany', { n: plan.due })
      : plan.action === 'learn'
        ? t('today.learn')
        : t('today.done');

  return (
    <Surface className="gap-space-sm rounded-xl bg-surface-container-lowest p-space-md">
      <View className="flex-row items-center justify-between">
        <Text variant="headline-sm">{t('today.title')}</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push((planned ? '/study-plan' : '/study-time') as never)} hitSlop={8} className="flex-row items-center">
          <Text variant="label-md" className="text-primary">
            {planned ? t('plan.link') : t('today.details')}
          </Text>
          <Icon name="chevron_right" size={18} color={colors.primary} />
        </Pressable>
      </View>

      <View className="flex-row items-baseline gap-1.5">
        <Text variant="display-hero" weight="900" style={{ fontSize: 30, lineHeight: 36, letterSpacing: 0 }}>
          {plan.done}
        </Text>
        <Text variant="body-md" className="text-on-surface-variant">
          {t('today.minutesOf', { n: plan.target })}
        </Text>
        <Text variant="label-md" weight="700" className="ml-auto text-primary">
          {plan.left === 0 ? t('today.met') : t('today.left', { n: plan.left })}
        </Text>
      </View>
      <ProgressBar value={plan.percent} height={10} />

      {savedYesterday ? (
        <View className="flex-row items-center gap-2 rounded-lg bg-tertiary-fixed px-3 py-2">
          <Icon name="ac_unit" size={18} color={colors.tertiary} />
          <Text variant="label-md" weight="700" className="flex-1" style={{ color: colors.tertiary }}>
            {t('freeze.saved')}
          </Text>
        </View>
      ) : null}

      {plan.due > 0 || plan.examDays !== null || freezes > 0 ? (
        <View className="flex-row flex-wrap gap-1.5">
          {plan.due > 0 ? (
            <View className="flex-row items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-1">
              <Icon name="style" size={14} color={colors.primary} />
              <Text variant="label-sm" weight="700" className="text-primary">
                {t('today.due', { n: plan.due })}
              </Text>
            </View>
          ) : null}
          {freezes > 0 ? (
            <View accessible accessibilityLabel={`${freezes === 1 ? t('freeze.held', { n: freezes }) : t('freeze.heldMany', { n: freezes })}. ${t('freeze.how')}`} className="flex-row items-center gap-1 rounded-full bg-tertiary-fixed px-2.5 py-1">
              <Icon name="ac_unit" size={14} color={colors.tertiary} />
              <Text variant="label-sm" weight="700" style={{ color: colors.tertiary }}>
                {freezes === 1 ? t('freeze.held', { n: freezes }) : t('freeze.heldMany', { n: freezes })}
              </Text>
            </View>
          ) : null}
          {plan.examDays !== null ? (
            <View className="flex-row items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-1">
              <Icon name="event" size={14} color={colors.secondary} />
              <Text variant="label-sm" weight="700" className="text-on-secondary-fixed">
                {plan.examDays === 1 ? t('today.examOne') : t('today.exam', { n: plan.examDays })}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <TactileButton label={label} trailingIcon="arrow_forward" radius={12} labelWeight="800" onPress={go} />

      {last && hasReport(report) ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/study-time')} className="flex-row items-center gap-1.5 pt-0.5">
          <Icon name="insights" size={16} color={colors['on-surface-variant']} />
          <Text variant="body-sm" className="flex-1 text-on-surface-variant">
            {t('today.lastWeek', { text: last })}
          </Text>
        </Pressable>
      ) : null}
    </Surface>
  );
}
