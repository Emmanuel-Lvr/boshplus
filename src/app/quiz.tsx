import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar, sheetFooter, type FeedbackState } from '@/components/game/QuizFeedbackBar';
import { QuizPreparing, sourceLabel } from '@/components/game/QuizPreparing';
import { Btn, Col, Hdr, IconBtn, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Eyebrow, OllieBubble, Rich, RoundBtn, SoftCard, StepBar, TopRow, type StepState } from '@/components/kit/SoftParts';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { Reveal, SwapIn } from '@/components/ui/motion';
import { findLesson } from '@/content';
import { isComboRun, runOfCorrect, segmentStates } from '@/data/quiz-progress';
import { reviewBatch, snapshotOf } from '@/data/mistakes';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import { quizSession, type QuizQuestion } from '@/data/quiz';
import { useAnswerInView } from '@/hooks/use-answer-in-view';
import { useListen } from '@/hooks/use-listen';
import { useT } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { explanationForSpeech, questionForSpeech } from '@/lib/speech-text';
import { useStudyTimer } from '@/lib/useStudyTimer';
import type { EnsureStatus } from '@/questions/service';
import { useStudySet } from '@/questions/useStudySet';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useQuestionBank } from '@/store/question-bank';
import { useUserStore } from '@/store/user';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const mmss = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

