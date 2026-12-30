import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { images } from '@/assets';
import { QuietLink, SoftFoot, SoftState, softPage } from '@/components/exam-centre/ExamParts';
import { SourceBadge } from '@/components/exam-centre/SourceBadge';
import { Btn, Col, K, Ms, Rise, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, SoftCard, TitleRow } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { BOB, Moves } from '@/components/onboarding/introMotion';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { PopIn } from '@/components/ui/motion';
import { cancelJob, followJob, newPaper, useExamJobs, type StepOutcome } from '@/exams/writer';
import { useT } from '@/i18n';
import { isDark } from '@/theme';

/**
 * Following Professor Ollie as he writes an exam: one square for each question that fills as it is ready, which step he is on,
 * and how many questions the checks threw out and he wrote again. The writing goes on when this screen is left, for as long as
 * the app is open (`followJob`); the Exam Centre shows it, and picks it up again after the app was closed. When the paper is
 * ready it is on the phone and can be sat straight away.
 */
export default function ExamWritingScreen() {
  const t = useT();
  const router = useRouter();
  const { job: clientId } = useLocalSearchParams<{ job?: string }>();
  const job = useExamJobs((s) => (clientId ? s.jobs[clientId] : undefined));
  const [outcome, setOutcome] = useState<StepOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/past-questions'));

  useEffect(() => {
    if (!clientId) return;
    let here = true;
    void followJob(clientId).then((o) => {
      if (here) setOutcome(o);
    });
    return () => {
      here = false;
    };
  }, [clientId, attempt]);

  const p = kp();
  const s = soft();
  if (!job) {
    return (
      <Screen tabBar={false} background={s.page}>
        <TitleRow title={t('xn.newPaper')} onBack={back} />
        <View style={{ paddingHorizontal: 16 }}>
          <SoftState image={images.paperProblem} title={t('exams.jobGone')}>
            <Btn tone="violet" label={t('exams.backToExams')} onPress={back} />
          </SoftState>
        </View>
      </Screen>
    );
  }

  const snap = job.snapshot;
  const total = snap?.questionCount ?? job.input.count;
  const written = Math.min(total, snap?.written ?? 0);
  const isReady = !!job.paperRef;
  const isFailed = snap?.status === 'failed' || snap?.status === 'cancelled' || outcome === 'failed';
  const stopped = !!job.refusal || isFailed;
  const stalled = !isReady && !stopped && (outcome === 'offline' || outcome === 'error');
  const planned = !!snap;
  const allIn = !!snap && snap.done >= snap.batches;

  const retryAll = async () => {
    const next = await newPaper({ ...job.input }, job.subject);
    useExamJobs.getState().remove(job.clientId);
    router.replace({ pathname: '/exam-writing', params: { job: next } });
  };

  const foot = isReady ? (
    <Btn tone="gold" label={t('exams.startPaper')} trailingIcon="arrow_forward" onPress={() => router.replace({ pathname: '/exam', params: { paper: job.paperRef! } })} />
  ) : job.refusal ? (
    job.refusal.code === 'premium_required' ? (
      <Btn tone="gold" label={t('exams.getPremium')} trailingIcon="arrow_forward" onPress={() => router.push('/premium')} />
    ) : (
      <Btn tone="violet" label={t('exams.backToExams')} onPress={back} />
    )
  ) : isFailed ? (
    <Btn tone="gold" label={t('exams.tryAgain')} onPress={() => void retryAll()} />
  ) : stalled ? (
    <Btn
      tone="gold"
      label={t('library.tryAgain')}
      onPress={() => {
        setOutcome(null);
        setAttempt((n) => n + 1);
      }}
    />
  ) : (
    <Btn tone="violet" label={t('xn.keepStudying')} onPress={() => router.navigate('/')} />
  );

  const headline = job.refusal ? t('exams.cannotWrite') : isFailed ? t('exams.writeFailed') : isReady ? t('exams.paperReady') : t('xn.questionsReady', { n: written, total });
  const kind = job.input.kind === 'topics' ? t('xn.topicPaper') : t('xn.kindMock');

  return (
    <Screen
      tabBar={false}
      bottomPad={24}
      {...softPage()}
      footer={
        <SoftFoot style={{ gap: 2 }}>
          {foot}
          {!isReady && !job.refusal ? <QuietLink label={t('exams.cancelPaper')} color={p.roseInk} onPress={() => void cancelJob(job.clientId).then(back)} /> : null}
        </SoftFoot>
      }
    >
      <TitleRow title={t('xn.newPaper')} onBack={back} label={t('exams.backToExams')} />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <View style={{ height: 150, alignItems: 'center', justifyContent: 'flex-end', marginBottom: -14 }}>
          {isReady || stopped || stalled ? (
            <PopIn>
              <Image source={isReady ? images.celebrate : stalled ? images.offline : images.paperProblem} contentFit="contain" style={{ width: 150, height: 150 }} accessible={false} accessibilityIgnoresInvertColors />
            </PopIn>
          ) : (
            <Moves frames={BOB} duration={3000} loop ease="inOut">
              <Image source={images.writing} contentFit="contain" style={{ width: 160, height: 150 }} accessibilityLabel={t('papers.ollieThinking')} accessibilityIgnoresInvertColors />
            </Moves>
          )}
        </View>

        <Rise>
          <SoftCard big style={{ borderRadius: 20, gap: 4 }}>
            <View style={{ alignItems: 'center' }}>
              <Eyebrow>{`${job.subject} · ${kind}`}</Eyebrow>
            </View>
            <T size={24} lh={30} w="900" center accessibilityRole="header">
              {headline}
            </T>
            {stopped ? (
              <T lh={22} w="600" center color={p.sub}>
                {job.refusal ? (job.refusal.code === 'unauthorized' ? t('xn.signInToWrite') : job.refusal.message) : t('exams.writeFailedBody')}
              </T>
            ) : (
              <Slots written={isReady ? total : written} total={total} busy={!isReady && !stalled} label={t('exams.readyCount', { n: isReady ? total : written, total })} />
            )}
          </SoftCard>
        </Rise>

        {stalled ? (
          <View accessibilityLiveRegion="polite" style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.roseBg }}>
            <T lh={21} w="800" color={p.roseInk}>
              {t('exams.writingStalled')}
            </T>
          </View>
        ) : null}

        {stopped ? null : (
          <SoftCard style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
            <Step state="done" title={t('exams.stepSyllabus')} />
            <Step state={planned ? 'done' : stalled ? 'todo' : 'now'} title={t('exams.stepPlan')} />
            <Step state={allIn ? 'done' : planned && !stalled ? 'now' : 'todo'} title={t('exams.stepWrite')} detail={snap && snap.replaced > 0 ? t('exams.replaced', { n: snap.replaced }) : undefined} />
            <Step state={isReady ? 'done' : allIn && !stalled ? 'now' : 'todo'} title={t('xn.finalCheck')} />
          </SoftCard>
        )}

        {isReady ? (
          <View style={{ alignItems: 'center' }}>
            <SourceBadge source="ai" />
          </View>
        ) : !stopped && !stalled ? (
          <T lh={22} w="700" center color={p.sub} style={{ marginHorizontal: 14 }}>
            {t('xn.canLeave')}
          </T>
        ) : null}
      </View>
    </Screen>
  );
}

