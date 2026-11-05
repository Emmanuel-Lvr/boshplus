import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { band, MIN_SESSIONS, type Evidence, type Readiness, type SmartPick } from '@/exam-centre/readiness';
import { useT } from '@/i18n';
import { colors } from '@/theme';

/** Progress pieces: readiness, the week's activity and recent exams (Exam Centre), and Smart Revision (Practice tab). */

const BAND_COLOR = { strong: '#16A34A', getting: '#3d5afe', weak: '#D66C00' } as const;

function Bar({ pct, color, height = 10 }: { pct: number; color: string; height?: number }) {
  return (
    <View className="overflow-hidden rounded-full bg-surface-container" style={{ height }}>
      <View className="rounded-full" style={{ height, width: `${Math.max(2, Math.min(100, pct))}%`, backgroundColor: color }} />
    </View>
  );
}

/** Home's summary: the average readiness of the subjects that have one. */
export function ReadinessSummary({ score, onOpen }: { score: number | null; onOpen: () => void }) {
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={score === null ? t('progress.readinessNone') : t('progress.readinessA11y', { n: score })}
      onPress={onOpen}
      className="flex-row items-center gap-4 rounded-3xl p-space-md"
      style={{ backgroundColor: '#2f3a85', boxShadow: '0 5px 0 0 #1f2660' }}
    >
      <View className="h-20 w-20 items-center justify-center rounded-full" style={{ borderWidth: 7, borderColor: score === null ? 'rgba(255,255,255,0.25)' : BAND_COLOR[band(score)] }}>
        <Text variant="headline-md" weight="900" style={{ color: '#ffffff' }}>
          {score === null ? '–' : score}
        </Text>
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text variant="label-md" weight="900" className="uppercase" style={{ color: 'rgba(255,255,255,0.85)', letterSpacing: 1 }}>
          {t('progress.readiness')}
        </Text>
        <Text variant="body-lg" weight="900" style={{ color: '#ffffff' }}>
          {score === null ? t('progress.readinessNone') : score >= 70 ? t('progress.readinessStrong') : score >= 50 ? t('progress.readinessGetting') : t('progress.readinessWeak')}
        </Text>
        <Text variant="body-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
          {score === null ? t('progress.readinessNoneBody', { n: MIN_SESSIONS }) : t('progress.readinessGuide')}
        </Text>
      </View>
      <Icon name="chevron_right" size={24} color="#ffffff" />
    </Pressable>
  );
}

