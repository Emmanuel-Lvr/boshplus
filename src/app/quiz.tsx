import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { useListen } from '@/hooks/use-listen';
import { haptic } from '@/lib/haptics';
import { explanationForSpeech, questionForSpeech } from '@/lib/speech-text';
import { playSound } from '@/lib/sounds';
import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar, type FeedbackState } from '@/components/game/QuizFeedbackBar';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { PopIn, SwapIn, Reveal } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { pathInfo } from '@/academic';
import { QuizPreparing, SourceChip } from '@/components/game/QuizPreparing';
import { ListenButton } from '@/components/game/ListenButton';
import { SegmentedProgress } from '@/components/game/SegmentedProgress';
import { MAX_SEGMENTS, runOfCorrect } from '@/data/quiz-progress';
import { reviewBatch, snapshotOf } from '@/data/mistakes';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import { quizSession, type QuizQuestion } from '@/data/quiz';
import type { EnsureStatus } from '@/questions/service';
import { useStudySet } from '@/questions/useStudySet';
import { ensureAiConsent } from '@/lib/consent';
import { useQuestionBank } from '@/store/question-bank';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useStreak, useUserStore } from '@/store/user';
import { colors, glass } from '@/theme';
import { useStudyTimer } from '@/lib/useStudyTimer';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const mmss = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

