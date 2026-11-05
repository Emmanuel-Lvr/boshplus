import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { AppHeader } from '@/components/layout/AppHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { Reveal } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { resolveMistakes } from '@/data/mistakes';
import { SmartRevisionCard } from '@/components/exam-centre/ProgressParts';
import { band } from '@/exam-centre/readiness';
import { useReadiness } from '@/exam-centre/useReadiness';
import { useT } from '@/i18n';
import { dayKey } from '@/lib/progress';
import { useRevisionSummary } from '@/srs/summary';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useProgress, useUserStore } from '@/store/user';
import { colors, game } from '@/theme';

/**
 * The Practice tab with the Exam Centre switched on: short daily practice, and the only home of revision. Today's plan first
 * (review cards, mistakes to fix, a drill on the topic Smart Revision picks), Smart Revision itself, the three ways to practise
 * (cards, the mistake bank, a topic drill), the student's topics with how strong each is, then help. Full papers live in the
 * Exam Centre, one link away; nothing here repeats it. Everything shown comes from the student's own practice.
 */

/** Questions a day the bar measures today against. */
export const DAILY_QUESTIONS = 30;

interface PlanItem {
  key: string;
  icon: string;
  title: string;
  detail: string;
  go: Href;
}

const BAND_LOOK = {
  strong: { bg: '#dcfce7', fg: '#14532d', bar: '#16A34A', label: 'practiceNext.strong' },
  getting: { bg: '#dee0ff', fg: '#001356', bar: '#3d5afe', label: 'practiceNext.getting' },
  weak: { bg: '#FFE7D1', fg: '#8a4500', bar: '#D66C00', label: 'practiceNext.weak' },
} as const;

