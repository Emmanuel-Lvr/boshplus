import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { GameIcon } from '@/components/ui/GameIcon';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { resetLabel, secondsUntilMidnight, type MissionTask } from '@/data/home';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { addDays, dayKey } from '@/lib/progress';
import { heldFreezes } from '@/lib/streak-freeze';
import { minutesOf } from '@/lib/study-time';
import { hasReport, reportLine, todayPlan, weeklyReport } from '@/lib/today';
import { useRevisionSummary } from '@/srs/summary';
import { useExamPlan } from '@/lib/useExamPlan';
import { minutesByDay, secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { colors, liftOnDark } from '@/theme';

/** The ticking clock is its own component, so each second re-renders this one line and not the whole card. */
function QuestsLine({ done, total }: { done: number; total: number }) {
  const t = useT();
  const [h, m] = useCountdown(secondsUntilMidnight()).split(':').map(Number);
  return (
    <Text variant="label-md" weight="700" className="text-on-surface-variant">
      {t(total === 1 ? 'today.questOne' : 'today.quests', { done, total, time: resetLabel(h * 3600 + m * 60) })}
    </Text>
  );
}

/** Tints are translucent so one row reads on the light and the dark card. */
const MINT = { tile: 'rgba(16,185,129,0.16)', ink: '#047857' };
const FLAME = { tile: 'rgba(255,143,31,0.16)', ink: '#C25E00' };

/** One daily quest as a compact row: done (ticked and dimmed) or open (a button that starts it). */
function QuestRow({ task, onPress }: { task: MissionTask; onPress?: () => void }) {
  const t = useT();
  const done = task.status.kind === 'done';
  const tone = task.flame ? FLAME : done ? MINT : null;
  const ink = tone ? liftOnDark(tone.ink, 0.45) : colors.primary;
  const current = task.status.kind === 'progress' ? task.status.current : 0;
  const total = task.status.kind === 'progress' ? task.status.total : 0;
  const chip = task.status.kind === 'done' ? task.status.statusLabel : current === 0 ? t('quest.start') : total > 1 ? `${current} / ${total}` : t('quest.continue');
  const label = `${task.title}. ${task.status.kind === 'done' ? task.status.statusLabel : total > 1 ? t('quest.countDone', { current, total }) : t('quest.notDone')}. ${task.detail}`;
  const open = !done && !!onPress;

  const row = (
    <View className="min-h-12 flex-row items-center gap-3">
      <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: tone ? tone.tile : colors['primary-container'] }}>
        <Icon name={done && !task.flame ? 'check_circle' : task.icon} size={22} color={tone ? ink : '#ffffff'} />
      </View>
      <View className="min-w-0 flex-1 gap-px">
        <Text variant="body-md" weight="800" numberOfLines={1} style={done && !task.flame ? { opacity: 0.6 } : undefined}>
          {task.title}
        </Text>
        <Text variant="label-md" weight="700" numberOfLines={1} className="text-on-surface-variant" style={{ fontSize: 12 }}>
          {task.detail}
        </Text>
      </View>
      <View className="rounded-full px-2.5 py-1.5" style={{ backgroundColor: tone ? tone.tile : 'rgba(61,90,254,0.14)' }}>
        <Text variant="label-sm" weight="900" className="uppercase" style={{ color: ink }}>
          {chip}
        </Text>
      </View>
    </View>
  );

  return open ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={() => haptic.tap()} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {row}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label}>
      {row}
    </View>
  );
}

export interface TodayCardProps {
  /** Today's quests; without them the card shows only the study time. */
  tasks?: MissionTask[];
  /** XP earned so far today. */
  xpToday?: number;
  /** Starts an open quest when its row is tapped. */
  onTask?: (id: MissionTask['id']) => void;
}

/**
 * "Today" at a glance: the day's quests, minutes studied against the day's target (the weekly goal spread over seven days),
 * the review cards due and streak freezes held, and a line on last week that opens the study time (or the study plan).
 * What to do next is the Up next card's job, so this card has no big button.
 */
