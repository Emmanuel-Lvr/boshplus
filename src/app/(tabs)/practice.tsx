import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';

import { ModeBadge, PracticeModeCard } from '@/components/game/PracticeModeCard';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Glow } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { dailyDrill, examCountdown, practiceHeader, weekly } from '@/data/practice';
import { resolveMistakes } from '@/data/mistakes';
import { useMistakesStore } from '@/store/mistakes';
import { useProgress } from '@/store/user';
import { colors, shadowSm } from '@/theme';
import { MONO_FONT } from '@/components/ui/CodeBlock';

const BAR_COLOR = { primary: colors['primary-container'], today: colors['secondary-container'], empty: colors['surface-container-high'] };

export default function PracticeScreen() {
  const router = useRouter();
  const { streak, level } = useProgress();
  const countdown = useCountdown(dailyDrill.secondsLeft);
  const mistakeItems = useMistakesStore((m) => m.items);
  const { mistakeCount, weakest } = useMemo(() => {
    const entries = resolveMistakes(mistakeItems);
    const counts = new Map<string, number>();
    for (const e of entries) counts.set(e.subject.name, (counts.get(e.subject.name) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return { mistakeCount: entries.length, weakest: top?.[0] };
  }, [mistakeItems]);

  return (
    <Screen header={<AppHeader streak={streak} level={level} />} bottomPad={24}>
      <View className="gap-space-md px-margin">
        <View className="flex-row items-center justify-between pt-2">
          <View className="flex-1 pr-2">
            <Text variant="headline-lg-mobile" className="tracking-tight">
              {practiceHeader.title}
            </Text>
            <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
              {practiceHeader.subtitle}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5 rounded-full bg-surface-container px-3 py-1.5" style={{ boxShadow: shadowSm }}>
            <Icon name="insights" size={18} color={colors.tertiary} />
            <Text variant="label-sm" className="text-tertiary">
              {practiceHeader.rank}
            </Text>
          </View>
        </View>

        {/* Exam countdown */}
        <View className="rounded-xl bg-surface-container-high p-3.5" style={{ boxShadow: shadowSm }}>
          <View className="flex-row items-center justify-between">
            <View className="flex-1 flex-row items-center gap-2.5">
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary-container" style={{ boxShadow: `0 2px 0 0 ${colors.primary}` }}>
                <Icon name="calendar_clock" size={20} color={colors['on-primary']} />
              </View>
              <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-1.5">
                  <Text variant="label-lg">{examCountdown.exam}</Text>
                  <View className="rounded-full bg-error-container px-2 py-0.5">
                    <Text variant="label-sm" className="text-on-error-container">
                      {examCountdown.daysLeft} Days Left
                    </Text>
                  </View>
                </View>
                <View className="mt-0.5 flex-row items-center gap-1">
                  <Icon name="cloud_done" size={14} color={colors.primary} />
                  <Text variant="body-sm" className="text-on-surface-variant">
                    {examCountdown.note}
                  </Text>
                </View>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Manage offline storage" className="h-8 w-8 items-center justify-center rounded-full bg-surface-container">
              <Icon name="download_for_offline" size={18} color={colors['on-surface-variant']} />
            </Pressable>
          </View>
        </View>

        {/* Daily challenge */}
        <View className="overflow-hidden rounded-xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 4px 0 0 ${colors['outline-variant']}` }}>
          <Glow color="rgba(24,60,230,0.1)" size={176} style={{ position: 'absolute', right: -48, top: -48 }} />
          <LinearGradient
            colors={[colors.primary, colors.tertiary, colors['secondary-container']]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6 }}
          />
          <View className="flex-row items-start justify-between">
            <View className="flex-row items-center gap-1 rounded-full bg-primary-container px-2.5 py-1">
              <Icon name="bolt" size={14} color={colors['on-primary']} />
              <Text variant="label-sm" className="uppercase tracking-wider text-on-primary">
                Daily Challenge
              </Text>
            </View>
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container-high px-2.5 py-1">
              <Icon name="schedule" size={15} color={colors.primary} />
              <Text variant="label-sm" style={{ fontFamily: MONO_FONT, letterSpacing: 0 }}>
                {countdown}
              </Text>
            </View>
          </View>
          <View className="mt-3">
            <View className="flex-row items-center gap-2">
              <Text variant="headline-sm">{dailyDrill.title}</Text>
              <View className="rounded bg-surface-container px-2 py-0.5">
                <Text variant="label-sm" className="text-on-surface-variant">
                  {dailyDrill.difficulty}
                </Text>
              </View>
            </View>
            <Text variant="body-sm" className="mt-1 text-on-surface-variant">
              {dailyDrill.description}
            </Text>
          </View>
          <View className="mt-3.5 flex-row flex-wrap items-center gap-2">
            <View className="flex-row items-center gap-1 rounded-lg bg-secondary-fixed px-2.5 py-1">
              <Icon name="stars" size={16} color={colors.secondary} />
              <Text variant="label-md" className="text-on-secondary-fixed">
                +{dailyDrill.xp} XP
              </Text>
            </View>
            <View className="flex-row items-center gap-1 rounded-lg bg-surface-container-high px-2.5 py-1">
              <Icon name="local_fire_department" size={16} color={colors.secondary} />
              <Text variant="label-md">+{dailyDrill.streakBonus} Streak Bonus</Text>
            </View>
            <View className="ml-auto flex-row items-center gap-1">
              <Icon name="group" size={16} color={colors.primary} />
              <Text variant="body-sm" className="text-on-surface-variant">
                {dailyDrill.completed}
              </Text>
            </View>
          </View>
          <View className="mt-4">
            <TactileButton label="Start Daily Challenge" labelWeight="800" trailingIcon="arrow_forward" onPress={() => router.push('/quiz')} radius={12} />
          </View>
        </View>

        <View className="flex-row items-center justify-between pt-1">
          <Text variant="headline-sm">Practice Modes</Text>
          <Text variant="label-sm" className="tracking-wide text-primary">
            View Syllabus
          </Text>
        </View>

        <View className="gap-3.5">
          <PracticeModeCard
            icon="quiz"
            tileBg={colors['primary-fixed']}
            tileFg={colors.primary}
            tileEdge={colors['primary-fixed-dim']}
            title="Subject Quizzes"
            badge={<ModeBadge label="40+ topics" bg={colors['surface-container']} fg={colors.primary} />}
            description="Timed past-question drills arranged by GCE & HND chapters"
            onPress={() => router.push('/quiz')}
            footer={
              <View className="mt-2.5 flex-row items-center gap-3">
                <View className="flex-row items-center gap-1">
                  <Icon name="timer" size={15} color={colors.primary} />
                  <Text variant="label-sm" className="text-on-surface-variant">15 min avg</Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <Icon name="star" size={15} color={colors.secondary} />
                  <Text variant="label-sm" className="text-on-surface-variant">+45 XP</Text>
                </View>
              </View>
            }
          />
          <PracticeModeCard
            icon="history_edu"
            tileBg={colors['secondary-container']}
            tileFg={colors['on-secondary-container']}
            tileEdge={colors['secondary-fixed-dim']}
            title="Past Questions"
            badge={<ModeBadge label="NEW" bg={colors['tertiary-container']} fg={colors['on-tertiary-container']} bold />}
            description="Real GCE & HND exam questions by year, marked instantly with a review of your mistakes"
            onPress={() => router.push('/past-questions')}
            footer={
              <View className="mt-2.5 flex-row items-center gap-3">
                <View className="flex-row items-center gap-1">
                  <Icon name="school" size={15} color={colors.primary} />
                  <Text variant="label-sm" className="text-on-surface-variant">O/L · A/L · HND</Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <Icon name="calendar_clock" size={15} color={colors.secondary} />
                  <Text variant="label-sm" className="text-on-surface-variant">By year</Text>
                </View>
              </View>
            }
          />
          <PracticeModeCard
            icon="style"
            tileBg={colors['tertiary-fixed']}
            tileFg={colors.tertiary}
            tileEdge={colors['tertiary-fixed-dim']}
            title="Spaced Repetition"
            badge={<ModeBadge label="14 due today" bg={colors['tertiary-container']} fg={colors['on-tertiary-container']} />}
            description="Master key formulas, biological definitions & accounting entries"
            footer={
              <View className="mt-2.5">
                <ProgressBar value={68} height={8} color={colors.tertiary} trackColor={colors['surface-container-high']} />
              </View>
            }
          />
          <PracticeModeCard
            icon="healing"
            tileBg={colors['error-container']}
            tileFg={colors.error}
            tileEdge={colors['error-container']}
            title="My Mistakes"
            badge={
              mistakeCount > 0 ? (
                <ModeBadge label={`${mistakeCount} to fix`} bg={colors.error} fg={colors['on-error']} />
              ) : (
                <ModeBadge label="All clear" bg={colors['surface-container']} fg={colors.primary} />
              )
            }
            description={
              mistakeCount > 0
                ? `Review ${mistakeCount} flagged ${mistakeCount === 1 ? 'question' : 'questions'} from your past papers until mastered`
                : 'Questions you get wrong in past papers collect here for you to practise'
            }
            onPress={() => router.push('/mistakes')}
            footer={
              weakest ? (
                <Text variant="label-sm" className="mt-2 text-error">
                  Most to fix in {weakest}
                </Text>
              ) : null
            }
          />
          <PracticeModeCard
            icon="workspace_premium"
            tileBg={colors['secondary-fixed']}
            tileFg={colors.secondary}
            tileEdge={colors['secondary-fixed-dim']}
            title="GCE & HND Mocks"
            badge={<ModeBadge label="PREMIUM" bg={colors['secondary-container']} fg={colors['on-secondary-container']} bold />}
            description="Full 3-hour timed simulations with regional leaderboard ranking"
            onPress={() => router.push('/paywall')}
            footer={
              <View className="mt-2.5 flex-row items-center justify-between">
                <View className="flex-row items-center gap-1.5">
                  <Icon name="military_tech" size={15} color={colors.secondary} />
                  <Text variant="label-sm" className="text-on-surface-variant">Regional Rank #24</Text>
                </View>
                <Text variant="label-sm" weight="700" className="text-primary">
                  Paper 1 & 2 Ready →
                </Text>
              </View>
            }
          />
          <PracticeModeCard
            icon="document_scanner"
            tileBg={colors['primary-container']}
            tileFg={colors['on-primary']}
            tileEdge={colors.primary}
            title="Scan a Question"
            emoji="📷"
            badge={<ModeBadge label="Instant" bg={colors['surface-container']} fg={colors.primary} />}
            description="Snap any printed exam question for instant step-by-step AI solution"
            onPress={() => router.push('/scanner')}
            footer={
              <View className="mt-2.5 flex-row items-center gap-1">
                <Icon name="photo_camera" size={14} color={colors.primary} />
                <Text variant="label-sm" className="text-on-surface-variant">
                  {' '}Snap formula or diagram
                </Text>
              </View>
            }
          />
          <PracticeModeCard
            icon="smart_toy"
            tileBg={colors.tertiary}
            tileFg={colors['on-tertiary']}
            tileEdge={colors['on-tertiary-fixed']}
            title="Ask Professor Ollie"
            emoji="🤖"
            badge={<ModeBadge label="Always ready" bg={colors['surface-container-high']} fg={colors.tertiary} />}
            description="Socratic explanations, exam tips & local real-world analogies"
            onPress={() => router.push('/tutor')}
            footer={
              <View className="mt-2.5 flex-row">
                <View className="rounded bg-surface-container px-2 py-0.5">
                  <Text variant="label-sm" className="text-on-surface-variant">
                    {'"Explain Le Chatelier\'s Principle"'}
                  </Text>
                </View>
              </View>
            }
          />
        </View>

        <View className="rounded-xl bg-surface-container p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="mb-3 flex-row items-center justify-between">
            <View>
              <Text variant="headline-sm">Weekly Drill Consistency</Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {weekly.target}
              </Text>
            </View>
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1" style={{ boxShadow: shadowSm }}>
              <Icon name="trending_up" size={16} color={colors.primary} />
              <Text variant="label-md" className="text-primary">
                {weekly.readiness}
              </Text>
            </View>
          </View>
          <View className="flex-row items-end gap-2 pt-2">
            {weekly.days.map((d) => (
              <View key={d.label} className="flex-1 items-center gap-1">
                <View style={{ width: '100%', height: d.height, backgroundColor: BAR_COLOR[d.tone], borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                <Text variant="label-sm" weight={d.tone === 'today' ? '800' : undefined} className={d.tone === 'today' ? 'text-on-surface' : 'text-on-surface-variant'}>
                  {d.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}
