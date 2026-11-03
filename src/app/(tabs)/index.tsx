import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { SectionHeader } from '@/components/game/SectionHeader';
import { ChallengeCard } from '@/components/home/ChallengeCard';
import { StatsStrip } from '@/components/home/StatsStrip';
import { TodayCard } from '@/components/home/TodayCard';
import { UpNextCard } from '@/components/home/UpNextCard';
import { PressScale, Reveal } from '@/components/ui/motion';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { FloatingMrOli, MR_OLI_CLEARANCE } from '@/components/tutor/FloatingMrOli';
import { Text } from '@/components/ui/Text';
import { dailyGoalFor, pathInfo } from '@/academic';
import { getActiveCourse } from '@/content';
import {
  dailyChallengeFor,
  examDaysLeft,
  heroFor,
  missionTasks,
  nextStepFor,
  recommendationsFor,
  resumeFor,
  resumeFromPapers,
  todayFor,
  type MissionTask,
  type Recommendation,
} from '@/data/home';
import { resolveMistakes } from '@/data/mistakes';
import { useT, type StringKey } from '@/i18n';
import { nextItem } from '@/lib/exam-plan';
import { planItemLabel } from '@/lib/plan-labels';
import { dayKey } from '@/lib/progress';
import { useRevisionSummary } from '@/srs/summary';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { useGoalCelebration } from '@/lib/useGoalCelebration';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';
import { colors } from '@/theme';

