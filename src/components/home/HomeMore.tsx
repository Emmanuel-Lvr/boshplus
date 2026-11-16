import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { getSubject } from '@/academic/subjects';
import { SubjectMark } from '@/components/tutor/SubjectMark';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useT } from '@/i18n';
import { barHeights, weekBars } from '@/lib/home-week';
import { dayKey } from '@/lib/progress';
import { formatDuration, goalPercent, weekMinutes } from '@/lib/study-time';
import { nudgeFor } from '@/league/format';
import { useBoard } from '@/league/useBoard';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useTopicPractice } from '@/store/topicPractice';
import { useTutorStore } from '@/store/tutor';
import { subjectCards } from '@/tutor/home';
import { colors } from '@/theme';

/** One small card of a pair: a tinted icon tile, a title and a line, and one button. */
function MiniCard({ icon, tile, ink, tag, title, meta, cta, tone, onPress }: { icon: string; tile: string; ink: string; tag?: string; title: string; meta: string; cta: string; tone: 'primary' | 'soft'; onPress: () => void }) {
  return (
    <Card radius={20} className="flex-1 gap-2.5 p-3.5">
      <View className="flex-row items-center justify-between">
        <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: tile }}>
          <Icon name={icon} size={22} color={ink} />
        </View>
        {tag ? (
          <View className="rounded-full bg-secondary-fixed px-2 py-1">
            <Text variant="label-sm" weight="900" className="uppercase text-on-secondary-fixed">
              {tag}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="gap-px">
        <Text variant="body-lg" weight="900" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={3}>
          {meta}
        </Text>
      </View>
      <TactileButton label={cta} size="md" tone={tone === 'soft' ? 'soft' : undefined} bgColor={tone === 'soft' ? colors['surface-container'] : undefined} fgColor={tone === 'soft' ? colors.primary : undefined} edgeColor={tone === 'soft' ? colors['surface-container-highest'] : undefined} onPress={onPress} />
    </Card>
  );
}

/** Review cards that are due and mistakes to fix: the two quick wins, each shown only when there is something to do. */
export function ReviewRow({ due, mistakes }: { due: number; mistakes: number }) {
  const router = useRouter();
  const t = useT();
  if (due <= 0 && mistakes <= 0) return null;
  return (
    <View className="flex-row gap-3">
      {due > 0 ? (
        <MiniCard
          icon="event_repeat"
          tile={colors['primary-fixed']}
          ink={colors.primary}
          title={due === 1 ? t('home.review.dueOne') : t('home.review.due', { n: due })}
          meta={t('home.review.dueMeta', { n: Math.max(1, Math.round(due / 2)) })}
          cta={t('home.review.cta')}
          tone="primary"
          onPress={() => router.push('/revise' as never)}
        />
      ) : null}
      {mistakes > 0 ? (
        <MiniCard
          icon="fact_check"
          tile={colors['tertiary-fixed']}
          ink={colors.tertiary}
          title={mistakes === 1 ? t('home.review.mistakeOne') : t('home.review.mistakes', { n: mistakes })}
          meta={t('home.review.mistakeMeta')}
          cta={t('home.review.mistakeCta')}
          tone="soft"
          onPress={() => router.push('/mistakes' as never)}
        />
      ) : null}
    </View>
  );
}

/** The Weekly League card: only for a student who joined, and only once the board has put them on it. */
function LeagueCard() {
  const router = useRouter();
  const t = useT();
  const profile = useAcademicProfile();
  const { board } = useBoard(profile.path);
  const you = board?.you;
  if (!you || you.rank === null) return null;
  return (
    <MiniCard
      icon="trophy"
      tile={colors['secondary-fixed']}
      ink={colors['on-secondary-fixed']}
      title={t('home.league.rank', { n: you.rank })}
      meta={nudgeFor(you)}
      cta={t('home.league.cta')}
      tone="soft"
      onPress={() => router.push('/(tabs)/community' as never)}
    />
  );
}

/** The Daily Trial (five quick questions, always there) beside the Weekly League (only for students who joined). */
export function TrialLeagueRow() {
  const router = useRouter();
  const t = useT();
  const joined = useSettingsStore((s) => s.leagueJoined);
  return (
    <View className="flex-row gap-3">
      <MiniCard
        icon="science"
        tile={colors['tertiary-fixed']}
        ink={colors.tertiary}
        tag={t('home.trial.tag')}
        title={t('home.trial.title')}
        meta={t('home.trial.meta')}
        cta={t('home.trial.cta')}
        tone="primary"
        onPress={() => router.push('/study-tools/trial' as never)}
      />
      {joined ? <LeagueCard /> : null}
    </View>
  );
}

