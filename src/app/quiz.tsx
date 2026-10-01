import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar, type FeedbackState } from '@/components/game/QuizFeedbackBar';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { exams, getPaper, getPaperSubject } from '@/data/past-questions';
import { quizQuestions, quizSession } from '@/data/quiz';
import { usePapersStore } from '@/store/papers';
import { colors } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const mmss = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

export default function QuizScreen() {
  const router = useRouter();
  const { paper: paperId } = useLocalSearchParams<{ paper?: string }>();
  const paper = getPaper(paperId);
  const finishPaper = usePapersStore((s) => s.finish);

  const questions = paper ? paper.questions : quizQuestions;
  const session = useMemo(() => {
    if (!paper) return { ...quizSession, paperMode: false as const };
    const subject = getPaperSubject(paper.subjectId);
    const exam = exams.find((e) => e.id === subject.exam)!;
    return {
      ...quizSession,
      title: 'Past Paper',
      subjectLabel: `${subject.name} · ${exam.full} ${paper.year} · Paper ${paper.paper}`.toUpperCase(),
      startNumber: 1,
      total: questions.length,
      runningXp: 0,
      paperMode: true as const,
    };
  }, [paper, questions.length]);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [elapsed, setElapsed] = useState(0);

  // Paper mode runs a real timer; it is soft, so reaching zero never ends the paper.
  useEffect(() => {
    if (!session.paperMode) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [session.paperMode]);

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const number = session.startNumber + index;
  const progressPct = Math.round((number / session.total) * 100);
  const feedback: FeedbackState = !checked ? 'idle' : selected === question.correct ? 'correct' : 'incorrect';

  const answered = answers.length + (checked ? 1 : 0);
  const correctSoFar = answers.filter((a, i) => a === questions[i].correct).length + (checked && selected === question.correct ? 1 : 0);
  const accuracy = answered ? Math.round((correctSoFar / answered) * 100) : 0;
  const remaining = paper ? Math.max(0, paper.durationMin * 60 - elapsed) : 0;
  const timerText = paper ? mmss(remaining) : session.timer;
  const speedText = paper ? (answered ? `${Math.max(1, Math.round(elapsed / answered))}s` : '—') : session.tutor.speed;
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
    if (selected === question.correct) setEarnedXp((xp) => xp + question.xp);
  };

  const onContinue = () => {
    if (selected === null) return;
    const nextAnswers = [...answers, selected];
    if (isLast) {
      if (paper) {
        const correct = nextAnswers.filter((a, i) => a === questions[i].correct).length;
        finishPaper({ paperId: paper.id, correct, total: questions.length, answers: nextAnswers, seconds: elapsed });
        router.replace('/paper-results');
      } else {
        router.replace('/feedback');
      }
      return;
    }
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
        <View className="gap-space-xs px-gutter py-space-sm" style={{ backgroundColor: 'rgba(252,248,255,0.95)', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <View className="flex-row items-center justify-between gap-space-xs">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Exit quiz"
              onPress={() => Alert.alert('Leave quiz?', 'Your progress in this session will be lost.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => router.back() }])}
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
                <Text variant="stats-counter" className="text-on-secondary-container" style={{ fontSize: 12, lineHeight: 16 }}>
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
                {session.paperMode ? (
                  answered ? (
                    <>
                      Pace:{' '}
                      <Text variant="label-sm" weight="700" className="text-on-surface" style={{ fontSize: 12, letterSpacing: 0 }}>
                        {accuracy}% Accuracy
                      </Text>{' '}
                      ({Math.round((accuracy / 100) * session.total)}/{session.total} projected)
                    </>
                  ) : (
                    'Pace: answer a question to start'
                  )
                ) : (
                  <>
                    Pace:{' '}
                    <Text variant="label-sm" weight="700" className="text-on-surface" style={{ fontSize: 12, letterSpacing: 0 }}>
                      {session.pace.accuracy}% Accuracy
                    </Text>{' '}
                    ({session.pace.projected} projected)
                  </>
                )}
              </Text>
            </View>
            <Text variant="label-sm" weight="800" className="text-secondary" style={{ fontSize: 12, letterSpacing: 0 }}>
              +{session.paperMode ? session.total * 10 : session.pace.targetXp} XP Target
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
              {` ${session.streak} STREAK`}
            </Text>
          </View>
        </View>

        <Text variant="headline-md">{question.prompt}</Text>

        <View className="flex-row items-center gap-space-md rounded-xl bg-surface-container-low p-space-sm">
          <Image
            source={images.tutorAvatar}
            contentFit="contain"
            style={{ height: 56, width: 56, borderRadius: 28, backgroundColor: colors['surface-bright'], padding: 4 }}
          />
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
              key={`${question.id}-${i}`}
              letter={LETTERS[i]}
              text={text}
              state={tileState(i)}
              xp={question.xp}
              disabled={checked}
              onPress={() => setSelected(i)}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}