export function SmartRevisionCard({ pick }: { pick: SmartPick | null }) {
  const t = useT();
  const router = useRouter();
  if (!pick) {
    return (
      <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-space-md">
        <Icon name="lightbulb" size={20} color={colors.primary} />
        <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
          {t('progress.smartLater')}
        </Text>
      </View>
    );
  }
  const why = [t('progress.whyMissed', { n: pick.missed, total: pick.asked, topic: pick.topic }), pick.daysSince >= 3 ? t('progress.whyDays', { n: pick.daysSince }) : null].filter(Boolean).join(' ');
  return (
    <View className="gap-2.5 rounded-3xl bg-surface-container-lowest p-space-md" style={{ borderWidth: 2, borderColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}>
      <View className="flex-row items-center gap-2">
        <View className="rounded-lg px-2 py-1" style={{ backgroundColor: colors['primary-fixed'] }}>
          <Text variant="label-sm" weight="900" style={{ color: colors.primary, letterSpacing: 0.6 }}>
            {t('progress.smartBadge')}
          </Text>
        </View>
        <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={1}>
          {pick.subject}
        </Text>
      </View>
      <Text variant="headline-sm">{pick.topic}</Text>
      <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-3">
        <Icon name="lightbulb" size={20} color={colors.primary} />
        <Text variant="body-sm" className="min-w-0 flex-1">
          <Text variant="body-sm" weight="900">
            {t('progress.whyThis')}{' '}
          </Text>
          {why}
        </Text>
      </View>
      <TactileButton label={t('progress.startRevision')} leadingIcon="play_arrow" onPress={() => router.push({ pathname: '/practice-topic', params: { subject: pick.subjectId, topic: pick.topic } })} />
      <Text variant="body-sm" className="text-center text-on-surface-variant">
        {t('progress.newQuestions')}
      </Text>
    </View>
  );
}

export function WeekChart({ days }: { days: { day: string; questions: number }[] }) {
  const t = useT();
  const max = Math.max(10, ...days.map((d) => d.questions));
  const total = days.reduce((n, d) => n + d.questions, 0);
  return (
    <View className="gap-2 rounded-[20px] bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <View className="flex-row items-baseline justify-between">
        <Text variant="headline-sm">{t('progress.thisWeek')}</Text>
        <Text variant="body-sm" className="text-on-surface-variant">
          {t('progress.weekQuestions', { n: total })}
        </Text>
      </View>
      <View accessibilityRole="image" accessibilityLabel={t('progress.weekA11y', { list: days.map((d) => d.questions).join(', ') })} className="h-24 flex-row items-end gap-2">
        {days.map((d, i) => (
          <View key={d.day} className="flex-1 items-center gap-1">
            <View className="w-full rounded-md" style={{ height: Math.max(4, Math.round((d.questions / max) * 72)), backgroundColor: i === days.length - 1 ? colors['primary-container'] : colors['outline-variant'] }} />
            <Text variant="body-sm" className="text-on-surface-variant">
              {new Date(`${d.day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' })}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ReadinessCard({ r, onTakeExam }: { r: Readiness; onTakeExam: () => void }) {
  const t = useT();
  if (r.score === null) {
    const left = Math.max(1, MIN_SESSIONS - r.sessions);
    return (
      <View className="gap-2 rounded-[20px] bg-surface-container-lowest p-space-md" style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors['outline-variant'] }}>
        <View className="flex-row items-center gap-2">
          <Text variant="body-lg" weight="900" className="min-w-0 flex-1" numberOfLines={2}>
            {r.name}
          </Text>
          <View className="rounded-lg bg-surface-container px-2 py-1">
            <Text variant="label-sm" weight="800" className="text-on-surface-variant">
              {t('progress.notEnough')}
            </Text>
          </View>
        </View>
        <Text variant="body-sm" className="text-on-surface-variant">
          {r.sessions === 0 ? t('progress.noneYet') : left === 1 ? t('progress.oneMore') : t('progress.moreNeeded', { n: left })}
        </Text>
        <View className="self-start">
          <TactileButton label={t('progress.takeExam')} tone="soft" size="sm" onPress={onTakeExam} />
        </View>
      </View>
    );
  }
  const color = BAND_COLOR[band(r.score)];
  const line = [
    r.sessions === 1 ? t('progress.sittingOne') : t('progress.sittings', { n: r.sessions }),
    r.trend ? t(`progress.trend.${r.trend}`) : null,
    r.weakest ? t('progress.weakest', { topic: r.weakest.topic }) : null,
  ].filter(Boolean).join(' · ');
  return (
    <View className="gap-2 rounded-[20px] bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <View className="flex-row items-baseline gap-2">
        <Text variant="body-lg" weight="900" className="min-w-0 flex-1" numberOfLines={2}>
          {r.name}
        </Text>
        <Text variant="headline-sm" accessibilityLabel={t('progress.readinessA11y', { n: r.score })}>
          {r.score}
        </Text>
      </View>
      <Bar pct={r.score} color={color} />
      <Text variant="body-sm" className="text-on-surface-variant">
        {line}
      </Text>
    </View>
  );
}

const pctOf = (e: Evidence) => Math.round((e.right / Math.max(1, e.total)) * 100);

export function ScoresChart({ exams }: { exams: Evidence[] }) {
  const t = useT();
  const shown = exams.slice(0, 6).reverse();
  if (shown.length < 2) return null;
  return (
    <View className="gap-2">
      <Text variant="headline-sm" accessibilityRole="header">
        {t('progress.overTime')}
      </Text>
      <View accessibilityRole="image" accessibilityLabel={t('progress.overTimeA11y', { list: shown.map((e) => `${pctOf(e)}%`).join(', ') })} className="h-32 flex-row items-end gap-3 rounded-[20px] bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
        {shown.map((e, i) => (
          <View key={e.clientId ?? i} className="h-full flex-1 items-center justify-end gap-1">
            <Text variant="label-md" weight="800">
              {pctOf(e)}%
            </Text>
            <View className="w-full rounded-md" style={{ height: `${Math.max(4, pctOf(e))}%`, backgroundColor: i === shown.length - 1 ? colors['primary-container'] : colors['outline-variant'] }} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function RecentExams({ exams, now }: { exams: Evidence[]; now: number }) {
  const t = useT();
  const router = useRouter();
  if (!exams.length) return null;
  const when = (at: number) => {
    const days = Math.floor((now - at) / 86_400_000);
    return days <= 0 ? t('progress.today') : days === 1 ? t('progress.yesterday') : t('progress.daysAgo', { n: days });
  };
  return (
    <View className="gap-2">
      <Text variant="headline-sm" accessibilityRole="header">
        {t('progress.recent')}
      </Text>
      {exams.slice(0, 5).map((e) => (
        <Pressable
          key={e.clientId}
          accessibilityRole="button"
          onPress={() => e.clientId && router.push({ pathname: '/exam-results', params: { attempt: e.clientId } })}
          className="min-h-[60px] flex-row items-center gap-3 rounded-2xl bg-surface-container-lowest px-3 py-2"
          style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}
        >
          <View className="min-w-0 flex-1">
            <Text variant="body-md" weight="900" numberOfLines={1}>
              {e.label}
            </Text>
            <Text variant="body-sm" className="text-on-surface-variant">
              {t('exams.sourceAi')} · {when(e.at)}
            </Text>
          </View>
          <Text variant="headline-sm">{pctOf(e)}%</Text>
        </Pressable>
      ))}
    </View>
  );
}
