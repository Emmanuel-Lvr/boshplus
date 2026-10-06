import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { images } from '@/assets';
import { SectionHeader } from '@/components/game/SectionHeader';
import { StatTile } from '@/components/game/StatTile';
import { TaskRow } from '@/components/game/TaskRow';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Glow } from '@/components/ui/motion';
import { Pill } from '@/components/ui/Pill';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { FloatingMrOli, MR_OLI_CLEARANCE } from '@/components/tutor/FloatingMrOli';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { pathInfo } from '@/academic';
import { getActiveCourse } from '@/content';
import { dailyChallengeFor, missionTasks, recommendationsFor, resumeFor, resumeFromPapers, secondsUntilMidnight, todayFor } from '@/data/home';
import { dayKey } from '@/lib/progress';
import { useAcademicProfile } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useProgress } from '@/store/user';
import { colors, game, inkOnSurface } from '@/theme';

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const progress = useProgress();
  const { name, streak, level, xp, xpForNextLevel } = progress;
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const bestScores = usePapersStore((st) => st.best);
  const sessions = usePapersStore((st) => st.sessions);
  const today = todayFor(progress.daily[dayKey()], profile.path);
  // The course (lessons) of the student's own path; paths without lessons yet fall back to past papers.
  const course = getActiveCourse(profile.path, profile.subjects);
  const resumeCourse = course ? resumeFor(course, progress.lessonIds) : resumeFromPapers(profile.path, profile.subjects, sessions, bestScores);
  const recommended = recommendationsFor({ path: profile.path, course, doneIds: progress.lessonIds, scores: progress.scores, subjectIds: profile.subjects, best: bestScores });
  const dailyChallenge = dailyChallengeFor(profile);
  const tasks = missionTasks(today, progress.activeToday, !!course);
  // The button always opens whatever is still left: the lesson first, then the questions.
  const lessonLeft = !!course && tasks.find((t) => t.id === 'lesson')?.status.kind !== 'done';
  const questionsLeft = tasks.find((t) => t.id === 'questions')?.status.kind !== 'done';
  const mission = lessonLeft
    ? { label: 'Start Lesson', go: () => router.push(resumeCourse?.href ?? '/learn') }
    : questionsLeft
      ? { label: 'Answer Questions', go: () => router.push('/quiz') }
      : { label: 'Mission Complete · Keep Practising', go: () => router.push('/(tabs)/practice') };
  const countdown = useCountdown(secondsUntilMidnight());
  const levelPct = (xp / xpForNextLevel) * 100;

  return (
    <Screen header={<AppHeader streak={streak} level={level} />} bottomPad={MR_OLI_CLEARANCE} overlay={<FloatingMrOli />}>
      <View className="gap-space-lg px-gutter pt-space-md">
        {/* 1. Greeting + status */}
        <View className="gap-space-md">
          <View className="flex-row items-center justify-between gap-space-sm">
            <View className="min-w-0 flex-1">
              <Text variant="label-sm" className="uppercase tracking-wider text-primary">
                {info.label}
              </Text>
              <Text variant="headline-lg-mobile" numberOfLines={1}>
                {greeting()}, {name} 👋
              </Text>
            </View>
            {/* The full-pose mascot, uncropped: the head-only avatar was clipped by its circle. */}
            <View className="items-center justify-center" style={{ height: 64, width: 58 }}>
              <Image source={images.mascot} contentFit="contain" style={{ height: 64, width: 58 }} accessibilityLabel="Mascot" />
              <View className="absolute bottom-0 right-0 h-4 w-4 items-center justify-center rounded-full bg-primary-container">
                <Icon name="verified" size={10} color={colors['on-primary']} />
              </View>
            </View>
          </View>

          <View className="flex-row gap-2">
            <StatTile icon="local_fire_department" iconColor={game.orange} value={`${streak}-day`} label="Streak" />
            <StatTile icon="military_tech" iconColor={colors.tertiary} value={`Lvl ${level}`} label="Rank" />
            <StatTile icon="bolt" iconColor={colors.secondary} value={xp.toLocaleString('en-US')} label="XP" />
          </View>

          <Card lipSize={3} radius={12} className="gap-2 p-3.5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Text variant="label-md" weight="800" className="tracking-wide">
                  LEVEL {level}
                </Text>
                <Text variant="label-md" weight="700" className="text-outline-variant">
                  ·
                </Text>
                <Text variant="label-md" weight="700" className="text-primary">
                  {xp.toLocaleString('en-US')} / {xpForNextLevel.toLocaleString('en-US')} XP
                </Text>
              </View>
              <Text variant="label-sm" weight="600" className="text-on-surface-variant">
                {xpForNextLevel - xp} XP to Lvl {level + 1}
              </Text>
            </View>
            <ProgressBar
              value={levelPct}
              height={12}
              inset={2}
              gloss
              gradient={[colors['primary-container'], colors.primary, colors.tertiary]}
            />
          </Card>
        </View>

        {/* 2. Today's mission */}
        <Card
          radius={24}
          lip="#d5d8e8"
          soft="0 12px 24px rgba(24,60,230,0.06)"
          className="gap-space-md overflow-hidden p-space-md"
        >
          <Glow color="rgba(24,60,230,0.05)" size={160} style={{ position: 'absolute', right: -48, top: -48 }} />
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-space-xs">
              <Icon name="flag" size={24} color={colors['primary-container']} />
              <Text variant="headline-sm">Today&apos;s Mission</Text>
            </View>
            <Pill
              icon="bolt"
              iconSize={16}
              iconColor={colors['on-secondary-container']}
              label={`+${today?.xp ?? 0} XP today`}
              variant="label-md"
              weight="900"
              className="gap-1 rounded-full bg-secondary-container px-2.5 py-1"
              textClassName="text-on-secondary-container"
            />
          </View>
          <View className="gap-2.5">
            {tasks.map((t) => (
              <TaskRow key={t.id} title={t.title} status={t.status} />
            ))}
          </View>
          <TactileButton label={mission.label} trailingIcon="arrow_forward" onPress={mission.go} />
        </Card>

        {/* 3. Resume progress */}
        <View className="gap-space-xs">
          <SectionHeader title="Resume Progress" actionLabel={course ? 'All Courses' : 'All Papers'} onActionPress={() => router.push(course ? '/learn' : '/past-questions')} />
          {resumeCourse ? (
          <Card className="gap-3 overflow-hidden p-space-md">
            <View className="absolute bottom-0 left-0 top-0 w-1.5" style={{ backgroundColor: resumeCourse.accent }} />
            <View className="flex-row items-center justify-between pl-1">
              <Pill
                icon={resumeCourse.icon}
                iconColor={inkOnSurface(resumeCourse.tintText)}
                label={resumeCourse.subjectLabel}
                weight="900"
                uppercase
                className="gap-1.5 rounded-full px-2.5 py-0.5"
                textStyle={{ color: inkOnSurface(resumeCourse.tintText) }}
                textClassName=""
              />
              <Text variant="label-md" weight="700" className="text-on-surface-variant">
                {resumeCourse.progress}%
              </Text>
            </View>
            <View className="gap-0.5 pl-1">
              <Text variant="headline-sm" weight="800">
                {resumeCourse.title}
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {resumeCourse.subtitle}
              </Text>
            </View>
            <View className="pl-1">
              <ProgressBar value={resumeCourse.progress} color={resumeCourse.accent} />
            </View>
            <View className="flex-row items-center justify-between pl-1 pt-1">
              <View className="flex-row items-center gap-1.5">
                <Icon name="timer" size={18} color={colors['on-surface-variant']} />
                <Text variant="label-sm" weight="600" className="text-on-surface-variant">
                  ~{resumeCourse.minutesLeft} mins left
                </Text>
              </View>
              <TactileButton
                label={resumeCourse.cta}
                tone="pill"
                size="sm"
                fullWidth={false}
                labelWeight="800"
                trailingIcon="play_arrow"
                onPress={() => router.push(resumeCourse.href)}
              />
            </View>
          </Card>
          ) : null}
        </View>

        {/* 4. Recommended */}
        <View className="gap-space-sm">
          <SectionHeader
            title="Recommended for You"
            badge={
              <View className="rounded-full bg-surface-variant px-2 py-0.5">
                <Text variant="label-sm" weight="700" className="text-on-surface-variant" style={{ fontSize: 11 }}>
                  Weak Areas
                </Text>
              </View>
            }
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16 }}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 12 }}
          >
            {recommended.map((r) => (
              <Pressable key={r.id} accessibilityRole="button" style={{ width: 240 }} onPressIn={() => haptic.tap()} onPress={() => router.push(r.href)}>
                <Card lipSize={3} className="justify-between gap-3 p-3.5">
                  <View className="gap-2">
                    <View className="flex-row items-center justify-between">
                      <View className="rounded-md px-2 py-0.5" style={{ backgroundColor: r.bg }}>
                        <Text variant="label-sm" weight="900" className="uppercase" style={{ color: r.fg, fontSize: 11 }}>
                          {r.subject}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-1">
                        <Icon name="bolt" size={14} color={colors.secondary} />
                        <Text variant="label-sm" weight="800" className="text-secondary">
                          {r.xp ? `+${r.xp} XP` : r.tag}
                        </Text>
                      </View>
                    </View>
                    <Text variant="label-lg" weight="700" style={{ lineHeight: 22 }}>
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
        </View>

        {/* 5. Daily challenge */}
        <Card lip={colors['tertiary-fixed-dim']} className="gap-3 overflow-hidden p-space-md">
          <View className="flex-row items-center justify-between">
            <Pill
              icon="psychology"
              iconColor={colors['on-tertiary-fixed']}
              label={`Daily Challenge · ${dailyChallenge.difficulty}`}
              weight="800"
              uppercase
              className="gap-1.5 rounded-full bg-tertiary-fixed px-2.5 py-0.5"
              textClassName="text-on-tertiary-fixed"
            />
            <View className="flex-row items-center gap-1">
              <Icon name="timer" size={16} color={colors.tertiary} />
              <Text variant="stats-counter" weight="700" className="text-on-surface-variant" style={{ fontSize: 13, lineHeight: 18 }}>
                {countdown}
              </Text>
            </View>
          </View>
          <View className="gap-1">
            <Text variant="headline-sm" weight="800">
              {dailyChallenge.title}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {dailyChallenge.description}
            </Text>
          </View>
          <View className="flex-row items-center gap-space-sm rounded-xl bg-surface-container-low px-3 py-1.5">
            <View className="flex-row items-center gap-1">
              <Icon name="bolt" size={18} color={colors.secondary} />
              <Text variant="label-sm" weight="700">
                +{dailyChallenge.xp} XP
              </Text>
            </View>
            {dailyChallenge.streakBonus ? (
              <>
                <Text variant="label-sm" weight="700" className="text-outline-variant">
                  |
                </Text>
                <View className="flex-row items-center gap-1">
                  <Icon name="local_fire_department" size={18} color={game.orange} />
                  <Text variant="label-sm" weight="700">
                    +{dailyChallenge.streakBonus} Streak Bonus
                  </Text>
                </View>
              </>
            ) : null}
          </View>
          <TactileButton
            label="Accept Challenge"
            tone="tertiary"
            size="md"
            labelWeight="700"
            trailingIcon="rocket_launch"
            onPress={() => router.push('/quiz')}
          />
        </Card>

        {/* 6. Community */}
        <Pressable accessibilityRole="button" accessibilityLabel="Open community" onPress={() => router.push('/community')}>
          <Card lipSize={3} className="flex-row items-center gap-space-sm p-space-md">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-tertiary-fixed">
              <Icon name="forum" size={24} color={colors.tertiary} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="label-lg" weight="800">
                Community
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                Ask questions and climb the {info.short} weekly league
              </Text>
            </View>
            <Icon name="chevron_right" size={24} color={colors['on-surface-variant']} />
          </Card>
        </Pressable>
      </View>
    </Screen>
  );
}
