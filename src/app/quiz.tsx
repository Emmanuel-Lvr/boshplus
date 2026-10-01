import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { QuizFeedbackBar, type FeedbackState } from '@/components/game/QuizFeedbackBar';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { Icon } from '@/components/ui/Icon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Text } from '@/components/ui/Text';
import { quizQuestions, quizSession } from '@/data/quiz';
import { colors } from '@/theme';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

export default function QuizScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);

  const question = quizQuestions[index];
  const isLast = index === quizQuestions.length - 1;
  const number = quizSession.startNumber + index;
  const progressPct = Math.round((number / quizSession.total) * 100);
  const feedback: FeedbackState = !checked ? 'idle' : selected === question.correct ? 'correct' : 'incorrect';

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
    if (isLast) {
      router.replace('/feedback');
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
    setChecked(false);
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title={quizSession.title} />}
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
                  QUESTION {number} / {quizSession.total}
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
                  +{quizSession.runningXp + earnedXp}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 rounded-full bg-surface-container px-2 py-1">
                <Icon name="timer" size={15} color={colors['on-surface-variant']} />
                <Text variant="label-sm" weight="600" className="text-on-surface-variant" style={{ fontSize: 12 }}>
                  {quizSession.timer}
                </Text>
              </View>
            </View>
          </View>
          <View className="flex-row items-center justify-between rounded-lg bg-surface-container-low px-3 py-1.5">
            <View className="flex-1 flex-row items-center gap-1.5">
              <Icon name="insights" size={16} color={colors.primary} />
              {/* Stitch sets only the font family here (`font-label-sm text-xs`): 12px, no tracking. */}
              <Text variant="label-sm" weight="500" className="flex-1 text-on-surface-variant" style={{ fontSize: 12, letterSpacing: 0 }} numberOfLines={1}>
                Pace: <Text variant="label-sm" weight="700" className="text-on-surface" style={{ fontSize: 12, letterSpacing: 0 }}>{quizSession.pace.accuracy}% Accuracy</Text> ({quizSession.pace.projected} projected)
              </Text>
            </View>
            <Text variant="label-sm" weight="800" className="text-secondary" style={{ fontSize: 12, letterSpacing: 0 }}>
              +{quizSession.pace.targetXp} XP Target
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
          onHint={() => Alert.alert('Hint', 'Think about what "access modifiers" protect.')}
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
              {quizSession.subjectLabel}
            </Text>
          </View>
          <View className="flex-row items-center gap-0.5 rounded-full bg-secondary-fixed/50 px-2 py-0.5">
            <Icon name="local_fire_department" size={14} color={colors.secondary} />
            <Text variant="label-sm" weight="700" className="text-secondary">
              {` ${quizSession.streak} STREAK`}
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
              {quizSession.tutor.quote}
            </Text>
          </View>
          <View className="items-center rounded-lg bg-surface-bright px-2.5 py-1">
            <Text variant="stats-counter" className="text-secondary-container" style={{ fontSize: 12, lineHeight: 16 }}>
              {quizSession.tutor.speed}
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
