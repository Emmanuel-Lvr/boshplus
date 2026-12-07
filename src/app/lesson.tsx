import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { Btn, Chip, Col, Foot, Hdr, KCard, KPill, Ms, Row, Rise, Segs, T, kp, type SegState } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { LessonDownload } from '@/components/lesson/LessonDownload';
import { Block } from '@/components/lesson/LessonBlocks';
import { VideoCard } from '@/components/lesson/VideoCard';
import { LessonDoneMoment } from '@/components/moments/LessonDone';
import { useMayPlay } from '@/components/moments/kit';
import { PopIn } from '@/components/ui/motion';
import { videosFor } from '@/content/videos';
import { findLesson } from '@/content';
import { finishesUnit, lessonSections } from '@/data/learn';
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

  // Where the student is in the lesson (board "Pick up where you stopped"): the named section on screen is remembered as they
  // read, Learn offers to continue from it, and opening with `resume` scrolls back to it once that section has been laid out.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const bodyY = useRef(0);
  const blockY = useRef<Record<number, number>>({});
  const resumed = useRef(false);
  // The page scrolls under the status bar, so a resumed section is placed below it with room for its title.
  const topInset = useSafeAreaInsets().top;
  const sections = useMemo(() => (ref && !ref.lesson.remote ? lessonSections(ref.lesson) : []), [ref]);
  const saved = useLearnStore((st) => (id ? st.places[id] : undefined));
  const [startPlace] = useState(() => (resume === '1' && id ? useLearnStore.getState().places[id] ?? null : null));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!id || !sections.length || completion !== 'idle') return;
    const seen = e.nativeEvent.contentOffset.y + 160;
    let here: (typeof sections)[number] | null = null;
    for (const sec of sections) {
      const y = blockY.current[sec.block];
      if (y !== undefined && bodyY.current + y <= seen) here = sec;
    }
    if (here && here.block > 0 && saved?.block !== here.block) useLearnStore.getState().setPlace(id, here.block, here.title);
  };
  const onBlockLayout = (index: number, y: number) => {
    blockY.current[index] = y;
    if (startPlace && !resumed.current && index === startPlace.block) {
      resumed.current = true;
      scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + y - topInset - 16), animated: false });
    }
  };

  // Opened without a valid lesson (for example a stale link): go to the path.
  if (!ref) return <Redirect href="/(tabs)/learn" />;
  // Its text is not on the phone yet: fetch it (or explain that one connection is needed).
  if (ref.lesson.remote) return <LessonDownload id={ref.lesson.id} title={ref.lesson.title} crumb={`${ref.course.subject} · ${ref.unit.title}`} />;
  const { lesson, unit, numberInUnit } = ref;
  const inUnit = unit.lessons.length;
  // The lessons before this one, plus this one once it is finished: a lesson just opened is not shown as done.
  const doneInUnit = numberInUnit - 1 + (completion === 'idle' ? 0 : 1);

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
  const segs: SegState[] = Array.from({ length: inUnit }, (_, i) => (i < doneInUnit ? 'ok' : i === doneInUnit ? 'now' : 'off'));
  const listening = listen.state !== 'idle';

  const toQuiz = () => router.replace({ pathname: '/quiz', params: { lesson: lesson.id } });

  return (
    <>
    <Screen
      scrollRef={scrollRef}
      onScroll={onScroll}
      tabBar={false}
      footer={
        <Foot>
          {completion === 'done' ? (
            <PopIn>
              <View style={{ height: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.goldBg }}>
                <Ms name="celebration" color={p.goldInk} fill />
                <T w="900" color={p.goldInk}>
                  {alreadyDone ? t('ls.finished') : t('ls.earned', { xp: lesson.xp })}
                </T>
              </View>
            </PopIn>
          ) : completion === 'completing' ? (
            <View style={{ height: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#3d5afe' }}>
              <ActivityIndicator color="#ffffff" />
              <T w="900" color="#ffffff">
                {t('ls.completing')}
              </T>
            </View>
          ) : (
            <Btn tone="gold" label={alreadyDone ? t('ls.again') : t('ls.complete', { xp: lesson.xp })} onPress={onComplete} />
          )}
        </Foot>
      }
    >
      <Hdr
        inset={false}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        backLabel={t('ls.back')}
        right={
          <Row gap={10} f1 style={{ flex: 1 }}>
            <Col f1>
              <T k="tag" color={p.primary} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                {ref.course.subject} · {unit.title}
              </T>
              <T k="lbl">{t('ls.lessonOf', { n: numberInUnit, total: inUnit })}</T>
            </Col>
            <Chip icon={listening ? 'stop' : 'volume_up'} on={listening} label={listening ? t('tutor.stopListening') : t('tutor.listen')} accessibilityLabel={listening ? t('tutor.stopListening') : t('tutor.listen')} onPress={() => listen.toggle(lessonForSpeech(lesson))} />
          </Row>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 16, paddingBottom: 24 }} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
        <Segs items={segs} accessibilityLabel={`${t('ls.lessonOf', { n: numberInUnit, total: inUnit })}. ${t('ls.unitDone', { pct: Math.round((doneInUnit / inUnit) * 100) })}`} />

        <Row gap={12} top>
          <Col gap={8} f1>
            <T k="h1" accessibilityRole="header">
              {lesson.title}
            </T>
            <Row gap={6} wrap>
              <KPill icon="schedule" iconFill={false} label={t('ls.min', { n: lesson.minutes })} />
              {alreadyDone ? <KPill label={t('ls.xpDone')} /> : <KPill xp icon="bolt" label={t('ls.xpOn', { xp: lesson.xp })} />}
            </Row>
          </Col>
          <Image source={images.reading} contentFit="contain" style={{ width: 84, height: 88 }} accessibilityLabel="Ollie reading" />
        </Row>

        {videosFor(lesson.id).map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}

        {lesson.blocks.map((block, i) => (
          <View key={i} onLayout={(e) => onBlockLayout(i, e.nativeEvent.layout.y)}>
            <Rise delay={Math.min(i, 6) * 50}>
              <Block block={block} />
            </Rise>
          </View>
        ))}

        <KCard borderColor="#7C4DFF" lipColor="#7C4DFF" style={{ gap: 12 }}>
          <Row gap={12}>
            <Image source={images.tutorAvatar} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T k="tag" color={p.violetInk}>
                {t('ls.tutor')}
              </T>
              <T k="sm" color={p.sub}>
                {t('ls.tutorBody')}
              </T>
            </Col>
          </Row>
          <Btn sm tone="violet" icon="auto_awesome" label={t('lesson.another').replace(' →', '')} onPress={() => openTutorWith(lessonHelpPrompt(lesson.title, ref.course.subject, language), lesson.id)} />
        </KCard>
      </View>
    </Screen>
    {moment ? <LessonDoneMoment title={lesson.title} xp={alreadyDone ? null : lesson.xp} onDone={toQuiz} /> : null}
    </>
  );
}