export function PracticeNext() {
  const t = useT();
  const router = useRouter();
  const { streak, level } = useProgress();
  const profile = useAcademicProfile();
  const revision = useRevisionSummary();
  const mistakeItems = useMistakesStore((m) => m.items);
  const today = useUserStore((s) => s.daily[dayKey()]?.questions ?? 0);
  const r = useReadiness();
  const mistakes = useMemo(() => resolveMistakes(profile.path, mistakeItems).length, [profile.path, mistakeItems]);

  const plan: PlanItem[] = [];
  if (revision.due > 0 || revision.fresh > 0) {
    const n = revision.due || revision.fresh;
    plan.push({ key: 'review', icon: 'style', title: t('practiceNext.planReview', { n }), detail: t('practiceNext.minutes', { n: Math.max(2, Math.round(n * 0.5)) }), go: '/revise' });
  }
  if (mistakes > 0) plan.push({ key: 'mistakes', icon: 'fact_check', title: t('practiceNext.planMistakes', { n: Math.min(mistakes, 10) }), detail: t('practiceNext.minutes', { n: Math.max(2, Math.round(Math.min(mistakes, 10) * 1.25)) }), go: { pathname: '/quiz', params: { mode: 'mistakes' } } });
  if (r.pick) plan.push({ key: 'drill', icon: 'target', title: t('practiceNext.planDrill', { topic: r.pick.topic }), detail: r.pick.subject, go: { pathname: '/practice-topic', params: { subject: r.pick.subjectId, topic: r.pick.topic } } });
  const todayPct = Math.min(100, Math.round((today / DAILY_QUESTIONS) * 100));

  return (
    <Screen header={<AppHeader streak={streak} level={level} showStats={false} />} bottomPad={24}>
      <View className="gap-5 px-gutter pt-2">
        <Reveal index={0} className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text variant="headline-lg-mobile" weight="900" accessibilityRole="header">
              {t('practice.homeTitle')}
            </Text>
            <Text variant="body-sm" className="mt-0.5 text-on-surface-variant">
              {t('practiceNext.sub')}
            </Text>
          </View>
          <View accessible accessibilityLabel={t('exams.statStreak') + `: ${streak}`} className="flex-row items-center gap-1 rounded-full bg-surface-container-lowest px-3 py-1.5" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
            <Icon name="local_fire_department" size={20} color={game.orange} />
            <Text variant="label-lg" weight="900">
              {streak}
            </Text>
          </View>
        </Reveal>

        <Reveal index={1}>
          <View className="gap-3 rounded-3xl p-space-md" style={{ backgroundColor: '#2f3a85', boxShadow: '0 5px 0 0 #1f2660' }}>
            <View className="flex-row items-center gap-3">
              <View className="min-w-0 flex-1 gap-0.5">
                <Text variant="label-md" weight="900" className="uppercase" style={{ color: 'rgba(255,255,255,0.85)', letterSpacing: 1 }}>
                  {t('practiceNext.today')}
                </Text>
                <Text variant="body-lg" weight="900" style={{ color: '#ffffff' }}>
                  {plan.length ? t('practiceNext.todayCount', { n: today, goal: DAILY_QUESTIONS }) : t('practiceNext.caughtUp')}
                </Text>
              </View>
              <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 48, height: 48 }} accessibilityLabel={t('papers.ollieCheering')} />
            </View>
            <View className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.2)' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: DAILY_QUESTIONS, now: Math.min(today, DAILY_QUESTIONS) }}>
              <View className="h-2 rounded-full" style={{ width: `${Math.max(2, todayPct)}%`, backgroundColor: game.yellow }} />
            </View>
            {plan.map((item, i) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}. ${item.detail}`}
                onPress={() => router.push(item.go)}
                className="min-h-12 flex-row items-center gap-3 rounded-2xl px-3 py-2"
                style={{ backgroundColor: i === 0 ? '#ffffff' : 'rgba(255,255,255,0.1)' }}
              >
                <Icon name={item.icon} size={22} color={i === 0 ? colors.primary : '#ffffff'} />
                <View className="min-w-0 flex-1">
                  <Text variant="body-md" weight="900" style={{ color: i === 0 ? colors['on-surface'] : '#ffffff' }}>
                    {item.title}
                  </Text>
                  <Text variant="body-sm" style={{ color: i === 0 ? colors['on-surface-variant'] : 'rgba(255,255,255,0.8)' }}>
                    {i === 0 ? `${item.detail} · ${t('practiceNext.upNext')}` : item.detail}
                  </Text>
                </View>
                {i === 0 ? <Icon name="arrow_forward" size={22} color={colors.primary} /> : null}
              </Pressable>
            ))}
            {plan.length ? (
              <TactileButton label={t('practiceNext.go')} tone="reward" leadingIcon="play_arrow" onPress={() => router.push(plan[0].go)} />
            ) : (
              <Text variant="body-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
                {t('practiceNext.caughtUpBody')}
              </Text>
            )}
          </View>
        </Reveal>

        <Reveal index={2}>
          <SmartRevisionCard pick={r.pick} />
        </Reveal>

        <View className="gap-2">
          <Text variant="label-md" weight="900" className="uppercase text-on-surface-variant" style={{ letterSpacing: 1 }} accessibilityRole="header">
            {t('practiceNext.quick')}
          </Text>
          <View className="flex-row flex-wrap" style={{ gap: 10 }}>
            <Quick icon="style" bg={colors['tertiary-fixed']} fg={colors.tertiary} title={t('practice.reviewTitle')} detail={revision.due ? t('practice.due', { n: revision.due }) : revision.total ? t('practice.caughtUp') : t('practice.learnFirst')} onPress={() => router.push('/revise')} />
            <Quick icon="fact_check" bg={colors['error-container']} fg={colors['on-error-container']} title={t('practiceNext.quickMistakes')} detail={mistakes ? t('practice.toFix', { n: mistakes }) : t('practice.allClear')} onPress={() => router.push('/mistakes')} />
            <Quick icon="target" bg={colors['primary-fixed']} fg={colors.primary} title={t('practice.card')} detail={t('practiceNext.quickDrill')} onPress={() => router.push('/practice-topic')} />
          </View>
        </View>

        <View className="gap-2">
          <Text variant="label-md" weight="900" className="uppercase text-on-surface-variant" style={{ letterSpacing: 1 }} accessibilityRole="header">
            {t('practiceNext.topics')}
          </Text>
          {r.topics.length === 0 ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('practiceNext.topicsEmpty')}
            </Text>
          ) : (
            <View className="overflow-hidden rounded-[20px] bg-surface-container-lowest" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
              {r.topics.slice(0, 5).map((x, i) => {
                const pct = Math.round((x.right / Math.max(1, x.total)) * 100);
                const look = BAND_LOOK[band(pct)];
                return (
                  <Pressable
                    key={`${x.subjectId}|${x.topic}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${x.topic}, ${x.subject}. ${t(look.label)}, ${pct}%`}
                    onPress={() => router.push({ pathname: '/practice-topic', params: { subject: x.subjectId, topic: x.topic } })}
                    className="min-h-[60px] flex-row items-center gap-3 px-3 py-2"
                    style={{ borderTopWidth: i ? 1 : 0, borderColor: colors['surface-container'] }}
                  >
                    <View className="min-w-0 flex-1 gap-1">
                      <Text variant="body-md" weight="800" numberOfLines={1}>
                        {x.topic}
                      </Text>
                      <View className="h-1.5 overflow-hidden rounded-full bg-surface-container">
                        <View className="h-1.5 rounded-full" style={{ width: `${Math.max(3, pct)}%`, backgroundColor: look.bar }} />
                      </View>
                    </View>
                    <View className="rounded-lg px-2 py-1" style={{ backgroundColor: look.bg }}>
                      <Text variant="label-sm" weight="900" style={{ color: look.fg }}>
                        {t(look.label)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View className="flex-row gap-3">
          <Help icon="photo_camera" color={colors.primary} title={t('practice.scanTitle')} detail={t('practice.scanHelp')} onPress={() => router.push('/scanner')} />
          <Help icon="auto_awesome" color={colors.tertiary} title={t('practice.ollieTitle')} detail={t('practice.ollieHelp')} onPress={() => router.push('/tutor')} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/past-questions')}
          className="min-h-[60px] flex-row items-center gap-3 rounded-[20px] bg-surface-container-low px-4 py-3"
        >
          <Icon name="school" size={26} color={colors.primary} />
          <View className="min-w-0 flex-1">
            <Text variant="body-md" weight="900">
              {t('practiceNext.fullPaper')}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('practiceNext.fullPaperBody', { short: pathInfo(profile.path).short })}
            </Text>
          </View>
          <Icon name="arrow_forward" size={22} color={colors.primary} />
        </Pressable>
      </View>
    </Screen>
  );
}

function Quick({ icon, bg, fg, title, detail, onPress }: { icon: string; bg: string; fg: string; title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      className="min-h-[104px] gap-1.5 rounded-[18px] bg-surface-container-lowest p-3"
      style={{ width: '31.5%', borderWidth: 1, borderColor: colors['outline-variant'] }}
    >
      <View className="h-10 w-10 items-center justify-center rounded-xl" style={{ backgroundColor: bg }}>
        <Icon name={icon} size={22} color={fg} />
      </View>
      <Text variant="body-md" weight="900">
        {title}
      </Text>
      <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={2}>
        {detail}
      </Text>
    </Pressable>
  );
}

function Help({ icon, color, title, detail, onPress }: { icon: string; color: string; title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      className="min-h-16 flex-1 flex-row items-center gap-2 rounded-[18px] bg-surface-container-lowest px-3 py-2.5"
      style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}
    >
      <Icon name={icon} size={24} color={color} />
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="900">
          {title}
        </Text>
        <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={2}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}
