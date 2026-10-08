import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { SectionHeader } from '@/components/game/SectionHeader';
import { StatTile } from '@/components/game/StatTile';
import { ChallengeCard } from '@/components/home/ChallengeCard';
import { LevelCard } from '@/components/home/LevelCard';
import { OllieGreeting } from '@/components/home/OllieGreeting';
import { QuestBoard } from '@/components/home/QuestBoard';
import { StoryQuestCard } from '@/components/home/StoryQuestCard';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { FloatingMrOli, MR_OLI_CLEARANCE } from '@/components/tutor/FloatingMrOli';
import { Text } from '@/components/ui/Text';
import { dailyGoalFor, pathInfo } from '@/academic';
import { getActiveCourse } from '@/content';
import { dailyChallengeFor, examDaysLeft, heroFor, levelTitle, missionTasks, recommendationsFor, resumeFor, resumeFromPapers, streakNote, todayFor, type MissionTask } from '@/data/home';
import { resolveMistakes } from '@/data/mistakes';
import { dayKey } from '@/lib/progress';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';
import { colors, game, liftOnDark } from '@/theme';

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Sections ease in one after another the first time Home appears (skipped when the phone asks for less motion). */
const reveal = (i: number) => FadeInDown.delay(i * 60).duration(360);

export default function HomeScreen() {
  const router = useRouter();
  const progress = useProgress();
  const { name, streak, level, xp, xpForNextLevel } = progress;
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const bestScores = usePapersStore((st) => st.best);
  const sessions = usePapersStore((st) => st.sessions);
  const mistakeItems = useMistakesStore((m) => m.items);

  const today = todayFor(progress.daily[dayKey()], profile.path);
  // The course (lessons) of the student's own path; paths without lessons yet fall back to past papers.
  const course = useMemo(() => getActiveCourse(profile.path, profile.subjects), [profile.path, profile.subjects]);
  const resume = useMemo(
    () => (course ? resumeFor(course, progress.lessonIds) : resumeFromPapers(profile.path, profile.subjects, sessions, bestScores)),
    [course, progress.lessonIds, profile.path, profile.subjects, sessions, bestScores],
  );
  const lessonDetail = resume && course ? (resume.minutesLeft > 0 ? `${resume.title} · ~${resume.minutesLeft} min` : 'All lessons finished: revise in Learn') : undefined;
  const goal = dailyGoalFor(profile);
  const tasks = missionTasks(today, progress.activeToday, !!course, { streak, lessonDetail, goal });
  const complete = tasks.every((t) => t.status.kind === 'done');
  // The button always opens whatever is still left: the lesson first, then the questions.
  const lessonLeft = !!course && tasks.find((t) => t.id === 'lesson')?.status.kind !== 'done';
  const questionsLeft = tasks.find((t) => t.id === 'questions')?.status.kind !== 'done';
  const openLesson = () => router.push(resume?.href ?? '/learn');
  const mission = lessonLeft
    ? { label: 'Start Lesson', go: openLesson }
    : questionsLeft
      ? { label: 'Answer Questions', go: () => router.push('/quiz') }
      : { label: 'Keep Practising', go: () => router.push('/(tabs)/practice') };
  const startTask = (id: MissionTask['id']) => (id === 'lesson' ? openLesson() : router.push('/quiz'));

  const hero = heroFor({ streak, longestStreak: progress.longestStreak, activeToday: progress.activeToday, hasLessons: !!course, tasks });
  const examDays = examDaysLeft(profile.examDate);
  const mistakeCount = useMemo(() => resolveMistakes(profile.path, mistakeItems).length, [profile.path, mistakeItems]);

  // Mistakes to fix, weak lessons and fresh papers. What the Story Quest card already offers is not repeated here.
  const powerUps = useMemo(
    () =>
      recommendationsFor({
        path: profile.path,
        course,
        doneIds: progress.lessonIds,
        scores: progress.scores,
        subjectIds: profile.subjects,
        best: bestScores,
        mistakeCount,
        exclude: resume ? [resume.href] : [],
      }),
    [profile.path, profile.subjects, course, progress.lessonIds, progress.scores, bestScores, mistakeCount, resume],
  );
  const challenge = dailyChallengeFor(profile, goal);
  const rank = levelTitle(level);

  return (
    <Screen header={<AppHeader streak={streak} level={level} />} bottomPad={MR_OLI_CLEARANCE} overlay={<FloatingMrOli />}>
      <View className="gap-space-lg px-gutter pt-space-md">
        {/* 1. Ollie, the student's stats and level */}
        <Animated.View entering={reveal(0)} className="gap-space-md">
          <OllieGreeting greeting={`${greeting()}, ${name}!`} hero={hero} level={level} streak={streak} exam={examDays !== null ? { days: examDays, name: info.short } : null} />
          <View className="flex-row gap-2">
            <StatTile
              icon="local_fire_department"
              iconColor={game.orange}
              tint="255,143,31"
              value={`${streak} ${streak === 1 ? 'Day' : 'Days'}`}
              label={streakNote(streak, progress.activeToday)}
              labelColor={liftOnDark('#C25E00', 0.45)}
            />
            <StatTile icon="military_tech" iconColor={colors.tertiary} tint="124,77,255" value={rank.title} label={`Level ${level}`} labelColor={colors.tertiary} />
            <StatTile
              icon="bolt"
              iconColor={colors.secondary}
              tint="255,201,60"
              value={`${progress.totalXp.toLocaleString('en-US')} XP`}
              label={`+${(today?.xp ?? 0).toLocaleString('en-US')} today`}
              labelColor={colors.secondary}
            />
          </View>
          <LevelCard level={level} xp={xp} xpForNextLevel={xpForNextLevel} />
        </Animated.View>

        {/* 2. Daily quests: each open one is a shortcut that starts it */}
        <Animated.View entering={reveal(1)}>
          <QuestBoard tasks={tasks} xpToday={today?.xp ?? 0} complete={complete} ctaLabel={mission.label} onCta={mission.go} onTask={startTask} />
        </Animated.View>

        {/* 3. The lesson (or paper) the student is up to */}
        {resume ? (
          <Animated.View entering={reveal(2)} className="gap-space-sm">
            <SectionHeader title="Next Story Quest 🗺️" actionLabel={course ? 'All Chapters' : 'All Papers'} onActionPress={() => router.push(course ? '/learn' : '/past-questions')} />
            <StoryQuestCard resume={resume} ctaLabel={course && resume.cta === 'Continue' ? 'Continue Quest' : resume.cta} onPress={() => router.push(resume.href)} />
          </Animated.View>
        ) : null}

        {/* 4. Daily boss quiz */}
        <Animated.View entering={reveal(3)}>
          <ChallengeCard title={challenge.title} description={challenge.description} xp={challenge.xp} onAccept={() => router.push('/quiz')} />
        </Animated.View>

        {/* 5. Quick power-ups: hidden when there is nothing new to suggest */}
        {powerUps.length > 0 ? (
          <Animated.View entering={reveal(4)} className="gap-space-sm">
            <SectionHeader
              title="Quick Power-Ups ⚡"
              badge={
                powerUps.some((r) => r.weak) ? (
                  <View className="rounded-full bg-secondary-container px-2.5 py-1">
                    <Text variant="label-sm" weight="900" className="uppercase text-on-secondary-container">
                      Weak spots
                    </Text>
                  </View>
                ) : undefined
              }
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}>
              {powerUps.map((r) => (
                <Pressable
                  key={r.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.subject}: ${r.title}. ${r.minutes} minutes. ${r.xp ? `Up to ${r.xp} XP.` : r.tag}`}
                  style={{ width: 240 }}
                  onPressIn={() => haptic.tap()}
                  onPress={() => router.push(r.href)}
                >
                  <Card lipSize={3} className="justify-between gap-3 p-3.5">
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <View className="rounded-md px-2 py-0.5" style={{ backgroundColor: r.bg }}>
                          <Text variant="label-sm" weight="900" className="uppercase" style={{ color: r.fg, fontSize: 11 }}>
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
                      <Text variant="label-lg" weight="700" numberOfLines={3} style={{ lineHeight: 22 }}>
                        {r.title}
                      </Text>
                    </View>
                    <View className="flex-row items-center justify-between pt-1">
                      <View className="flex-row items-center gap-1">
                        <Icon name="schedule" size={16} color={colors['on-surface-variant']} />
                        <Text variant="body-sm" className="text-on-surface-variant">
                          {r.minutes} min
                        </Text>
                      </View>
                      <Icon name="chevron_right" size={20} color={colors.primary} />
                    </View>
                  </Card>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        ) : null}
      </View>
    </Screen>
  );
}
