import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { FooterStat, ModeBadge, PracticeModeCard } from '@/components/game/PracticeModeCard';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Glow } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { useCountdown } from '@/hooks/use-countdown';
import { dailyGoalFor, daysUntil, pathInfo } from '@/academic';
import { MONTH_NAMES } from '@/data/onboarding';
import { dailyDrillFor, practiceHeader } from '@/data/practice';
import { weekActivity } from '@/data/profile';
import { resolveMistakes } from '@/data/mistakes';
import { tutorSamplePrompt } from '@/data/tutor';
import { useT } from '@/i18n';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useProgress } from '@/store/user';
import { colors, shadowSm } from '@/theme';
import { MONO_FONT } from '@/components/ui/CodeBlock';

const barColor = (tone: 'primary' | 'today' | 'empty') => ({ primary: colors['primary-container'], today: colors['secondary-container'], empty: colors['surface-container-high'] })[tone];

export default function PracticeScreen() {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const { streak, level } = progress;
  const week = useMemo(() => weekActivity(progress.daily), [progress.daily]);
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const dailyDrill = dailyDrillFor(profile);
  const countdown = useCountdown(dailyDrill.secondsLeft);
  const mistakeItems = useMistakesStore((m) => m.items);
  // Shown only when the student set an exam date and it is still ahead.
  const daysLeft = profile.examDate ? daysUntil(profile.examDate) : null;
  const examDate = profile.examDate ? new Date(`${profile.examDate}T00:00:00`) : null;
  const exam = daysLeft !== null && daysLeft > 0 && examDate ? { name: `${info.label} ${MONTH_NAMES[examDate.getMonth()]} ${examDate.getFullYear()}`, daysLeft } : null;
  const { mistakeCount, weakest } = useMemo(() => {
    const entries = resolveMistakes(profile.path, mistakeItems);
    const counts = new Map<string, number>();
    for (const e of entries) counts.set(e.subject.name, (counts.get(e.subject.name) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return { mistakeCount: entries.length, weakest: top?.[0] };
  }, [profile.path, mistakeItems]);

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
              {`Level ${level}`}
            </Text>
          </View>
        </View>

        {/* Exam countdown */}
        {exam ? (
        <View className="rounded-xl bg-surface-container-high p-3.5" style={{ boxShadow: shadowSm }}>
          <View className="flex-row items-center justify-between">
            <View className="flex-1 flex-row items-center gap-2.5">
              <Image source={images.exam} contentFit="contain" style={{ width: 66, height: 64, marginVertical: -6 }} accessibilityLabel="Ollie is ready for exam day" />
              <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-1.5">
                  <Text variant="label-lg">{exam.name}</Text>
                  <View className="rounded-full bg-error-container px-2 py-0.5">
                    <Text variant="label-sm" className="text-on-error-container">
                      {exam.daysLeft} {exam.daysLeft === 1 ? 'Day' : 'Days'} Left
                    </Text>
                  </View>
                </View>
                <View className="mt-0.5 flex-row items-center gap-1">
                  <Icon name="cloud_done" size={14} color={colors.primary} />
                  <Text variant="body-sm" className="text-on-surface-variant">
                    Mock papers ready to practise
                  </Text>
                </View>
              </View>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Manage offline storage" className="h-8 w-8 items-center justify-center rounded-full bg-surface-container">
              <Icon name="download_for_offline" size={18} color={colors['on-surface-variant']} />
            </Pressable>
          </View>
        </View>
        ) : null}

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
            {dailyDrill.streakBonus ? (
              <View className="flex-row items-center gap-1 rounded-lg bg-surface-container-high px-2.5 py-1">
                <Icon name="local_fire_department" size={16} color={colors.secondary} />
                <Text variant="label-md">+{dailyDrill.streakBonus} Streak Bonus</Text>
              </View>
            ) : null}
            {dailyDrill.completed ? (
              <View className="ml-auto flex-row items-center gap-1">
                <Icon name="group" size={16} color={colors.primary} />
                <Text variant="body-sm" className="text-on-surface-variant">
                  {dailyDrill.completed}
                </Text>
              </View>
            ) : null}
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

        <View className="flex-row flex-wrap justify-between gap-y-3">
          <PracticeModeCard
            icon="history_edu"
            tileBg={colors['primary-fixed']}
            tileFg={colors.primary}
            tileEdge={colors['primary-fixed-dim']}
            title="Past Papers"
            badge={<ModeBadge label="By year" bg={colors['surface-container']} fg={colors.primary} />}
            description={`Real ${info.short} past papers, marked instantly`}
            onPress={() => router.push('/past-questions')}
            footer={
              <FooterStat icon="school" color={colors.primary} label={info.short} />
            }
          />
          <PracticeModeCard
            icon="style"
            tileBg={colors['tertiary-fixed']}
            tileFg={colors.tertiary}
            tileEdge={colors['tertiary-fixed-dim']}
            title="Spaced Repetition"
            badge={<ModeBadge label="Soon" bg={colors['surface-container']} fg={colors.tertiary} />}
            description="Revise key facts and formulas"
            footer={<FooterStat icon="schedule" color={colors.tertiary} label="Coming soon" />}
          />
          <PracticeModeCard
            icon="healing"
            tileBg={colors['error-container']}
            tileFg={colors.error}
            tileEdge={colors['error-container']}
            title="My Mistakes"
            badge={mistakeCount > 0 ? <ModeBadge label={`${mistakeCount} to fix`} bg={colors.error} fg={colors['on-error']} /> : <ModeBadge label="All clear" bg={colors['surface-container']} fg={colors.primary} />}
            description={mistakeCount > 0 ? 'Review flagged test questions' : 'Wrong answers collect here to practise'}
            onPress={() => router.push('/mistakes')}
            footer={weakest ? <FooterStat icon="priority_high" color={colors.error} label={`${weakest} focus`} strong /> : <FooterStat icon="check_circle" color={colors.primary} label="Nothing to fix" />}
          />
          <PracticeModeCard
            icon="workspace_premium"
            tileBg={colors['secondary-fixed']}
            tileFg={colors.secondary}
            tileEdge={colors['secondary-fixed-dim']}
            title={`${info.short} Mocks`}
            badge={<ModeBadge label="PREMIUM" bg={colors['secondary-container']} fg={colors['on-secondary-container']} bold />}
            description="3-hour timed simulations"
            onPress={() => router.push('/paywall')}
            footer={
              <View className="flex-row items-center justify-between">
                <FooterStat icon="timer" color={colors.secondary} label="3 hours" />
                <Text variant="label-sm" weight="800" className="text-primary" style={{ fontSize: 11 }}>
                  Papers 1 & 2 →
                </Text>
              </View>
            }
          />
          <PracticeModeCard
            icon="document_scanner"
            tileBg={colors['primary-container']}
            tileFg={colors['on-primary']}
            tileEdge={colors.primary}
            title="Scan Question"
            emoji="📷"
            badge={<ModeBadge label="Instant" bg={colors['surface-container']} fg={colors.primary} />}
            description="Snap printed exam questions"
            onPress={() => router.push('/scanner')}
            footer={<FooterStat icon="photo_camera" color={colors.primary} label="AI OCR & Solve" strong />}
          />
          <PracticeModeCard
            icon="quiz"
            tileBg={colors['tertiary-fixed']}
            tileFg={colors['on-tertiary-fixed']}
            tileEdge={colors['tertiary-fixed-dim']}
            title={t('practice.card')}
            badge={<ModeBadge label={t('practice.badge')} bg={colors['tertiary-container']} fg={colors['on-tertiary-container']} bold />}
            description={t('practice.cardHelp')}
            onPress={() => router.push('/practice-topic')}
            footer={<FooterStat icon="school" color={colors.tertiary} label={info.short} strong />}
          />
          <PracticeModeCard
            icon="smart_toy"
            tileBg={colors.tertiary}
            tileFg={colors['on-tertiary']}
            tileEdge={colors['on-tertiary-fixed']}
            title="Prof. Ollie"
            emoji="🤖"
            badge={<ModeBadge label="24/7 AI" bg={colors['surface-container-high']} fg={colors.tertiary} />}
            description="Socratic explanations & analogies"
            onPress={() => router.push('/tutor')}
            footer={
              <View className="items-center rounded bg-surface-container px-1.5 py-0.5">
                <Text variant="label-sm" className="text-on-surface-variant" numberOfLines={1} style={{ fontSize: 11 }}>
                  {tutorSamplePrompt(profile.path)}
                </Text>
              </View>
            }
          />
        </View>

        <View className="rounded-xl bg-surface-container p-space-md" style={{ boxShadow: shadowSm }}>
          <View className="mb-3 flex-row items-center justify-between">
            <View>
              <Text variant="headline-sm">Weekly Drill Consistency</Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {`Target: ${dailyGoalFor(profile)} questions/day`}
              </Text>
            </View>
            <View className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-2.5 py-1" style={{ boxShadow: shadowSm }}>
              <Icon name="trending_up" size={16} color={colors.primary} />
              <Text variant="label-md" className="text-primary">
                {week.total} this week
              </Text>
            </View>
          </View>
          <View className="flex-row items-end gap-2 pt-2">
            {week.days.map((d) => {
              const tone = d.today ? 'today' : d.future ? 'empty' : 'primary';
              return (
                <View key={d.key} className="flex-1 items-center gap-1">
                  <View style={{ width: '100%', height: Math.round(8 + (d.future ? 0 : d.pct) * 0.48), backgroundColor: barColor(tone), borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                  <Text variant="label-sm" weight={d.today ? '800' : undefined} className={d.today ? 'text-on-surface' : 'text-on-surface-variant'}>
                    {d.key}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </Screen>
  );
}