/** A way into Professor Ollie from Home: one tap to the tutor. */
export function AskOllieBar() {
  const router = useRouter();
  const t = useT();
  return (
    <View className="gap-2.5 rounded-[22px] bg-tertiary-fixed p-3.5">
      <View className="gap-px">
        <Text variant="body-lg" weight="900" className="text-on-tertiary-fixed">
          {t('home.ask.title')}
        </Text>
        <Text variant="body-sm" className="text-on-tertiary-fixed-variant">
          {t('home.ask.sub')}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.ask.cta')}
        onPress={() => router.push('/tutor' as never)}
        className="h-12 flex-row items-center justify-between rounded-full bg-surface-container-lowest pl-4 pr-1.5"
        style={({ pressed }) => ({ boxShadow: pressed ? 'none' : `0 3px 0 0 ${colors['surface-container-highest']}`, transform: [{ translateY: pressed ? 3 : 0 }] })}
      >
        <Text variant="body-md" weight="600" className="text-on-surface-variant">
          {t('home.ask.cta')}
        </Text>
        <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-fixed">
          <Icon name="mic" size={20} color={colors.primary} />
        </View>
      </Pressable>
    </View>
  );
}

/** The student's subjects as picture tiles with their progress; a tap opens Ollie on that subject. */
export function SubjectsRow() {
  const router = useRouter();
  const t = useT();
  const profile = useAcademicProfile();
  const history = useTopicPractice((s) => s.history);
  const cards = useMemo(() => subjectCards(profile, Object.values(history)), [profile, history]);
  if (cards.length === 0) return null;
  const open = (id: string) => {
    useTutorStore.getState().setOptions(profile.path, { subject: id });
    router.push('/tutor' as never);
  };
  return (
    <View className="gap-2.5">
      <Text variant="headline-sm" weight="800">
        {t('home.subjects.title')}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 6, gap: 10 }}>
        {cards.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`${getSubject(c.id)?.name ?? c.name}${c.lastTopic ? `, ${t('home.subjects.last', { topic: c.lastTopic })}` : ''}`}
            onPress={() => open(c.id)}
            style={({ pressed }) => ({ width: 120, opacity: pressed ? 0.8 : 1 })}
          >
            <Card radius={18} lipSize={3} className="gap-1.5 p-2.5">
              <SubjectMark subjectId={c.id} size={44} />
              <Text variant="label-md" weight="900" numberOfLines={2} style={{ minHeight: 34 }}>
                {c.name}
              </Text>
              <Text variant="label-sm" weight="700" numberOfLines={1} className="text-on-surface-variant" style={{ textTransform: 'none' }}>
                {c.lastTopic ? t('home.subjects.last', { topic: c.lastTopic }) : t('home.subjects.new')}
              </Text>
              {c.progress !== null ? <ProgressBar value={Math.round(c.progress * 100)} height={6} /> : null}
            </Card>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** This week: minutes against the weekly goal, one bar per day, and a line that says how far to go. */
export function WeekCard() {
  const t = useT();
  const days = useStudyLog((s) => s.days);
  const goal = useStudyLog((s) => s.weeklyGoal);
  const language = useSettingsStore((s) => s.language);
  const today = dayKey();
  const perDay = useMemo(() => minutesByDay(days), [days]);
  const done = weekMinutes(today, perDay);
  const left = Math.max(0, goal - done);
  const bars = weekBars(today, perDay);
  const heights = barHeights(bars);
  const letters = language === 'fr' ? ['L', 'M', 'M', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <View className="gap-2.5">
      <Text variant="headline-sm" weight="800">
        {t('home.week.title')}
      </Text>
      <Card radius={20} className="gap-3 p-3.5">
        <View className="flex-row flex-wrap items-baseline gap-x-1.5">
          <Text variant="stats-counter" weight="900">
            {formatDuration(done)}
          </Text>
          <Text variant="label-md" weight="700" className="text-on-surface-variant">
            {t('home.week.of', { goal: formatDuration(goal) })}
          </Text>
        </View>
        <ProgressBar value={goalPercent(done, goal)} height={8} />
        <View className="flex-row items-center gap-1.5">
          <Icon name={left === 0 ? 'trophy' : 'flag'} size={18} color={colors.primary} />
          <Text variant="label-md" weight="800" className="flex-1 text-primary">
            {left === 0 ? t('home.week.goalMet') : t('home.week.goalLeft', { time: formatDuration(left) })}
          </Text>
        </View>
        <View className="h-[84px] flex-row items-end justify-between pt-1">
          {bars.map((b, i) => (
            <View key={b.day} className="items-center gap-1.5" style={{ width: 32 }} accessible accessibilityLabel={`${letters[i]}, ${formatDuration(b.minutes)}`}>
              <View style={{ width: 20, height: heights[i], borderRadius: 10, backgroundColor: b.minutes > 0 ? (b.isToday ? colors.primary : colors['primary-container']) : colors['primary-fixed'] }} />
              <Text variant="label-sm" weight="800" style={{ color: b.isToday ? colors.primary : colors['on-surface-variant'] }}>
                {letters[i]}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}