function greeting(now = new Date()): StringKey {
  const h = now.getHours();
  return h < 12 ? 'home.greet.morning' : h < 17 ? 'home.greet.afternoon' : 'home.greet.evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const t = useT();
  useGoalCelebration();
  const progress = useProgress();
  const { name, streak, level, xp, xpForNextLevel } = progress;
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const bestScores = usePapersStore((st) => st.best);
  const sessions = usePapersStore((st) => st.sessions);
  const mistakeItems = useMistakesStore((m) => m.items);
  // The review cards Revise can open on this path (the same count Practice shows).
  const revision = useRevisionSummary();
  const examPlan = useExamPlan();

  const today = todayFor(progress.daily[dayKey()], profile.path);
  const xpToday = today?.xp ?? 0;
  // The course (lessons) of the student's own path; paths without lessons yet offer their past papers instead.
  const course = useMemo(() => getActiveCourse(profile.path, profile.subjects), [profile.path, profile.subjects]);
  const lesson = useMemo(() => (course ? resumeFor(course, progress.lessonIds, t) : null), [course, progress.lessonIds, t]);
  const paper = useMemo(
    () => (course ? null : resumeFromPapers(profile.path, profile.subjects, sessions, bestScores, t)),
    [course, profile.path, profile.subjects, sessions, bestScores, t],
  );
  const lessonDetail = lesson ? (lesson.minutesLeft > 0 ? `${lesson.title} · ~${lesson.minutesLeft} min` : t('home.allLessonsDone')) : undefined;
  const goal = dailyGoalFor(profile);
  const tasks = missionTasks(today, progress.activeToday, !!course, { streak, lessonDetail, goal, t });
  const hero = heroFor({ streak, longestStreak: progress.longestStreak, activeToday: progress.activeToday, hasLessons: !!course, tasks }, t);
  const examDays = examDaysLeft(profile.examDate);
  const mistakeCount = useMemo(() => resolveMistakes(profile.path, mistakeItems).length, [profile.path, mistakeItems]);

  // With an exam date, the next item of today's study plan leads; otherwise the quests do.
  const planNext = nextItem(examPlan?.today ?? null);
  const planHref = planNext ? planItemHref(planNext) : null;
  const step = nextStepFor({
    tasks,
    lesson,
    lessonsDone: progress.lessonIds.length,
    goal,
    answered: today?.questions ?? 0,
    pathShort: info.short,
    plan: planNext && planHref && examPlan?.today ? { item: planNext, label: planItemLabel(planNext, t), href: planHref, studied: examPlan.today.studied, target: examPlan.today.target } : null,
    due: revision.due,
    mistakeCount,
  }, t);
  const openLesson = () => router.push(lesson?.href ?? '/learn');
  const startTask = (id: MissionTask['id']) => (id === 'lesson' ? openLesson() : router.push('/quiz'));

  // Mistakes to fix, weak lessons and fresh papers; a paper in progress first on a path without lessons. Nothing that the Up next card already opens.
  const recs = recommendationsFor({
    path: profile.path,
    course,
    doneIds: progress.lessonIds,
    scores: progress.scores,
    subjectIds: profile.subjects,
    best: bestScores,
    mistakeCount,
    exclude: [step.href, ...(paper ? [paper.href] : [])],
    t,
  });
  const resumePaper: Recommendation[] =
    paper?.started
      ? [{ id: 'resume-paper', subject: paper.subjectLabel, tag: t('home.percentDone', { n: paper.progress }), bg: '#e8ebff', fg: '#183ce6', xp: 0, title: paper.title, minutes: paper.minutesLeft, href: paper.href }]
      : [];
  const powerUps = [...resumePaper, ...recs];
  const challenge = dailyChallengeFor(profile, goal, t);

  return (
    <Screen header={<AppHeader streak={streak} level={level} showStats={false} showBell />} bottomPad={MR_OLI_CLEARANCE} overlay={<FloatingMrOli />}>
      <View className="gap-5 px-gutter pt-space-sm">
        {/* 1. Who and where: the greeting, the exam countdown, and the only stats on the screen */}
        <Reveal index={0} step={60} className="gap-space-sm">
          <View className="gap-1">
            <Text variant="headline-lg-mobile" weight="800" accessibilityRole="header">
              {t(greeting(), { name })}
            </Text>
            {examDays !== null ? (
              <View className="flex-row items-center gap-1.5">
                <Icon name="event" size={16} color={colors.primary} />
                <Text variant="label-md" weight="800" numberOfLines={1} className="shrink text-primary">
                  {examDays === 1 ? t('home.examDay', { short: info.short }) : t('home.examDays', { n: examDays, short: info.short })}
                </Text>
              </View>
            ) : null}
          </View>
          <StatsStrip
            streak={streak}
            activeToday={progress.activeToday}
            totalXp={progress.totalXp}
            xpToday={xpToday}
            level={level}
            xp={xp}
            xpForNextLevel={xpForNextLevel}
          />
        </Reveal>

        {/* 2. The one next step */}
        <Reveal index={1} step={60}>
          <UpNextCard hero={hero} step={step} onPress={() => router.push(step.href as never)} />
        </Reveal>

        {/* 3. Today: the quests and the study time */}
        <Reveal index={2} step={60}>
          <TodayCard tasks={tasks} xpToday={xpToday} onTask={startTask} />
        </Reveal>

        {/* 4. Daily boss quiz */}
        <Reveal index={3} step={60}>
          <ChallengeCard title={challenge.title} xp={challenge.xp} onAccept={() => router.push('/quiz')} />
        </Reveal>

        {/* 5. Quick power-ups: hidden when there is nothing new to suggest */}
        {powerUps.length > 0 ? (
          <Reveal index={4} step={60} className="gap-space-sm">
            <SectionHeader
              title={t('home.powerUps')}
              icon="bolt"
              badge={
                powerUps.some((r) => r.weak) ? (
                  <View className="rounded-full bg-secondary-container px-2.5 py-1">
                    <Text variant="label-sm" weight="900" className="uppercase text-on-secondary-container">
                      {t('home.weakSpots')}
                    </Text>
                  </View>
                ) : undefined
              }
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}>
              {powerUps.map((r) => (
                <PressScale
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.recA11y', { subject: r.subject, title: r.title, n: r.minutes, extra: r.xp ? t('home.recUpTo', { xp: r.xp }) : r.tag })}
                  style={{ width: 210 }}
                  onPressIn={() => haptic.tap()}
                  onPress={() => router.push(r.href)}
                  scaleTo={0.96}
                >
                  <Card lipSize={3} className="gap-2 px-3.5 py-3">
                    <View className="flex-row items-center justify-between gap-1.5">
                      <View className="shrink rounded-md px-2 py-0.5" style={{ backgroundColor: r.bg }}>
                        <Text variant="label-sm" weight="900" numberOfLines={1} className="uppercase" style={{ color: r.fg, fontSize: 11 }}>
                          {r.subject}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <Icon name={r.xp ? 'bolt' : 'replay'} size={14} color={r.xp ? colors.secondary : colors.error} />
                        <Text variant="label-sm" weight="800" className={r.xp ? 'text-secondary' : 'text-error'}>
                          {r.xp ? `+${r.xp} XP` : r.tag}
                        </Text>
                      </View>
                    </View>
                    <Text variant="label-lg" weight="700" numberOfLines={2} style={{ lineHeight: 21 }}>
                      {r.title}
                    </Text>
                    <View className="flex-row items-center gap-1">
                      <Icon name="schedule" size={16} color={colors['on-surface-variant']} />
                      <Text variant="body-sm" className="text-on-surface-variant">
                        {`${r.minutes} min`}
                      </Text>
                    </View>
                  </Card>
                </PressScale>
              ))}
            </ScrollView>
          </Reveal>
        ) : null}
      </View>
    </Screen>
  );
}