export default function QuizScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const { paper: paperId, mode, subject: subjectFilter, lesson: lessonParam, unit: unitParam, quick: quickParam, from } = useLocalSearchParams<{ paper?: string; mode?: string; subject?: string; lesson?: string; unit?: string; quick?: string; from?: string }>();
  const quick = Math.max(0, Math.min(10, Number(quickParam) || 0));
  const profile = useAcademicProfile();
  const path = profile.path;
  const reviewMode = mode === 'mistakes';
  // Papers, lessons and units are looked up inside the student's own path; ids from another path are "not found".
  const paper = reviewMode ? undefined : getPaper(path, paperId);
  const finishPaper = usePapersStore((s) => s.finish);
  const { record, clear, setLastReview } = useMistakesStore.getState();
  const t = useT();
  const completeSession = useUserStore((s) => s.completeSession);

  // The review batch is fixed when the session starts, so clearing a question mid-session
  // does not shift the list under the student.
  const [reviewItems] = useState(() => (reviewMode ? reviewBatch(path, useMistakesStore.getState().items, subjectFilter, from) : []));

  // Lesson quiz, unit test or daily practice. The questions are AI-written for this student's lesson or syllabus (saved ones first,
  // new ones written when needed), and fixed when the session starts so they cannot reshuffle mid-quiz.
  const prepared = useStudySet({ enabled: !reviewMode && !paper && !paperId, lessonParam, unitParam, quick });
  const study = prepared.study;

  const questions: QuizQuestion[] = reviewMode ? reviewItems.map((e) => e.question) : paper ? paper.questions : (study?.questions ?? []);
  const session = useMemo(() => {
    if (reviewMode) {
      const only = subjectFilter ? reviewItems[0]?.subject.name : undefined;
      return {
        ...quizSession,
        title: 'Fix my mistakes',
        subjectLabel: `MISTAKE BANK · ${only ? only.toUpperCase() + ' · ' : ''}${reviewItems.length} TO FIX`,
        startNumber: 1,
        total: questions.length,
        runningXp: 0,
      };
    }
    if (!paper) return { ...quizSession, title: study?.title ?? 'Quiz', subjectLabel: (study?.label ?? '').toUpperCase(), startNumber: 1, total: questions.length, runningXp: 0 };
    const subject = getPaperSubject(paper);
    const exam = pathInfo(paper.academicPath);
    return {
      ...quizSession,
      title: 'Practice Paper',
      subjectLabel: `${subject.name} · ${exam.label} · ${paper.label}`.toUpperCase(),
      startNumber: 1,
      total: questions.length,
      runningXp: 0,
    };
  }, [paper, study, reviewMode, reviewItems, subjectFilter, questions.length]);

  // An unfinished past paper picks up where the student stopped.
  const [resume] = useState(() => {
    const saved = paper ? usePapersStore.getState().sessions[paper.id] : undefined;
    return saved && saved.answers.length < (paper?.questions.length ?? 0) ? saved : undefined;
  });
  const [index, setIndex] = useState(resume?.answers.length ?? 0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);
  const [answers, setAnswers] = useState<number[]>(resume?.answers ?? []);
  const [elapsed, setElapsed] = useState(resume?.seconds ?? 0);
  // Ollie's hint for the question on screen: asked for, not handed out.
  const [hintShown, setHintShown] = useState(false);
  const listen = useListen('quiz');

  // The timer is soft: reaching zero in a paper never ends it. It starts when the questions are ready, not while they are written.
  useEffect(() => {
    if (prepared.loading) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [prepared.loading]);

  // Reading the question stops when the student answers it or moves on.
  const { stop: stopListening } = listen;
  useEffect(() => {
    stopListening();
  }, [index, checked, stopListening]);

  // The page moves up when the answer sheet would cover the answers.
  const { scrollRef, lowTile, bar, onScroll } = useAnswerInView(checked);

  // Leaving by a swipe from the edge or the Android back button must ask first, exactly as the close button does: otherwise a
  // slip of the thumb throws the session away. The swipe is switched off on this screen (an iOS swipe cannot be taken back once
  // it starts), and the back button is intercepted. `leaving` lets the screen's own exits (finishing, or "Leave") through.
  const navigation = useNavigation();
  const [leaving, setLeaving] = useState(false);
  const hasProgress = answers.length > 0 || checked;
  const leaveText = reviewMode ? 'Questions you already got right stay cleared.' : paper ? 'Your answers are saved. You can continue this paper later from Past Questions.' : 'Your progress in this session will be lost.';
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  const allowLeave = usePreventRemove(hasProgress && !leaving, ({ repeat }) => {
    Alert.alert(reviewMode ? 'Leave review?' : 'Leave quiz?', leaveText, [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  if (prepared.loading) {
    const about = lessonParam ? findLesson(path, lessonParam)?.lesson : undefined;
    const tip = about?.blocks.find((b) => b.type === 'takeaway');
    return <QuizPreparing lesson={!!lessonParam} unit={!!unitParam} about={about?.title} tip={tip?.type === 'takeaway' ? tip.text : undefined} />;
  }

  // Nothing to review (for example, opened from a stale link): go back to the bank.
  if (reviewMode && questions.length === 0) return <Redirect href="/mistakes" />;
  // No questions to ask: a paper that is not part of this academic path (stale link), or a quiz whose questions could not be
  // written (offline, AI not allowed, server busy). Say why and offer a way on, instead of silently dropping the student on Practice.
  if (!reviewMode && questions.length === 0) {
    const retry = () => router.replace({ pathname: '/quiz', params: { ...(lessonParam ? { lesson: lessonParam } : {}), ...(unitParam ? { unit: unitParam } : {}), ...(quick ? { quick: String(quick) } : {}) } });
    return (
      <QuizUnavailable
        title={session.title}
        reason={paperId ? 'missing-paper' : (study?.status ?? 'failed')}
        onRetry={paperId ? undefined : retry}
        onAllow={() => void ensureAiConsent().then((ok) => ok && retry())}
        onLeave={() => router.replace(paperId ? '/past-questions' : '/(tabs)/practice')}
      />
    );
  }

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const number = session.startNumber + index;
  const feedback: FeedbackState = !checked ? 'idle' : selected === question.correct ? 'correct' : 'incorrect';

  // What the student has got right and wrong so far, this question included once it is checked.
  const results = [...answers.map((a, i) => a === questions[i].correct), ...(checked ? [selected === question.correct] : [])];
  const correctSoFar = results.filter(Boolean).length;
  const run = runOfCorrect(results);
  const remaining = paper ? Math.max(0, paper.durationMin * 60 - elapsed) : 0;
  const timerText = paper ? mmss(remaining) : mmss(elapsed);
  const tip = question.tip ?? session.tutor.quote.replace(/^"|"$/g, '');

  const tileState = (i: number): AnswerState => {
    if (!checked) return i === selected ? 'selected' : 'default';
    if (i === question.correct) return 'correct';
    if (i === selected) return 'incorrect';
    return 'default';
  };

  const onCheck = () => {
    if (selected === null) return;
    setChecked(true);
    const right = selected === question.correct;
    // The answer lands with a feel: a bright tick for right, a firmer knock for wrong.
    if (right) haptic.success();
    else haptic.error();
    // A run of right answers (3, 5, 10 … in a row) gets a brighter sound of its own.
    const runNow = right ? runOfCorrect([...answers.map((a, i) => a === questions[i].correct), true]) : 0;
    playSound(!right ? 'wrong' : isComboRun(runNow) ? 'combo' : 'correct');
    if (right) setEarnedXp((xp) => xp + question.xp);
    // Wrong answers go into the mistake bank; a right answer in review clears the question.
    if (reviewMode) {
      const entry = reviewItems[index];
      if (right) clear(entry.mistake.key);
      else record(entry.origin.id, entry.question.id, selected);
    } else if (paper && !right) {
      record(paper.id, question.id, selected);
    } else if (!paper) {
      const origin = study?.origins[question.id];
      if (origin) {
        // Asked the moment it is answered, so leaving half way does not bring the same questions back first next time.
        useQuestionBank.getState().asked(origin.bankKey, [question.id]);
        // An AI-written question is saved whole with the mistake, since the AI will not write the same one twice.
        if (!right) record(origin.bankKey, question.id, selected, snapshotOf(question, origin));
      }
    }
  };

  const onContinue = () => {
    if (selected === null) return;
    const nextAnswers = [...answers, selected];
    if (isLast) {
      setLeaving(true);
      allowLeave();
      if (reviewMode) {
        const fixed = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        completeSession({ academicPath: path, xp: fixed * 10, answered: questions.length, correct: fixed, source: 'review' });
        const fixedAt = nextAnswers.findIndex((a, i) => a === questions[i].correct);
        const fixedEntry = fixedAt >= 0 ? reviewItems[fixedAt] : undefined;
        setLastReview({
          fixed,
          total: questions.length,
          ...(fixedEntry ? { example: { subject: fixedEntry.subject.name, question: fixedEntry.question.prompt, was: fixedEntry.question.options[fixedEntry.mistake.lastPicked] ?? '–', now: fixedEntry.question.options[fixedEntry.question.correct] ?? '' } } : {}),
        });
        router.replace('/mistakes');
      } else if (paper) {
        const correct = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        completeSession({ academicPath: path, xp: correct * 10, answered: questions.length, correct, source: 'paper' });
        finishPaper({ paperId: paper.id, correct, total: questions.length, answers: nextAnswers, seconds: elapsed });
        router.replace('/paper-results');
      } else {
        const correct = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        completeSession({ academicPath: path, xp: earnedXp, answered: questions.length, correct, source: 'quiz', seconds: elapsed });
        if (study?.scoreKey) useUserStore.getState().recordScore(study.scoreKey, correct, questions.length);
        router.replace({ pathname: '/feedback', params: { to: study?.returnTo ?? '/(tabs)' } });
      }
      return;
    }
    if (paper) usePapersStore.getState().saveSession(paper.id, { answers: nextAnswers, seconds: elapsed, at: Date.now() });
    setAnswers(nextAnswers);
    setIndex((i) => i + 1);
    setSelected(null);
    setChecked(false);
    setHintShown(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const p = kp();
  const s = soft();
  const segMap: Record<string, StepState> = { correct: 'ok', wrong: 'no', current: 'now', todo: 'off' };
  const progress = segmentStates(results, session.total, !checked).map((state) => segMap[state]);
  const xpNow = session.runningXp + earnedXp;
  // Wrong answers go into Fix my mistakes from a review, a paper, and any question whose lesson or topic is known (see onCheck).
  const saved = reviewMode || !!paper || !!study?.origins[question.id];
  const longPrompt = question.prompt.length > 110;

  return (
    <Screen
      tabBar={false}
      background={s.page}
      scrollRef={scrollRef}
      onScroll={onScroll}
      {...sheetFooter(feedback)}
      footer={
        <View ref={bar} collapsable={false}>
          <QuizFeedbackBar
          state={feedback}
          question={question}
          canCheck={selected !== null}
          isLast={isLast}
          run={run}
          saved={saved}
          onCheck={onCheck}
          onContinue={onContinue}
          onFlag={() => Alert.alert('Thanks', 'We flagged this question for review.')}
          onListen={() => listen.toggle(explanationForSpeech(question.explanation))}
          listenState={listen.state}
        />
        </View>
      }
    >
      <TopRow>
        <RoundBtn icon="close" label={t('qz.close')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <StepBar items={progress} label={`${t('qz.qOf', { n: number, total: session.total })}. ${t('qz.rightSoFar', { n: correctSoFar })}`} />
        <View accessible accessibilityLabel={t('qz.xpSoFar', { xp: xpNow })} style={{ height: 36, paddingLeft: 6, paddingRight: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${s.lip}` }}>
          <ArtIcon name="ui-xp" size={24} />
          <T w="900" lh={20} maxFontSizeMultiplier={1.1}>
            {xpNow}
          </T>
        </View>
      </TopRow>
      <View style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        {/* Keyed by question: each new question slides in, and its answers follow one after another. */}
        <SwapIn key={index} style={{ gap: 14 }}>
          <SoftCard
            headStyle={{ minHeight: 48, paddingLeft: 16, paddingRight: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}
            head={
              <>
                <View style={{ flex: 1 }}>
                  <Eyebrow color="#ffffff">{t('qz.qOf', { n: number, total: session.total })}</Eyebrow>
                </View>
                <View accessible accessibilityLabel={t('qz.timeA11y', { time: timerText })} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <ArtIcon name="ui-clock" size={22} />
                  <T k="lbl" w="900" size={14} lh={18} color="#ffffff" maxFontSizeMultiplier={1.1} style={{ fontVariant: ['tabular-nums'] }}>
                    {timerText}
                  </T>
                </View>
                <IconBtn icon={listen.state !== 'idle' && !checked ? 'stop' : 'volume_up'} color="#ffffff" label={listen.state !== 'idle' && !checked ? t('tutor.stopListening') : t('qz.listenQ')} onPress={() => listen.toggle(questionForSpeech(question.prompt, question.options))} />
              </>
            }
          >
            <Col gap={10} style={{ padding: 16, paddingBottom: 18 }}>
              <Rich k="h2" size={longPrompt ? 19 : 22} lh={longPrompt ? 26 : 30} text={question.prompt} accessibilityRole="header" />
              {checked ? null : (
                <Row gap={6} top>
                  {study && study.source !== 'backup' ? <ArtIcon name="ui-sparkles" size={20} /> : null}
                  <T k="sm" w="700" color={p.sub} style={{ flex: 1, paddingTop: 1 }}>
                    {study ? `${sourceLabel(study.source, study.status, t)} · ${study.label.split(' · ').pop()}` : session.subjectLabel}
                  </T>
                </Row>
              )}
            </Col>
          </SoftCard>

          <Col gap={8}>
            {question.options.map((text, i) => (
              <Reveal key={`${index}-${i}`} index={i} step={70}>
                <View ref={i === Math.max(question.correct, selected ?? 0) ? lowTile : undefined} collapsable={false}>
                  <AnswerTile
                    letter={LETTERS[i]}
                    text={text}
                    state={tileState(i)}
                    xp={question.xp}
                    disabled={checked}
                    onPress={() => {
                      playSound('select');
                      setSelected(i);
                    }}
                  />
                </View>
              </Reveal>
            ))}
          </Col>

          {checked ? null : (
            <View accessibilityLiveRegion="polite">
              <OllieBubble
                avatar={<Image source={images.tutorAvatar} contentFit="cover" style={{ width: 50, height: 50, borderRadius: 25 }} accessible={false} accessibilityIgnoresInvertColors />}
                title={hintShown ? t('qz.hint') : t('qz.needHint')}
                body={hintShown ? tip : t('qz.hintBody')}
                onPress={
                  hintShown
                    ? undefined
                    : () => {
                        haptic.success();
                        playSound('reply');
                        setHintShown(true);
                      }
                }
              />
            </View>
          )}
        </SwapIn>
      </View>
    </Screen>
  );
}

const UNAVAILABLE: Record<'missing-paper' | EnsureStatus, { title: string; body: string; image: 'thinking' | 'offline' }> = {
  'missing-paper': { title: 'This paper is not available', body: 'It may have been removed, or it belongs to a different exam path. Pick another paper from Papers.', image: 'thinking' },
  offline: { title: 'You are offline', body: 'Questions for this quiz are written online, and none are saved on this phone yet. Connect to the internet and try again.', image: 'offline' },
  'no-consent': { title: 'Ollie needs your OK', body: 'Practice questions are written by AI. Allow it and Ollie will write this quiz for you. You can change this any time in Settings.', image: 'thinking' },
  failed: { title: 'No questions just yet', body: 'Ollie could not write good questions for this right now. Please try again in a moment.', image: 'thinking' },
  partial: { title: 'No questions just yet', body: 'Ollie could not write good questions for this right now. Please try again in a moment.', image: 'thinking' },
  ready: { title: 'No questions just yet', body: 'There is nothing to ask here yet. Please try again in a moment.', image: 'thinking' },
  filled: { title: 'No questions just yet', body: 'There is nothing to ask here yet. Please try again in a moment.', image: 'thinking' },
};

/** Shown in place of the quiz when there are no questions to ask, with the reason and a way on. */
function QuizUnavailable({ title, reason, onRetry, onAllow, onLeave }: { title: string; reason: 'missing-paper' | EnsureStatus; onRetry?: () => void; onAllow: () => void; onLeave: () => void }) {
  const copy = UNAVAILABLE[reason];
  const p = kp();
  const router = useRouter();
  return (
    <Screen tabBar={false} bottomPad={24}>
      <Hdr inset={false} title={title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} backIcon="close" />
      <View style={{ paddingHorizontal: 16, paddingTop: 32, gap: 14, alignItems: 'center' }}>
        <Image source={images[copy.image]} contentFit="contain" style={{ width: 140, height: 140 }} accessibilityLabel="Professor Ollie" />
        <T k="h3" center accessibilityRole="header">
          {copy.title}
        </T>
        <T k="b" center color={p.sub}>
          {copy.body}
        </T>
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 8 }}>
          {reason === 'no-consent' ? <Btn label="Allow and try again" icon="check" onPress={onAllow} /> : onRetry ? <Btn label="Try again" icon="refresh" onPress={onRetry} /> : null}
          <Btn tone="soft" label={reason === 'missing-paper' ? 'Go to Papers' : 'Back to Practice'} onPress={onLeave} />
        </View>
      </View>
    </Screen>
  );
}
