import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Group, NavRow } from '@/components/settings/SettingsParts';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { PressScale, Reveal } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { getActiveCourse } from '@/content';
import { resolveMistakes } from '@/data/mistakes';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { revisionDeck } from '@/srs/deck';
import { buildQueue } from '@/srs/schedule';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useProgress, useUserStore } from '@/store/user';
import { colors, game, shadowSm } from '@/theme';

/** One thing that is due, with its count chip: the whole row opens it. */
function DueRow({ icon, tileBg, tileFg, title, detail, chip, chipBg, chipFg, onPress }: { icon: string; tileBg: string; tileFg: string; title: string; detail: string; chip: string; chipBg: string; chipFg: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${chip}. ${detail}`} onPress={onPress} className="min-h-12 flex-row items-center gap-3" style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <View className="h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: tileBg }}>
        <Icon name={icon} size={24} color={tileFg} />
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text variant="label-lg" weight="800">
          {title}
        </Text>
        <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
          {detail}
        </Text>
      </View>
      <View className="rounded-full px-2.5 py-1" style={{ backgroundColor: chipBg }}>
        <Text variant="label-sm" weight="800" className="uppercase" style={{ color: chipFg }}>
          {chip}
        </Text>
      </View>
    </Pressable>
  );
}

/** One way to get help: a tile with an icon, a title and a line under it. */
function HelpTile({ icon, tileBg, tileFg, title, detail, onPress }: { icon: string; tileBg: string; tileFg: string; title: string; detail: string; onPress: () => void }) {
  return (
    <PressScale accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPressIn={() => haptic.tap()} onPress={onPress} scaleTo={0.96} containerStyle={{ flex: 1 }}>
      <Card radius={18} className="gap-2.5 p-3.5">
        <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: tileBg }}>
          <Icon name={icon} size={22} color={tileFg} />
        </View>
        <View className="gap-0.5">
          <Text variant="label-lg" weight="800">
            {title}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            {detail}
          </Text>
        </View>
      </Card>
    </PressScale>
  );
}

/**
 * Practice: what is due comes first (review cards and mistakes in one card, one button), then the ways to practise for the
 * exam, then the ways to get help. The daily boss quiz and the exam countdown live on Home, the week's chart on Profile.
 */
export default function PracticeScreen() {
  const router = useRouter();
  const t = useT();
  const { streak, level } = useProgress();
  const profile = useAcademicProfile();
  const info = pathInfo(profile.path);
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
  const { mistakeCount, weakest } = useMemo(() => {
    const entries = resolveMistakes(profile.path, mistakeItems);
    const counts = new Map<string, number>();
    for (const e of entries) counts.set(e.subject.name, (counts.get(e.subject.name) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return { mistakeCount: entries.length, weakest: top?.[0] };
  }, [profile.path, mistakeItems]);

  const reviewChip =
    revision.due > 0
      ? { label: t('practice.due', { n: revision.due }), bg: colors.tertiary, fg: colors['on-tertiary'] }
      : revision.fresh > 0
        ? { label: t('practice.newCards', { n: revision.fresh }), bg: colors['tertiary-fixed'], fg: colors['on-tertiary-fixed-variant'] }
        : { label: revision.total > 0 ? t('practice.caughtUp') : t('practice.learnFirst'), bg: colors['surface-container'], fg: colors['on-surface-variant'] };
  const mistakeChip =
    mistakeCount > 0
      ? { label: t('practice.toFix', { n: mistakeCount }), bg: colors['error-container'], fg: colors['on-error-container'] }
      : { label: t('practice.allClear'), bg: colors['surface-container'], fg: colors['on-surface-variant'] };
  // One button for whatever is due: review cards first (due, then new ones), then the mistakes.
  const action =
    revision.due > 0 || revision.fresh > 0
      ? { label: t('practice.startReview'), go: () => router.push('/revise') }
      : mistakeCount > 0
        ? { label: t('practice.fixMistakes'), go: () => router.push({ pathname: '/quiz', params: { mode: 'mistakes' } }) }
        : null;

  return (
    <Screen header={<AppHeader streak={streak} level={level} showStats={false} />} bottomPad={24}>
      <View className="gap-5 px-gutter">
        <Reveal index={0} className="flex-row items-start justify-between gap-3 pt-2">
          <View className="min-w-0 flex-1">
            <Text variant="headline-lg-mobile" weight="900" accessibilityRole="header">
              {t('practice.homeTitle')}
            </Text>
            <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
              {t('practice.homeSub')}
            </Text>
          </View>
          <View accessible accessibilityLabel={`${streak}-day streak`} className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-3 py-1.5" style={{ boxShadow: shadowSm }}>
            <Icon name="local_fire_department" size={20} color={game.orange} />
            <Text variant="stats-counter" weight="900" style={{ fontSize: 16, lineHeight: 20 }}>
              {streak}
            </Text>
          </View>
        </Reveal>

        {/* 1. What is due: review cards and mistakes, one button */}
        <Reveal index={1}>
          <Card className="gap-3 p-space-md">
            <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
              {t('practice.dueNow')}
            </Text>
            <DueRow
              icon="style"
              tileBg={colors['tertiary-fixed']}
              tileFg={colors.tertiary}
              title={t('practice.reviewTitle')}
              detail={revision.total > 0 ? t('practice.reviewHelp') : t('practice.reviewEmpty')}
              chip={reviewChip.label}
              chipBg={reviewChip.bg}
              chipFg={reviewChip.fg}
              onPress={() => router.push('/revise')}
            />
            <View className="h-px bg-surface-container" />
            <DueRow
              icon="replay"
              tileBg={colors['error-container']}
              tileFg={colors.error}
              title={t('practice.mistakesTitle')}
              detail={weakest ? t('practice.mistakesWeakest', { subject: weakest }) : t('practice.mistakesEmpty')}
              chip={mistakeChip.label}
              chipBg={mistakeChip.bg}
              chipFg={mistakeChip.fg}
              onPress={() => router.push('/mistakes')}
            />
            {action ? (
              <View className="pt-1">
                <TactileButton label={action.label} trailingIcon="arrow_forward" onPress={action.go} />
              </View>
            ) : (
              <View className="flex-row items-center gap-2 rounded-xl bg-surface-container-low px-3 py-2.5">
                <Icon name="check_circle" size={18} color={colors.primary} />
                <Text variant="label-md" weight="700" className="flex-1 text-on-surface-variant">
                  {t('practice.nothingDue')}
                </Text>
              </View>
            )}
          </Card>
        </Reveal>

        {/* 2. Exam practice: papers and topics */}
        <View className="gap-2">
          <Reveal index={2}>
            <Text variant="headline-sm" weight="800" accessibilityRole="header">
              {t('practice.examPractice')}
            </Text>
          </Reveal>
          <Group index={3}>
            <NavRow
              icon="history_edu"
              title={t('practice.papersTitle')}
              detail={t('practice.papersHelp', { path: info.short })}
              onPress={() => router.push('/past-questions')}
            />
            <NavRow icon="target" title={t('practice.card')} detail={t('practice.cardHelp')} onPress={() => router.push('/practice-topic')} />
          </Group>
        </View>

        {/* 3. Get help: scan a question, ask Ollie */}
        <View className="gap-2">
          <Reveal index={4}>
            <Text variant="headline-sm" weight="800" accessibilityRole="header">
              {t('practice.getHelp')}
            </Text>
          </Reveal>
          <Reveal index={5} className="flex-row gap-3">
            <HelpTile icon="photo_camera" tileBg={colors['primary-fixed']} tileFg={colors.primary} title={t('practice.scanTitle')} detail={t('practice.scanHelp')} onPress={() => router.push('/scanner')} />
            <HelpTile icon="auto_awesome" tileBg={colors['tertiary-fixed']} tileFg={colors.tertiary} title={t('practice.ollieTitle')} detail={t('practice.ollieHelp')} onPress={() => router.push('/tutor')} />
          </Reveal>
        </View>
      </View>
    </Screen>
  );
}