export default function QuizScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const router = useRouter();
  const { paper: paperId, mode, subject: subjectFilter, lesson: lessonParam, unit: unitParam } = useLocalSearchParams<{ paper?: string; mode?: string; subject?: string; lesson?: string; unit?: string }>();
  const profile = useAcademicProfile();
  const path = profile.path;
  const reviewMode = mode === 'mistakes';
  // Papers, lessons and units are looked up inside the student's own path; ids from another path are "not found".
  const paper = reviewMode ? undefined : getPaper(path, paperId);
  const finishPaper = usePapersStore((s) => s.finish);
  const { record, clear, setLastReview } = useMistakesStore.getState();
  const streak = useStreak();
  const completeSession = useUserStore((s) => s.completeSession);

  // The review batch is fixed when the session starts, so clearing a question mid-session
  // does not shift the list under the student.
  const [reviewItems] = useState(() => (reviewMode ? reviewBatch(path, useMistakesStore.getState().items, subjectFilter) : []));

  // Lesson quiz, unit test or daily practice. The questions are AI-written for this student's lesson or syllabus (saved ones first,
  // new ones written when needed), and fixed when the session starts so they cannot reshuffle mid-quiz.
  const prepared = useStudySet({ enabled: !reviewMode && !paper && !paperId, lessonParam, unitParam });
  const study = prepared.study;

  const questions: QuizQuestion[] = reviewMode ? reviewItems.map((e) => e.question) : paper ? paper.questions : (study?.questions ?? []);
  const session = useMemo(() => {
    if (reviewMode) {
      const only = subjectFilter ? reviewItems[0]?.subject.name : undefined;
      return {
        ...quizSession,
        title: 'Fix My Mistakes',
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

  // Leaving by a swipe from the edge or the Android back button must ask first, exactly as the close button does: otherwise a
  // slip of the thumb throws the session away. The swipe is switched off on this screen (an iOS swipe cannot be taken back once
  // it starts), and the back button is intercepted. `leaving` lets the screen's own exits (finishing, or "Leave") through.
  const navigation = useNavigation();
  const leaving = useRef(false);
  const hasProgress = answers.length > 0 || checked;
  const leaveText = reviewMode ? 'Questions you already got right stay cleared.' : paper ? 'Your answers are saved. You can continue this paper later from Past Questions.' : 'Your progress in this session will be lost.';
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (leaving.current || !hasProgress) return;
        e.preventDefault();
        Alert.alert(reviewMode ? 'Leave review?' : 'Leave quiz?', leaveText, [
          { text: 'Stay', style: 'cancel' },
          {
            text: 'Leave',
            style: 'destructive',
            onPress: () => {
              leaving.current = true;
              navigation.dispatch(e.data.action);
            },
          },
        ]);
      }),
    [navigation, hasProgress, reviewMode, leaveText],
  );

  if (prepared.loading) return <QuizPreparing lesson={!!lessonParam} unit={!!unitParam} />;

  // Nothing to review (for example, opened from a stale link): go back to the bank.
  if (reviewMode && questions.length === 0) return <Redirect href="/mistakes" />;
  // No questions to ask: a paper that is not part of this academic path (stale link), or a quiz whose questions could not be
  // written (offline, AI not allowed, server busy). Say why and offer a way on, instead of silently dropping the student on Practice.
  if (!reviewMode && questions.length === 0) {
    const retry = () => router.replace({ pathname: '/quiz', params: { ...(lessonParam ? { lesson: lessonParam } : {}), ...(unitParam ? { unit: unitParam } : {}) } });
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
  const answered = results.length;
  const correctSoFar = results.filter(Boolean).length;
  const run = runOfCorrect(results);
  const progressPct = Math.round((answered / session.total) * 100);
  const remaining = paper ? Math.max(0, paper.durationMin * 60 - elapsed) : 0;
  const timerText = paper ? mmss(remaining) : mmss(elapsed);
  const speedText = answered ? `${Math.max(1, Math.round(elapsed / answered))}s` : '—';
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
    playSound(right ? 'correct' : 'wrong');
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
      leaving.current = true;
      if (reviewMode) {
        const fixed = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        completeSession({ academicPath: path, xp: fixed * 10, answered: questions.length, correct: fixed, source: 'review' });
        setLastReview({ fixed, total: questions.length });
        router.replace('/mistakes');
      } else if (paper) {
        const correct = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        completeSession({ academicPath: path, xp: correct * 10, answered: questions.length, correct, source: 'paper' });
        finishPaper({ paperId: paper.id, correct, total: questions.length, answers: nextAnswers, seconds: elapsed });
        router.replace('/paper-results');
      } else {
        const correct = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        completeSession({ academicPath: path, xp: earnedXp, answered: questions.length, correct, source: 'quiz' });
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
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title={session.title} />}
      belowHeader={
        <View className="gap-space-xs px-gutter py-space-sm" style={{ backgroundColor: glass(0.95), boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <View className="flex-row items-center justify-between gap-space-xs">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Exit quiz"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-container"
            >
              <Icon name="close" size={20} color={colors['on-surface']} />
            </Pressable>
            <View className="flex-1 flex-row items-baseline justify-between px-space-xs">
              <Text variant="label-md" weight="800" className="text-on-surface">
                {`Question ${number} of ${session.total}`}
              </Text>
              <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                {answered ? `${correctSoFar} of ${answered} right` : ''}
              </Text>
            </View>
            <View className="flex-row items-center gap-space-xs">
              <View className="flex-row items-center gap-1 rounded-full bg-secondary-container/20 px-2.5 py-1">
                <Icon name="bolt" size={16} color={colors['secondary-container']} />
                <Text variant="stats-counter" className="text-secondary" style={{ fontSize: 12, lineHeight: 16 }}>
                  {`+${session.runningXp + earnedXp}`}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-1">
                <Icon name="timer" size={15} color={colors['on-surface-variant']} />
                <Text variant="label-sm" weight="600" className="text-on-surface-variant" style={{ fontSize: 12 }}>
                  {timerText}
                </Text>
              </View>
            </View>
          </View>
          {/* One segment per question, so the whole session reads at a glance; a long paper keeps a plain bar. */}
          {session.total <= MAX_SEGMENTS ? (
            <SegmentedProgress results={results} total={session.total} showCurrent={!checked} />
          ) : (
            <ProgressBar value={progressPct} height={10} inset={2} trackColor={colors['surface-container-high']} />
          )}
        </View>
      }
      footer={
        <QuizFeedbackBar
          state={feedback}
          question={question}
          canCheck={selected !== null}
          isLast={isLast}
          hintShown={hintShown}
          run={run}
          onHint={() => {
            haptic.success();
            setHintShown(true);
          }}
          onCheck={onCheck}
          onContinue={onContinue}
          onFlag={() => Alert.alert('Thanks', 'We flagged this question for review.')}
          onListen={() => listen.toggle(explanationForSpeech(question.explanation))}
          listenState={listen.state}
        />
      }
    >
      {/* Keyed by question: each new question slides in, and its answers follow one after another. */}
      <SwapIn key={index} className="w-full max-w-[640px] gap-space-md self-center px-gutter pt-space-md">
        <View className="flex-row flex-wrap items-center gap-space-xs">
          <View className="rounded-full bg-primary-fixed px-3 py-1">
            <Text variant="label-sm" weight="800" className="tracking-wide text-on-primary-fixed">
              {session.subjectLabel}
            </Text>
          </View>
          {study ? <SourceChip source={study.source} status={study.status} /> : null}
          {/* The streak chip makes way for the run of right answers, so the row never grows a second line. */}
          {run >= 2 ? (
            <PopIn key={run}>
              <View className="flex-row items-center gap-0.5 rounded-full bg-primary-fixed px-2 py-0.5">
                <Icon name="bolt" size={14} color={colors.primary} />
                <Text variant="label-sm" weight="800" className="text-on-primary-fixed">
                  {` ${run} IN A ROW`}
                </Text>
              </View>
            </PopIn>
          ) : (
            <View className="flex-row items-center gap-0.5 rounded-full bg-secondary-fixed/50 px-2 py-0.5">
              <Icon name="local_fire_department" size={14} color={colors.secondary} />
              <Text variant="label-sm" weight="700" className="text-secondary">
                {` ${streak} STREAK`}
              </Text>
            </View>
          )}
        </View>

        <View className="flex-row items-start gap-space-sm">
          <Text variant="headline-md" className="min-w-0 flex-1">
            {question.prompt}
          </Text>
          <ListenButton state={listen.state} onPress={() => listen.toggle(questionForSpeech(question.prompt, question.options))} />
        </View>

        <View className="flex-row items-center gap-space-md rounded-xl bg-surface-container-low p-space-sm">
          <Image source={images.hint} contentFit="contain" style={{ height: 62, width: 55 }} accessibilityLabel="Ollie with a tip" />
          <View className="min-w-0 flex-1">
            <Text variant="label-md" weight="700" className="text-primary">
              {hintShown || checked ? 'Professor Ollie says:' : 'Professor Ollie'}
            </Text>
            <Text variant="body-sm" numberOfLines={hintShown || checked ? 3 : 1} className="text-on-surface-variant">
              {hintShown || checked ? `"${tip}"` : 'Stuck? Tap Hint and I’ll give you a nudge.'}
            </Text>
          </View>
          <View className="items-center rounded-lg bg-surface-bright px-2.5 py-1">
            <Text variant="stats-counter" className="text-secondary-container" style={{ fontSize: 12, lineHeight: 16 }}>
              {speedText}
            </Text>
            <Text variant="label-sm" weight="800" className="text-outline" style={{ fontSize: 10, lineHeight: 12 }}>
              SPEED
            </Text>
          </View>
        </View>

        <View className="gap-space-sm pt-space-xs">
          {question.options.map((text, i) => (
            <Reveal key={`${index}-${i}`} index={i} step={70}>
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
            </Reveal>
          ))}
        </View>
      </SwapIn>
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
  return (
    <Screen tabBar={false} headerPadding={8} header={<FlowHeader title={title} />} bottomPad={24}>
      <View className="w-full max-w-xl items-center gap-space-md self-center px-margin pt-space-xl">
        <Image source={images[copy.image]} contentFit="contain" style={{ width: 140, height: 140 }} accessibilityLabel="Professor Ollie" />
        <Text variant="headline-sm" className="text-center" accessibilityRole="header">
          {copy.title}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {copy.body}
        </Text>
        <View className="mt-space-sm w-full gap-space-sm">
          {reason === 'no-consent' ? (
            <TactileButton label="Allow and try again" leadingIcon="check" radius={12} labelWeight="800" onPress={onAllow} />
          ) : onRetry ? (
            <TactileButton label="Try again" leadingIcon="refresh" radius={12} labelWeight="800" onPress={onRetry} />
          ) : null}
          <TactileButton label={reason === 'missing-paper' ? 'Go to Papers' : 'Back to Practice'} tone="soft" size="md" labelWeight="700" onPress={onLeave} />
        </View>
      </View>
    </Screen>
  );
}