export function TodayCard({ tasks = [], xpToday, onTask }: TodayCardProps) {
  const router = useRouter();
  const t = useT();
  const days = useStudyLog((s) => s.days);
  const weeklyGoal = useStudyLog((s) => s.weeklyGoal);
  const due = useRevisionSummary().due;
  const today = dayKey();
  const frozenDays = useUserStore((s) => s.frozenDays);
  const freezes = useUserStore((s) => heldFreezes(s.freezesEarned, s.frozenDays));
  const lastActive = useUserStore((s) => s.lastActive);
  // Shown until the student studies again: a freeze covered yesterday.
  const savedYesterday = frozenDays.includes(addDays(today, -1)) && lastActive !== today;

  const plan = todayPlan({ minutesToday: minutesOf(secOf(days[today])), weeklyGoal, due, examDays: null });
  const report = weeklyReport(today, minutesByDay(days), weeklyGoal);
  const last = reportLine(report, { up: t('today.up', { n: '{n}' }), down: t('today.down', { n: '{n}' }), same: t('today.same') });
  // With an exam date the link opens the study plan; without one, the study time.
  const planned = !!useExamPlan();
  // The streak has its own place at the top of Home, so its quest is not repeated here.
  const quests = tasks.filter((task) => !task.flame);
  const done = quests.filter((task) => task.status.kind === 'done').length;

  return (
    <Card radius={24} className="gap-3.5 p-space-md">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="min-w-0 shrink">
          <Text variant="headline-sm" weight="800">
            {t('today.title')}
          </Text>
          {quests.length > 0 ? <QuestsLine done={done} total={quests.length} /> : null}
        </View>
        {xpToday !== undefined ? (
          <Pill
            icon="bolt"
            iconSize={16}
            iconColor={colors['on-secondary-container']}
            label={`+${xpToday.toLocaleString('en-US')} XP`}
            variant="label-md"
            weight="900"
            className="gap-1 rounded-full bg-secondary-container px-2.5 py-1.5"
            textClassName="text-on-secondary-container"
          />
        ) : null}
      </View>

      <View className="gap-1.5">
        <View className="flex-row items-baseline gap-1.5">
          <Text variant="display-hero" weight="900" style={{ fontSize: 24, lineHeight: 28, letterSpacing: 0 }}>
            {plan.done}
          </Text>
          <Text variant="body-md" className="text-on-surface-variant">
            {t('today.minutesOf', { n: plan.target })}
          </Text>
        </View>
        <ProgressBar value={plan.percent} height={10} />
        <View className="flex-row items-center gap-1.5">
          <Icon name="trophy" size={18} color={colors.primary} />
          <Text variant="label-md" weight="800" className="flex-1 text-primary">
            {plan.left === 0 ? t('today.met') : plan.done === 0 ? t('today.begin', { n: plan.target }) : plan.left <= 10 ? t('today.almost', { n: plan.left }) : t('today.left', { n: plan.left })}
          </Text>
        </View>
      </View>
      <View className="h-[1.5px] bg-surface-variant" />


      {quests.length > 0 ? (
        <>
          <View className="gap-2">
            {quests.map((task) => (
              <QuestRow key={task.id} task={task} onPress={onTask ? () => onTask(task.id) : undefined} />
            ))}
          </View>
          <View className="h-[1.5px] bg-surface-variant" />
        </>
      ) : null}

      {savedYesterday ? (
        <View className="flex-row items-center gap-2 rounded-lg bg-tertiary-fixed px-3 py-2">
          <GameIcon name="ac_unit" size={18} />
          <Text variant="label-md" weight="700" className="flex-1" style={{ color: colors.tertiary }}>
            {t('freeze.saved')}
          </Text>
        </View>
      ) : null}

      {plan.due > 0 || freezes > 0 ? (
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
              <GameIcon name="ac_unit" size={14} />
              <Text variant="label-sm" weight="700" style={{ color: colors.tertiary }}>
                {freezes === 1 ? t('freeze.held', { n: freezes }) : t('freeze.heldMany', { n: freezes })}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <Pressable accessibilityRole="link" onPress={() => router.push((planned ? '/study-plan' : '/study-time') as never)} hitSlop={6} className="flex-row items-center gap-1.5">
        {last && hasReport(report) ? (
          <>
            <Icon name="insights" size={16} color={colors['on-surface-variant']} />
            <Text variant="body-sm" className="flex-1 text-on-surface-variant" numberOfLines={2}>
              {t('today.lastWeek', { text: last })}
            </Text>
          </>
        ) : (
          <View className="flex-1" />
        )}
        <Text variant="label-md" weight="800" className="text-primary">
          {planned ? t('plan.title') : t('today.details')}
        </Text>
        <Icon name="chevron_right" size={18} color={colors.primary} />
      </Pressable>
    </Card>
  );
}
