import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { images } from '@/assets';
import { ReportSheet, type ReportTarget } from '@/components/exam-centre/ReportSheet';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { HndHeader, StateCard } from '@/components/hnd/HndUi';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { getPaper } from '@/data/past-questions';
import { rewardAttempt } from '@/exams/rewards';
import { examXp, percent } from '@/exams/rules';
import { useExams } from '@/exams/store';
import { syncAttempt } from '@/exams/sync';
import { useT } from '@/i18n';
import { useAcademicProfile } from '@/store/academic';
import { colors } from '@/theme';

/**
 * A handed-in exam's result: the score, right / wrong / blank, the time used, topics where the paper names them, XP, and every
 * question with the right answer and the working. Shown at once from the phone's own marking; the server marks the same
 * answers and its result replaces it ("Not confirmed yet" until then).
 */

const TROPHY_PCT = 70;
const OOPS_PCT = 40;

export default function ExamResultsScreen() {
  const t = useT();
  const router = useRouter();
  const { attempt: clientId } = useLocalSearchParams<{ attempt?: string }>();
  const path = useAcademicProfile().path;
  const attempt = useExams((s) => (clientId ? s.attempts[clientId] : undefined));
  const paper = getPaper(path, attempt?.paperRef);
  const [mistakesOnly, setMistakesOnly] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const home = () => router.navigate('/past-questions');

  // XP, the best score and the mistake bank, once; then the server's result, asked for until it arrives.
  useEffect(() => {
    if (!clientId || !paper) return;
    rewardAttempt(clientId, paper);
    void syncAttempt(clientId);
    const timer = setInterval(() => {
      const a = useExams.getState().attempts[clientId];
      if (!a || a.confirmed || a.localOnly) clearInterval(timer);
      else void syncAttempt(clientId);
    }, 10_000);
    return () => clearInterval(timer);
  }, [clientId, paper]);

  if (!attempt || !paper || !attempt.result) {
    return (
      <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.resultsTitle')} subtitle={t('exams.title')} onBack={home} />}>
        <View className="px-margin pt-space-md">
          <StateCard image={images.thinking} title={t('exams.resultGone')} action={t('exams.backToExams')} onAction={home} />
        </View>
      </Screen>
    );
  }

  const r = attempt.result;
  const pct = percent(r);
  const minutes = Math.max(1, Math.round(((attempt.handedInAt ?? attempt.startedAt) - attempt.startedAt) / 60000));
  const status = attempt.confirmed ? null : attempt.localOnly ? t('exams.phoneOnly') : t('exams.notConfirmed');
  const shown = r.answers.filter((m) => !mistakesOnly || !m.right);

  return (
    <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.resultsTitle')} subtitle={`${paper.subject} · ${paper.label}`} onBack={home} />} bottomPad={24}>
      <View className="gap-space-md px-margin pt-space-md">
        <View className="items-center gap-2 rounded-3xl p-space-md" style={{ backgroundColor: '#2f3a85', boxShadow: '0 5px 0 0 #1f2660' }}>
          <SourceBadge source="ai" />
          <View className="flex-row items-center gap-4">
            <Image
              source={pct >= TROPHY_PCT ? images.trophy : pct < OOPS_PCT ? images.oops : images.celebrate}
              contentFit="contain"
              style={{ width: 96, height: 96 }}
              accessibilityLabel={pct >= TROPHY_PCT ? t('exams.ollieTrophy') : t('exams.ollieCheer')}
            />
            <View>
              <Text variant="headline-lg" weight="900" style={{ color: '#ffffff' }} accessibilityRole="header">
                {pct}%
              </Text>
              <Text variant="body-lg" weight="800" style={{ color: '#ffffff' }}>
                {t('exams.marksOf', { n: r.score, total: r.max })}
              </Text>
              {attempt.by === 'time' ? (
                <Text variant="body-sm" weight="800" style={{ color: '#FFF1C9' }}>
                  {t('exams.timeUp')}
                </Text>
              ) : null}
            </View>
          </View>
          {status ? (
            <View className="flex-row items-center gap-1 rounded-full px-3 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}>
              <Icon name={attempt.localOnly ? 'smartphone' : 'cloud_sync'} size={16} color="#ffffff" />
              <Text variant="body-sm" weight="800" style={{ color: '#ffffff' }}>
                {status}
              </Text>
            </View>
          ) : null}
        </View>

        <View className="flex-row gap-2">
          <Stat icon="check_circle" color="#15803d" value={String(r.right)} label={t('exams.right')} />
          <Stat icon="cancel" color="#D92546" value={String(r.wrong)} label={t('exams.wrong')} />
          <Stat icon="radio_button_unchecked" color={colors.outline} value={String(r.blank)} label={t('exams.blank')} />
          <Stat icon="schedule" color={colors.primary} value={t('exams.minutes', { n: minutes })} label={t('exams.timeUsed')} />
        </View>

        {r.topics.length ? (
          <View className="gap-3 rounded-[20px] bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
            <Text variant="headline-sm" accessibilityRole="header">
              {t('exams.byTopic')}
            </Text>
            {r.topics.map((topic) => {
              const p = Math.round((topic.right / Math.max(1, topic.total)) * 100);
              return (
                <View key={topic.topic} className="gap-1">
                  <View className="flex-row justify-between">
                    <Text variant="body-md" weight="800" className="min-w-0 flex-1">
                      {topic.topic}
                    </Text>
                    <Text variant="body-md" weight="800">
                      {topic.right}/{topic.total}
                    </Text>
                  </View>
                  <ProgressBar value={p} height={10} />
                </View>
              );
            })}
          </View>
        ) : null}

        <View className="flex-row items-center gap-3 rounded-[20px] p-space-md" style={{ backgroundColor: '#FFF1C9' }}>
          <Icon name="bolt" size={28} color="#8a6200" />
          <Text variant="body-lg" weight="900" style={{ color: '#4a3800' }}>
            {t('exams.xpEarned', { n: examXp(r) })}
          </Text>
        </View>

        <View className="flex-row gap-2">
          <View className="flex-1">
            <TactileButton label={t('exams.tryAgain')} tone="soft" leadingIcon="replay" onPress={() => router.replace({ pathname: '/exam', params: { paper: paper.id } })} />
          </View>
          <View className="flex-1">
            <TactileButton label={t('exams.backToExams')} onPress={home} />
          </View>
        </View>

        <View className="flex-row items-center justify-between">
          <Text variant="headline-sm" accessibilityRole="header">
            {t('exams.review')}
          </Text>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: mistakesOnly }} onPress={() => setMistakesOnly((v) => !v)} className="min-h-11 flex-row items-center gap-1">
            <Icon name={mistakesOnly ? 'check_box' : 'check_box_outline_blank'} size={20} color={colors.primary} />
            <Text variant="label-md" weight="800" className="text-primary">
              {t('exams.mistakesOnly')}
            </Text>
          </Pressable>
        </View>

        {shown.length === 0 ? (
          <Text variant="body-md" className="text-on-surface-variant">
            {t('exams.noMistakes')}
          </Text>
        ) : null}
        {shown.map((m) => {
          const q = paper.questions[m.idx];
          if (!q) return null;
          return (
            <View key={m.idx} className="gap-2 rounded-[20px] bg-surface-container-lowest p-space-md" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
              <View className="flex-row items-center gap-2">
                <Icon name={m.right ? 'check_circle' : m.choice === null ? 'radio_button_unchecked' : 'cancel'} size={20} color={m.right ? '#15803d' : m.choice === null ? colors.outline : '#D92546'} />
                <Text variant="label-md" weight="900" className="text-on-surface-variant">
                  {t('exams.questionN', { n: m.idx + 1 })}
                </Text>
              </View>
              <Text variant="body-lg" weight="800">
                {q.prompt}
              </Text>
              {m.choice !== null && !m.right ? (
                <Text variant="body-md" style={{ color: '#9f1239' }}>
                  {t('exams.yourAnswer', { a: q.options[m.choice] ?? '' })}
                </Text>
              ) : null}
              {m.choice === null ? (
                <Text variant="body-md" className="text-on-surface-variant">
                  {t('exams.notAnswered')}
                </Text>
              ) : null}
              <Text variant="body-md" weight="800" style={{ color: '#15803d' }}>
                {t('exams.rightAnswer', { a: q.options[m.correct] ?? '' })}
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                {q.explanation.map((s) => s.text).join('')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setReport({ source: 'ai', ref: `${paper.id}#${q.id}`.slice(0, 200), title: `${paper.subject} · ${paper.label} · ${t('exams.questionN', { n: m.idx + 1 })}`, what: 'question' })}
                className="min-h-11 flex-row items-center gap-1 self-start"
              >
                <Icon name="flag" size={16} color={colors['on-surface-variant']} />
                <Text variant="label-md" weight="800" className="text-on-surface-variant">
                  {t('paperReport.titleQuestion')}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

function Stat({ icon, color, value, label }: { icon: string; color: string; value: string; label: string }) {
  return (
    <View className="min-w-0 flex-1 items-center rounded-2xl bg-surface-container-lowest px-1 py-2" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
      <Icon name={icon} size={18} color={color} />
      <Text variant="headline-sm" numberOfLines={1}>
        {value}
      </Text>
      <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