const IN_A_ROW = 10;

/** One square for each question: a tick when it is ready, violet while it is being written, its number until then. */
function Slots({ written, total, busy, label }: { written: number; total: number; busy: boolean; label: string }) {
  const p = kp();
  const s = soft();
  const dark = isDark();
  const rows = Array.from({ length: Math.ceil(total / IN_A_ROW) }, (_, r) => r);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: total, now: written }} style={{ gap: 5, marginTop: 10 }}>
      {rows.map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 5 }}>
          {Array.from({ length: IN_A_ROW }, (_, c) => {
            const i = r * IN_A_ROW + c;
            if (i >= total) return <View key={c} style={{ flex: 1 }} />;
            const done = i < written;
            const now = busy && i === written;
            return (
              <View key={c} style={{ flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? (dark ? p.mintBg : '#dcf7e6') : now ? K.violet : dark ? s.track : '#f3f0ff' }}>
                {done ? (
                  <PopIn>
                    <Ms name="check" size={20} color={dark ? p.mintInk : '#11803c'} />
                  </PopIn>
                ) : (
                  <T size={14} lh={18} w="900" color={now ? '#ffffff' : p.sub} maxFontSizeMultiplier={1.05}>
                    {i + 1}
                  </T>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** One step of the writing: a tick when done, turning now, an empty ring to come. */
function Step({ state, title, detail }: { state: 'done' | 'now' | 'todo'; title: string; detail?: string }) {
  const t = useT();
  const p = kp();
  const word = state === 'done' ? t('exams.stepDone') : state === 'now' ? t('exams.stepNow') : t('exams.stepNext');
  return (
    <Row accessible accessibilityLabel={[title, word, detail].filter(Boolean).join('. ')} gap={10} style={{ minHeight: 36, paddingVertical: 4 }}>
      <View style={{ width: 26, alignItems: 'center' }}>
        {state === 'done' ? <ArtIcon name="ui-done" size={26} /> : state === 'now' ? <ActivityIndicator size="small" color={soft().ink} /> : <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: soft().track }} />}
      </View>
      <Col f1>
        <T lh={20} w={state === 'now' ? '900' : '700'} color={state === 'todo' ? p.sub : p.text}>
          {title}
        </T>
        {detail ? (
          <T size={13} lh={18} w="600" color={p.sub}>
            {detail}
          </T>
        ) : null}
      </Col>
    </Row>
  );
}
