import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { AccessibilityInfo, ActivityIndicator, View, type ScrollViewInstance } from 'react-native';

import { images } from '@/assets';
import { Btn, Foot, Ms, Rise, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { OllieBubble, RoundBtn, StepBar, TopRow, type StepState } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { LessonDownload } from '@/components/lesson/LessonDownload';
import { DoneSteps, LessonHead, StepBody } from '@/components/lesson/LessonSteps';
import { VideoCard } from '@/components/lesson/VideoCard';
import { LessonDoneMoment } from '@/components/moments/LessonDone';
import { useMayPlay } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { videosFor } from '@/content/videos';
import { findLesson } from '@/content';
import { finishesUnit } from '@/data/learn';
import { lessonSteps, stepOfBlock, type LessonStep } from '@/data/lesson-steps';
import { lessonHelpPrompt } from '@/data/tutor-handoff';
import { useListen } from '@/hooks/use-listen';
import { useLearnStore } from '@/learn/store';
import { useDownloadsStore } from '@/lessons/downloads';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { lessonForSpeech } from '@/lib/speech-text';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { useAcademicPath } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

type Completion = 'idle' | 'completing' | 'done';

export default function LessonScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const t = useT();
  const language = useSettingsStore((st) => st.language);
  const { id, resume } = useLocalSearchParams<{ id?: string; resume?: string }>();
  const path = useAcademicPath();
  // A lesson approved after the app was built redraws this screen when its text arrives; opening it clears its NEW tag.
  useDownloadsStore((st) => st.version);
  const markSeen = useDownloadsStore((st) => st.markSeen);
  useEffect(() => {
    if (id?.startsWith('gen-')) markSeen([id]);
  }, [id, markSeen]);
  // A lesson id from another academic path is simply not found.
  const ref = findLesson(path, id);
  // Reads the lesson aloud with the student's chosen voice, and stops by itself when the screen is left.
  const listen = useListen('lesson');
  const [completion, setCompletion] = useState<Completion>('idle');
  const completeLesson = useUserStore((s) => s.completeLesson);
  // Read once on entry: a lesson pays out the first time only.
  const [alreadyDone] = useState(() => useUserStore.getState().lessonsDone.includes(id ?? ''));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // The "lesson finished" moment (canvas "BoshPlus app animations", board 1) plays over the lesson, then the quiz opens.
  const mayPlay = useMayPlay();
  const [moment, setMoment] = useState(false);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // The lesson opens one step at a time (canvas "BoshPlus Lesson + Quiz redesign"). Each new step is remembered, Learn offers
  // to continue from it, and opening with `resume` starts there. A lesson already finished is for looking things up: it is
  // shown whole.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const steps = useMemo(() => (ref && !ref.lesson.remote ? lessonSteps(ref.lesson.blocks) : []), [ref]);
  const [startPlace] = useState(() => (resume === '1' && id ? (useLearnStore.getState().places[id] ?? null) : null));
  const [moved, setMoved] = useState<number | null>(null);
  const at = Math.min(moved ?? stepOfBlock(steps, startPlace?.block), Math.max(0, steps.length - 1));
  const [lookBack, setLookBack] = useState(false);

  // Opened without a valid lesson (for example a stale link): go to the path.
  if (!ref) return <Redirect href="/(tabs)/learn" />;
  // Its text is not on the phone yet: fetch it (or explain that one connection is needed).
  if (ref.lesson.remote) return <LessonDownload id={ref.lesson.id} title={ref.lesson.title} crumb={`${ref.course.subject} · ${ref.unit.title}`} />;
  const { lesson, unit, numberInUnit } = ref;
  const inUnit = unit.lessons.length;
  const onLast = at >= steps.length - 1;

  const nameOf = (step: LessonStep, i: number) => step.title ?? (step.kind === 'example' ? t('ls.example') : step.kind === 'last' ? t('ls.check') : t('ls.stepN', { n: i + 1 }));
  const onContinue = () => {
    const next = Math.min(at + 1, steps.length - 1);
    setMoved(next);
    setLookBack(false);
    haptic.select();
    playSound('select');
    // Learn says where the student stopped, by the name of the step (or of the last one that has a name).
    const named = steps.slice(0, next + 1).findLast((step) => step.title);
    useLearnStore.getState().setPlace(lesson.id, steps[next].start, named?.title ?? nameOf(steps[next], next));
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(t('ls.stepOf', { n: next + 1, total: steps.length }));
  };

  const onComplete = () => {
    if (completion !== 'idle') return;
    // The lesson is done: the voice stops rather than talking on over the reward.
    listen.stop();
    // The last lesson of its unit: Learn shows the "unit finished" moment when the student is back on the path.
    if (!alreadyDone && finishesUnit(unit, useUserStore.getState().lessonsDone, lesson.id)) useLearnStore.getState().setCelebrate(unit.id);
    completeLesson(lesson.id, lesson.xp, path);
    // Finished: there is no place to come back to.
    useLearnStore.getState().clearPlace(lesson.id);
    haptic.success();
    playSound('complete');
    setCompletion('completing');
    if (mayPlay) {
      setMoment(true);
      timers.current.push(setTimeout(() => setCompletion('done'), 600));
      return;
    }
    timers.current.push(
      setTimeout(() => {
        setCompletion('done');
        timers.current.push(setTimeout(() => router.replace({ pathname: '/quiz', params: { lesson: lesson.id } }), 900));
      }, 600),
    );
  };

  const p = kp();
  const s = soft();
  const bar: StepState[] = steps.map((_, i) => (alreadyDone || i < at ? 'done' : i === at ? 'now' : 'off'));
  const stepLabel = (i: number) => t('ls.stepOf', { n: i + 1, total: steps.length });
  const listening = listen.state !== 'idle';
  // The voice reads from the step on screen to the end, so the student can follow along with Continue.
  const toRead = alreadyDone || at === 0 ? lesson : { ...lesson, title: '', blocks: lesson.blocks.slice(steps[at].start) };

  const toQuiz = () => router.replace({ pathname: '/quiz', params: { lesson: lesson.id } });
  const showTutor = alreadyDone || at > 0 || steps.length < 2;
  const head = <LessonHead unit={unit.short} place={t('ls.lessonOf', { n: numberInUnit, total: inUnit })} title={lesson.title} minutes={lesson.minutes} xp={alreadyDone ? null : lesson.xp} />;
  // The videos come right under the first idea.
  const videos = videosFor(lesson.id).map((video) => <VideoCard key={video.id} video={video} />);
  const whole = (step: LessonStep, i: number) => (
    <Fragment key={i}>
      <StepBody blocks={lesson.blocks.slice(step.start, step.end)} label={stepLabel(i)} />
      {i === 0 ? videos : null}
    </Fragment>
  );

  return (
    <>
    <Screen
      scrollRef={scrollRef}
      background={s.page}
      tabBar={false}
      footerBackground={s.page}
      footerShadow="none"
      footer={
        <Foot style={{ backgroundColor: s.page, borderTopColor: s.lip }}>
          {completion === 'done' ? (
            <PopIn>
              <View style={{ height: 56, marginBottom: 5, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.goldBg }}>
                <Ms name="celebration" color={p.goldInk} fill />
                <T w="900" color={p.goldInk}>
                  {alreadyDone ? t('ls.finished') : t('ls.earned', { xp: lesson.xp })}
                </T>
              </View>
            </PopIn>
          ) : completion === 'completing' ? (
            <View style={{ height: 56, marginBottom: 5, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#7c4dff' }}>
              <ActivityIndicator color="#ffffff" />
              <T w="900" color="#ffffff">
                {t('ls.completing')}
              </T>
            </View>
          ) : alreadyDone || onLast ? (
            <Btn tone="gold" label={alreadyDone ? t('ls.again') : t('ls.finish', { xp: lesson.xp })} onPress={onComplete} />
          ) : (
            <Btn tone="violet" label={t('qz.continue')} trailingIcon="arrow_forward" onPress={onContinue} />
          )}
        </Foot>
      }
    >
      <TopRow>
        <RoundBtn icon="arrow_back" label={t('ls.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <StepBar items={bar} label={alreadyDone ? t('ls.stepsDone', { n: steps.length }) : stepLabel(at)} />
        <RoundBtn {...(listening ? { icon: 'stop' } : { art: 'ui-listen' as const })} on={listening} label={listening ? t('tutor.stopListening') : t('ls.listen')} onPress={() => listen.toggle(lessonForSpeech(toRead))} />
      </TopRow>
      <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 24 }}>
        {alreadyDone ? (
          <>
            {head}
            {steps.map(whole)}
          </>
        ) : (
          <>
            {at === 0 ? head : <DoneSteps label={at === 1 ? nameOf(steps[0], 0) : t('ls.stepsDone', { n: at })} open={lookBack} onToggle={() => setLookBack((v) => !v)} />}
            {at > 0 && lookBack ? (
              <>
                {head}
                {steps.slice(0, at).map(whole)}
              </>
            ) : null}
            {steps[at] ? (
              <Rise key={at} delay={60}>
                <StepBody blocks={lesson.blocks.slice(steps[at].start, steps[at].end)} label={stepLabel(at)} stepwise />
              </Rise>
            ) : null}
            {at === 0 ? videos : null}
          </>
        )}

        {showTutor ? (
          <OllieBubble
            avatar={<Image source={images.tutorAvatar} contentFit="cover" style={{ width: 50, height: 50, borderRadius: 25 }} accessible={false} accessibilityIgnoresInvertColors />}
            title={t('ls.stuck')}
            body={t('ls.stuckBody')}
            onPress={() => openTutorWith(lessonHelpPrompt(lesson.title, ref.course.subject, language), lesson.id)}
          />
        ) : null}
      </View>
    </Screen>
    {moment ? <LessonDoneMoment title={lesson.title} xp={alreadyDone ? null : lesson.xp} onDone={toQuiz} /> : null}
    </>
  );
}
