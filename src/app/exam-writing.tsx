import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { HndHeader, StateCard } from '@/components/hnd/HndUi';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { cancelJob, newPaper, runJob, useExamJobs, type StepOutcome } from '@/exams/writer';
import { useT } from '@/i18n';
import { colors } from '@/theme';

/**
 * Following Professor Ollie as he writes an exam: how many questions are ready, which step he is on, and how many questions
 * the checks threw out and he wrote again. The writing goes on while this screen is open; leaving pauses it, and coming back
 * (from Home) carries on. When the paper is ready it is on the phone and can be sat straight away.
 */
export default function ExamWritingScreen() {
  const t = useT();
  const router = useRouter();
  const { job: clientId } = useLocalSearchParams<{ job?: string }>();
  const job = useExamJobs((s) => (clientId ? s.jobs[clientId] : undefined));
  const [outcome, setOutcome] = useState<StepOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);
  const open = useRef(true);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  useEffect(() => {
    open.current = true;
    if (!clientId) return;
    void runJob(clientId, () => open.current).then((o) => {
      if (open.current) setOutcome(o);
    });
    return () => {
      open.current = false;
    };
  }, [clientId, attempt]);

  if (!job) {
    return (
      <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.writingTitle')} subtitle={t('exams.title')} onBack={back} />}>
        <View className="px-margin pt-space-md">
          <StateCard image={images.thinking} title={t('exams.jobGone')} action={t('exams.backToExams')} onAction={back} />
        </View>
      </Screen>
    );
  }

  const snap = job.snapshot;
  const total = snap?.questionCount ?? job.input.count;
  const written = Math.min(total, snap?.written ?? 0);
  const pct = Math.round((written / Math.max(1, total)) * 100);
  const isReady = !!job.paperRef;
  const isFailed = snap?.status === 'failed' || snap?.status === 'cancelled' || outcome === 'failed';
  const stalled = !isReady && !isFailed && !job.refusal && (outcome === 'offline' || outcome === 'error');
  const planned = !!snap;
  const allIn = !!snap && snap.done >= snap.batches;

  const retryAll = async () => {
    const next = await newPaper({ ...job.input }, job.subject);
    useExamJobs.getState().remove(job.clientId);
    router.replace({ pathname: '/exam-writing', params: { job: next } });
  };

  return (
    <Screen tabBar={false} headerPadding={16} header={<HndHeader title={t('exams.writingTitle')} subtitle={job.subject} onBack={back} />} bottomPad={24}>
      <View className="gap-space-md px-margin pt-space-md">
        <View className="items-center gap-2">
          <Image source={isReady ? images.celebrate : images.thinking} contentFit="contain" style={{ width: 128, height: 128 }} accessibilityLabel={t('papers.ollieThinking')} />
          <Text variant="headline-md" className="text-center" accessibilityRole="header">
            {job.refusal ? t('exams.cannotWrite') : isReady ? t('exams.paperReady') : isFailed ? t('exams.writeFailed') : t('exams.writingNow')}
          </Text>
          <Text variant="body-md" className="text-center text-on-surface-variant">
            {job.refusal ? job.refusal.message : isFailed ? t('exams.writeFailedBody') : t('exams.writingBody', { n: total })}
          </Text>
          <SourceBadge source="ai" />
        </View>

        {!job.refusal && !isFailed ? (
          <View className="gap-1.5" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: written }}>
            <View className="flex-row justify-between">
              <Text variant="label-lg" weight="900">
                {t('exams.readyCount', { n: written, total })}
              </Text>
            </View>
            <View className="h-3 overflow-hidden rounded-full bg-surface-container">
              <View className="h-3 rounded-full bg-primary" style={{ width: `${Math.max(3, pct)}%` }} />
            </View>
          </View>
        ) : null}

        {!job.refusal && !isFailed ? (
          <View className="rounded-[20px] bg-surface-container-lowest" style={{ borderWidth: 1, borderColor: colors['outline-variant'] }}>
            <Step state="done" title={t('exams.stepSyllabus')} />
            <Step state={planned ? 'done' : 'now'} title={t('exams.stepPlan')} detail={snap ? snap.topics.slice(0, 4).join(' · ') : undefined} />
            <Step state={allIn ? 'done' : planned ? 'now' : 'todo'} title={t('exams.stepWrite')} detail={snap && snap.replaced > 0 ? t('exams.replaced', { n: snap.replaced }) : undefined} />
            <Step state={isReady ? 'done' : allIn ? 'now' : 'todo'} title={t('exams.stepFinal')} last />
          </View>
        ) : null}

        {stalled ? (
          <View className="flex-row items-start gap-2 rounded-2xl p-3" style={{ backgroundColor: '#fff7f5' }}>
            <Icon name="wifi_off" size={20} color={colors.error} />
            <Text variant="body-sm" className="min-w-0 flex-1">
              {t('exams.writingStalled')}
            </Text>
          </View>
        ) : null}

        {!isReady && !isFailed && !job.refusal ? (
          <View className="flex-row items-start gap-2 rounded-2xl bg-surface-container-low p-3">
            <Icon name="info" size={20} color={colors.primary} />
            <Text variant="body-sm" className="min-w-0 flex-1 text-on-surface-variant">
              {t('exams.canLeave')}
            </Text>
          </View>
        ) : null}

        {isReady ? (
          <TactileButton label={t('exams.startPaper')} trailingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/exam', params: { paper: job.paperRef! } })} />
        ) : job.refusal ? (
          job.refusal.code === 'premium_required' ? (
            <TactileButton label={t('exams.getPremium')} tone="reward" onPress={() => router.push('/premium')} />
          ) : (
            <TactileButton label={t('exams.backToExams')} tone="soft" onPress={back} />
          )
        ) : isFailed ? (
          <TactileButton label={t('exams.tryAgain')} leadingIcon="replay" onPress={() => void retryAll()} />
        ) : stalled ? (
          <TactileButton label={t('library.tryAgain')} tone="soft" onPress={() => setAttempt((n) => n + 1)} />
        ) : (
          <TactileButton label={t('exams.startWhenReady')} disabled onPress={() => undefined} />
        )}
        {!isReady && !job.refusal ? (
          <TactileButton
            label={t('exams.cancelPaper')}
            tone="outline"
            size="sm"
            onPress={() => {
              open.current = false;
              void cancelJob(job.clientId).then(back);
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function Step({ state, title, detail, last }: { state: 'done' | 'now' | 'todo'; title: string; detail?: string; last?: boolean }) {
  return (
    <View className="min-h-[52px] flex-row items-center gap-3 px-4 py-2" style={{ borderBottomWidth: last ? 0 : 1, borderColor: colors['surface-container'], backgroundColor: state === 'now' ? '#f5f3ff' : undefined }}>
      <Icon name={state === 'done' ? 'check_circle' : state === 'now' ? 'progress_activity' : 'radio_button_unchecked'} size={22} color={state === 'done' ? '#15803d' : state === 'now' ? colors.primary : colors.outline} />
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight={state === 'now' ? '900' : '800'} style={{ color: state === 'todo' ? colors['on-surface-variant'] : colors['on-surface'] }}>
          {title}
        </Text>
        {detail ? (
          <Text variant="body-sm" className="text-on-surface-variant" numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
