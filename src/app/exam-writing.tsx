import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { images } from '@/assets';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { StateCard } from '@/components/hnd/HndUi';
import { Bar, Btn, Col, Foot, Hdr, Ico, K, KCard, KPill, LinkBtn, Note, Ring, Row, T, kp } from '@/components/kit';
import { Pulse } from '@/components/kit/motion';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { cancelJob, newPaper, runJob, useExamJobs, type StepOutcome } from '@/exams/writer';
import { useT } from '@/i18n';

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

  const p = kp();
  if (!job) {
    return (
      <Screen tabBar={false}>
        <Hdr inset={false} title={t('exams.writingTitle')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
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

  const live = !job.refusal && !isFailed;
  const foot = isReady ? (
    <Btn tone="gold" label={t('exams.startPaper')} trailingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/exam', params: { paper: job.paperRef! } })} />
  ) : job.refusal ? (
    job.refusal.code === 'premium_required' ? (
      <Btn tone="gold" label={t('exams.getPremium')} onPress={() => router.push('/premium')} />
    ) : (
      <Btn tone="soft" label={t('exams.backToExams')} onPress={back} />
    )
  ) : isFailed ? (
    <Btn icon="replay" label={t('exams.tryAgain')} onPress={() => void retryAll()} />
  ) : stalled ? (
    <Btn tone="soft" label={t('library.tryAgain')} onPress={() => setAttempt((n) => n + 1)} />
  ) : (
    <Btn tone="off" disabled label={t('exams.startWhenReady')} onPress={() => undefined} />
  );

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      footer={
        <Foot style={{ gap: 4 }}>
          {foot}
          {!isReady && !job.refusal ? (
            <LinkBtn
              center
              color={p.roseInk}
              label={t('exams.cancelPaper')}
              onPress={() => {
                open.current = false;
                void cancelJob(job.clientId).then(back);
              }}
            />
          ) : null}
        </Foot>
      }
    >
      <Hdr inset={false} title={`${job.subject}`} onBack={back} backLabel={t('exams.backToExams')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Col gap={10} style={{ alignItems: 'center' }}>
          <Ring value={live ? pct : isReady ? 100 : 0} color={isReady ? K.mint : K.violet} style={{ width: 168, height: 168 }} accessibilityLabel={live ? t('exams.readyCount', { n: written, total }) : undefined}>
            <Image source={isReady ? images.celebrate : images.thinking} contentFit="contain" style={{ width: 104, height: 104 }} accessibilityLabel={t('papers.ollieThinking')} />
          </Ring>
          <T k="h1" center accessibilityRole="header">
            {job.refusal ? t('exams.cannotWrite') : isReady ? t('exams.paperReady') : isFailed ? t('exams.writeFailed') : t('exams.writingNow')}
          </T>
          {live && !isReady ? (
            <View>
              <KPill lg tone="violet" icon="edit_note" label={t('exams.readyCount', { n: written, total })} />
            </View>
          ) : null}
          <T k="b" center color={p.sub}>
            {job.refusal ? job.refusal.message : isFailed ? t('exams.writeFailedBody') : t('exams.writingBody', { n: total })}
          </T>
          <SourceBadge source="ai" />
        </Col>

        {live ? (
          <KCard style={{ gap: 14 }}>
            <Step state="done" title={t('exams.stepSyllabus')} />
            <Step state={planned ? 'done' : 'now'} title={t('exams.stepPlan')} detail={snap ? snap.topics.slice(0, 4).join(' · ') : undefined} />
            <Step state={allIn ? 'done' : planned ? 'now' : 'todo'} title={t('exams.stepWrite')} detail={snap && snap.replaced > 0 ? t('exams.replaced', { n: snap.replaced }) : undefined} progress={planned && !allIn ? pct : undefined} />
            <Step state={isReady ? 'done' : allIn ? 'now' : 'todo'} title={t('exams.stepFinal')} />
          </KCard>
        ) : null}

        {stalled ? (
          <Note icon="wifi_off" iconColor={p.roseInk} style={{ backgroundColor: p.roseBg }}>
            <T k="sm" color={p.roseInk}>
              {t('exams.writingStalled')}
            </T>
          </Note>
        ) : null}

        {!isReady && live ? <Note icon="info" iconColor={p.primary}>{t('exams.canLeave')}</Note> : null}
      </View>
    </Screen>
  );
}

/** One step of the writing (board "Exam Writing"): a tick when done, a pulsing pen now, a quiet icon to come. */
function Step({ state, title, detail, progress }: { state: 'done' | 'now' | 'todo'; title: string; detail?: string; progress?: number }) {
  const t = useT();
  const p = kp();
  return (
    <Col gap={8}>
      <Row gap={12}>
        {state === 'now' ? (
          <View>
            <Pulse size={36} color="rgba(124,77,255,0.35)" spread={8} style={{ position: 'absolute' }} />
            <ArtIcon name="exam-ai-write" size={36} />
          </View>
        ) : (
          <Ico size="sm" round fill={state === 'done' ? 'mint' : undefined} tone={state === 'todo' ? 'grey' : undefined} icon={state === 'done' ? 'check' : 'fact_check'} iconSize={20} iconFill={false} />
        )}
        <Col f1>
          <T w={state === 'todo' ? '700' : '800'} color={state === 'todo' ? p.mute : p.text}>
            {title}
          </T>
          {detail ? (
            <T k="sm" color={p.sub} numberOfLines={2}>
              {detail}
            </T>
          ) : null}
        </Col>
        <T k="tag" color={state === 'done' ? p.mintInk : state === 'now' ? p.violetInk : p.mute}>
          {state === 'done' ? t('exams.stepDone') : state === 'now' ? t('exams.stepNow') : t('exams.stepNext')}
        </T>
      </Row>
      {progress !== undefined ? <Bar tone="violet" value={progress} style={{ marginLeft: 48 }} /> : null}
    </Col>
  );
}
