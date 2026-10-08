import { Image } from 'expo-image';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar, type FeedbackState } from '@/components/game/QuizFeedbackBar';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { reviewBatch } from '@/data/mistakes';
import { pathInfo } from '@/academic';
import { findLesson, findUnit, lessonIdsForPath, lessonScoreKey, unitScoreKey, unitTestQuestions } from '@/content';
import { dailyPractice, practiceRound } from '@/content/questions';
import { getPaper, getPaperSubject } from '@/data/past-questions';
import { quizSession, type QuizQuestion } from '@/data/quiz';
import { dayKey } from '@/lib/progress';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useStreak, useUserStore } from '@/store/user';
import { colors, glass } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const mmss = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

export default function QuizScreen() {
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

  // Lesson quiz, unit test or daily practice. Fixed when the session starts so it cannot reshuffle mid-quiz.
  const [study] = useState(() => {
    if (reviewMode || paper || paperId) return null;
    const lessonRef = findLesson(path, lessonParam);
    if (lessonRef) {
      const course = lessonRef.course;
      return { title: 'Lesson Quiz', label: `${course.subject} · ${lessonRef.lesson.title}`, questions: lessonRef.lesson.questions, scoreKey: lessonScoreKey(lessonRef.lesson.id), returnTo: '/(tabs)/learn' };
    }
    const unitRef = findUnit(path, unitParam);
    if (unitRef) {
      return { title: 'Unit Test', label: `${unitRef.course.subject} · ${unitRef.unit.title}`, questions: unitTestQuestions(unitRef.unit), scoreKey: unitScoreKey(unitRef.unit.id), returnTo: '/(tabs)/learn' };
    }
    const done = lessonIdsForPath(path, useUserStore.getState().lessonsDone);
    // Each round asks the next questions of today's shuffled pool: how many were answered today says which round this is.
    const answeredToday = useUserStore.getState().daily[dayKey()]?.paths?.[path]?.questions ?? 0;
    const questions = dailyPractice({ academicPath: path, subjects: profile.subjects, doneLessonIds: done, seed: dayKey(), batch: practiceRound(answeredToday) });
    return { title: 'Daily Practice', label: `${pathInfo(path).short} · Mixed practice`, questions, scoreKey: undefined, returnTo: '/(tabs)' };
  });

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
      title: 'Past Paper',
      subjectLabel: `${subject.name} · ${exam.label} ${paper.year} · Paper ${paper.paper}`.toUpperCase(),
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

  // The timer is soft: reaching zero in a paper never ends it.
  useEffect(() => {
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Nothing to review (for example, opened from a stale link): go back to the bank.
  if (reviewMode && questions.length === 0) return <Redirect href="/mistakes" />;
  // A paper, lesson or unit that is not part of this academic path (stale link) or has no questions.
  if (!reviewMode && questions.length === 0) return <Redirect href="/(tabs)/practice" />;

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const number = session.startNumber + index;
  const progressPct = Math.round((number / session.total) * 100);
  const feedback: FeedbackState = !checked ? 'idle' : selected === question.correct ? 'correct' : 'incorrect';

  const answered = answers.length + (checked ? 1 : 0);
  const correctSoFar = answers.filter((a, i) => a === questions[i].correct).length + (checked && selected === question.correct ? 1 : 0);
  const accuracy = answered ? Math.round((correctSoFar / answered) * 100) : 0;
  const remaining = paper ? Math.max(0, paper.durationMin * 60 - elapsed) : 0;
  const timerText = paper ? mmss(remaining) : mmss(elapsed);
  const speedText = answered ? `${Math.max(1, Math.round(elapsed / answered))}s` : '—';
  const targetXp = paper || reviewMode ? session.total * 10 : questions.reduce((sum, q) => sum + q.xp, 0);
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
      else record(entry.paper.id, entry.question.id, selected);
    } else if (paper && !right) {
      record(paper.id, question.id, selected);
    }
  };

  const onContinue = () => {
    if (selected === null) return;
    const nextAnswers = [...answers, selected];
    if (isLast) {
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
              onPress={() => Alert.alert(reviewMode ? 'Leave review?' : 'Leave quiz?', reviewMode ? 'Questions you already got right stay cleared.' : paper ? 'Your answers are saved. You can continue this paper later from Past Questions.' : 'Your progress in this session will be lost.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => router.back() }])}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-container"
            >
              <Icon name="close" size={20} color={colors['on-surface']} />
            </Pressable>
            <View className="flex-1 px-space-xs">
              <View className="mb-1 flex-row items-center justify-between">
                <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                  QUESTION {number} / {session.total}
                </Text>
                <Text variant="label-sm" weight="900" className="text-primary">
                  {progressPct}%
                </Text>
              </View>
              <ProgressBar value={progressPct} height={10} inset={2} trackColor={colors['surface-container-high']} />
            </View>
            <View className="flex-row items-center gap-space-xs">
              <View className="flex-row items-center gap-1 rounded-full bg-secondary-container/20 px-2.5 py-1">
                <Icon name="bolt" size={16} color={colors['secondary-container']} />
                <Text variant="stats-counter" className="text-secondary" style={{ fontSize: 12, lineHeight: 16 }}>
                  +{session.runningXp + earnedXp}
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
          <View className="flex-row items-center justify-between rounded-lg bg-surface-container-low px-3 py-1.5">
            <View className="flex-1 flex-row items-center gap-1.5">
              <Icon name="insights" size={16} color={colors.primary} />
              {/* Stitch sets only the font family here (`font-label-sm text-xs`): 12px, no tracking. */}
              <Text variant="label-sm" weight="500" className="flex-1 text-on-surface-variant" style={{ fontSize: 12, letterSpacing: 0 }} numberOfLines={1}>
                {answered ? (
                  <>
                    Pace:{' '}
                    <Text variant="label-sm" weight="700" className="text-on-surface" style={{ fontSize: 12, letterSpacing: 0 }}>
                      {accuracy}% Accuracy
                    </Text>{' '}
                    ({Math.round((accuracy / 100) * session.total)}/{session.total} projected)
                  </>
                ) : (
                  'Pace: answer a question to start'
                )}
              </Text>
            </View>
            <Text variant="label-sm" weight="800" className="text-secondary" style={{ fontSize: 12, letterSpacing: 0 }}>
              +{targetXp} XP Target
            </Text>
          </View>
        </View>
      }
      footer={
        <QuizFeedbackBar
          state={feedback}
          question={question}
          canCheck={selected !== null}
          isLast={isLast}
          onHint={() => Alert.alert('Hint', tip)}
          onCheck={onCheck}
          onContinue={onContinue}
          onFlag={() => Alert.alert('Thanks', 'We flagged this question for review.')}
        />
      }
    >
      <View className="w-full max-w-[640px] gap-space-md self-center px-gutter pt-space-md">
        <View className="flex-row flex-wrap items-center gap-space-xs">
          <View className="rounded-full bg-primary-fixed px-3 py-1">
            <Text variant="label-sm" weight="800" className="tracking-wide text-on-primary-fixed">
              {session.subjectLabel}
            </Text>
          </View>
          <View className="flex-row items-center gap-0.5 rounded-full bg-secondary-fixed/50 px-2 py-0.5">
            <Icon name="local_fire_department" size={14} color={colors.secondary} />
            <Text variant="label-sm" weight="700" className="text-secondary">
              {` ${streak} STREAK`}
            </Text>
          </View>
        </View>

        <Text variant="headline-md">{question.prompt}</Text>

        <View className="flex-row items-center gap-space-md rounded-xl bg-surface-container-low p-space-sm">
          <Image source={images.hint} contentFit="contain" style={{ height: 62, width: 55 }} accessibilityLabel="Ollie with a tip" />
          <View className="min-w-0 flex-1">
            <Text variant="label-md" weight="700" className="text-primary">
              Professor Ollie says:
            </Text>
            <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
              {`"${tip}"`}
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
            <AnswerTile
              key={`${index}-${i}`}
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
          ))}
        </View>
      </View>
    </Screen>
  );
}
