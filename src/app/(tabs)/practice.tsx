import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { FooterStat, ModeBadge, PracticeModeCard } from '@/components/game/PracticeModeCard';
import { ChallengeCard } from '@/components/home/ChallengeCard';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { GrowBar, Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/Text';
import { dailyGoalFor, daysUntil, pathInfo } from '@/academic';
import { MONTH_NAMES } from '@/data/onboarding';
import { dailyChallengeFor } from '@/data/home';
import { practiceHeader } from '@/data/practice';
import { weekActivity } from '@/data/profile';
import { resolveMistakes } from '@/data/mistakes';
import { tutorSamplePrompt } from '@/data/tutor';
import { useT } from '@/i18n';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { getActiveCourse } from '@/content';
import { dayKey } from '@/lib/progress';
import { revisionDeck } from '@/srs/deck';
import { useQuestionBank } from '@/store/question-bank';
import { useSettingsStore } from '@/store/settings';
import { buildQueue } from '@/srs/schedule';
import { useRevisionStore } from '@/store/revision';
import { useProgress, useUserStore } from '@/store/user';
import { colors, shadowSm } from '@/theme';

const barColor = (tone: 'primary' | 'today' | 'empty') => ({ primary: colors['primary-container'], today: colors['secondary-container'], empty: colors['surface-container-high'] })[tone];

export default function PracticeScreen() {
  const router = useRouter();
  const t = useT();
  const progress = useProgress();
  const { streak, level } = progress;
  const week = useMemo(() => weekActivity(progress.daily), [progress.daily]);
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
  const challenge = dailyChallengeFor(profile, dailyGoalFor(profile));
  const mistakeItems = useMistakesStore((m) => m.items);
  // Revision cards come from the lessons finished; what is due depends on how each card was answered.
  const lessonsDone = useUserStore((s) => s.lessonsDone);
  const cardStates = useRevisionStore((s) => s.cards);
  const banks = useQuestionBank((s) => s.banks);
  const language = useSettingsStore((s) => s.language);
  const revision = useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects);
    const cards = course ? revisionDeck({ course, path: profile.path, language, doneLessonIds: lessonsDone, banks, scheduled: cardStates }) : [];
    const q = buildQueue(cards, cardStates, dayKey());
    return { total: cards.length, due: q.dueTotal, fresh: q.fresh.length };
  }, [profile.path, profile.subjects, language, lessonsDone, cardStates, banks]);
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
        <Reveal index={0} className="flex-row items-center justify-between pt-2">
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
        </Reveal>

        {/* Exam countdown */}
        {exam ? (
          <Reveal index={1}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${exam.name}, ${exam.daysLeft} days left. Open practice papers`} onPress={() => router.push('/past-questions')} className="rounded-xl bg-surface-container-high p-3.5" style={{ boxShadow: shadowSm }}>
            <View className="flex-row items-center gap-2.5">
              <Image source={images.exam} contentFit="contain" style={{ width: 66, height: 64, marginVertical: -6 }} accessibilityLabel="Ollie is ready for exam day" />
              <View className="flex-1">
                <View className="flex-row flex-wrap items-center gap-1.5">
                  <Text variant="label-lg">{exam.name}</Text>
                  {/* Red only when the exam is close; months away is calm news, not an alarm. */}
                  <View className={`rounded-full px-2 py-0.5 ${exam.daysLeft <= 30 ? 'bg-error-container' : 'bg-primary-fixed'}`}>
                    <Text variant="label-sm" className={exam.daysLeft <= 30 ? 'text-on-error-container' : 'text-on-primary-fixed'}>
                      {exam.daysLeft} {exam.daysLeft === 1 ? 'Day' : 'Days'} Left
                    </Text>
                  </View>
                </View>
                <View className="mt-0.5 flex-row items-center gap-1">
                  <Icon name="history_edu" size={14} color={colors.primary} />
                  <Text variant="body-sm" className="flex-1 text-on-surface-variant">
                    Practice papers to get you ready
                  </Text>
                </View>
              </View>
              <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
            </View>
          </Pressable>
          </Reveal>
        ) : null}

        {/* The same daily boss quiz as on Home: one quiz, one card design, one wording. */}
        <Reveal index={2}>
          <ChallengeCard title={challenge.title} description={challenge.description} xp={challenge.xp} onAccept={() => router.push('/quiz')} />
        </Reveal>

        <Reveal index={3} className="pt-1">
          <Text variant="headline-sm">Practice Modes</Text>
        </Reveal>

        <View className="flex-row flex-wrap justify-between gap-y-3">
          <PracticeModeCard
            icon="history_edu"
            index={4}
            tileBg={colors['primary-fixed']}
            tileFg={colors.primary}
            tileEdge={colors['primary-fixed-dim']}
            title="Practice Papers"
            badge={<ModeBadge label="AI-written" bg={colors['surface-container']} fg={colors.primary} />}
            description={`Exam-style ${info.short} papers, marked instantly`}
            onPress={() => router.push('/past-questions')}
            footer={
              <FooterStat icon="school" color={colors.primary} label={info.short} />
            }
          />
          <PracticeModeCard
            icon="style"
            index={5}
            tileBg={colors['tertiary-fixed']}
            tileFg={colors.tertiary}
            tileEdge={colors['tertiary-fixed-dim']}
            title="Spaced Repetition"
            badge={
              revision.due > 0 ? (
                <ModeBadge label={`${revision.due} due`} bg={colors.tertiary} fg={colors['on-tertiary']} bold />
              ) : revision.fresh > 0 ? (
                <ModeBadge label={`${revision.fresh} new`} bg={colors['tertiary-container']} fg={colors['on-tertiary-container']} bold />
              ) : (
                <ModeBadge label={revision.total > 0 ? 'Caught up' : 'Learn first'} bg={colors['surface-container']} fg={colors.tertiary} />
              )
            }
            description="Revise key facts and formulas"
            onPress={() => router.push('/revise')}
            footer={<FooterStat icon="schedule" color={colors.tertiary} label={revision.total > 0 ? `${revision.total} cards` : 'From your lessons'} strong={revision.due > 0} />}
          />
          <PracticeModeCard
            icon="healing"
            index={6}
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
            icon="document_scanner"
            index={7}
            tileBg={colors['primary-container']}
            tileFg={colors['on-primary']}
            tileEdge={colors.primary}
            title="Scan Question"
            badge={<ModeBadge label="Instant" bg={colors['surface-container']} fg={colors.primary} />}
            description="Snap printed exam questions"
            onPress={() => router.push('/scanner')}
            footer={<FooterStat icon="photo_camera" color={colors.primary} label="AI OCR & Solve" strong />}
          />
          <PracticeModeCard
            icon="quiz"
            index={8}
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
            index={9}
            tileBg={colors.tertiary}
            tileFg={colors['on-tertiary']}
            tileEdge={colors['on-tertiary-fixed']}
            title="Prof. Ollie"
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

        <Reveal index={11} className="rounded-xl bg-surface-container p-space-md" style={{ boxShadow: shadowSm }}>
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
            {week.days.map((d, i) => {
              // A past day with nothing done gets the same quiet stub as a day still to come, so it never looks done.
              const tone = d.today ? 'today' : d.future || d.xp === 0 ? 'empty' : 'primary';
              return (
                <View key={d.key} className="flex-1 items-center gap-1">
                  <GrowBar height={Math.round(8 + (d.future ? 0 : d.pct) * 0.48)} delay={300 + i * 60} style={{ width: '100%', backgroundColor: barColor(tone), borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                  <Text variant="label-sm" weight={d.today ? '800' : undefined} className={d.today ? 'text-on-surface' : 'text-on-surface-variant'}>
                    {d.key}
                  </Text>
                </View>
              );
            })}
          </View>
        </Reveal>
      </View>
    </Screen>
  );
}
