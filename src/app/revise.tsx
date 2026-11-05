import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { GradeButton } from '@/components/game/GradeButton';
import { ListenButton } from '@/components/game/ListenButton';
import { QuizPreparing } from '@/components/game/QuizPreparing';
import { SegmentedProgress } from '@/components/game/SegmentedProgress';
import { FlowHeader } from '@/components/layout/FlowHeader';
import { Screen } from '@/components/layout/Screen';
import { RichText } from '@/components/lesson/LessonBlocks';
import { Icon } from '@/components/ui/Icon';
import { Reveal, SwapIn } from '@/components/ui/motion';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { getActiveCourse, lessonIdsForPath } from '@/content';
import { snapshotOf } from '@/data/mistakes';
import { MAX_SEGMENTS } from '@/data/quiz-progress';
import { useListen } from '@/hooks/use-listen';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { explanationForSpeech, plainForSpeech, questionForSpeech } from '@/lib/speech-text';
import { toQuiz } from '@/questions/bank';
import { revisionDeck } from '@/srs/deck';
import { savedRevisionCards, useSavedCards } from '@/store/savedCards';
import { KIND_ICON, KIND_LABEL, type Card } from '@/srs/cards';
import { prepareRevision } from '@/srs/prepare';
import { buildQueue, GRADES, intervalLabel, previewIntervals, sessionXp, type Grade, type Queue } from '@/srs/schedule';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { colors, shadowSm } from '@/theme';
import { useStudyTimer } from '@/lib/useStudyTimer';

/** How often a forgotten card is asked again in the same session before it is left for tomorrow. */
const MAX_REASKS = 2;

/** How long a student waits for new questions to be written before revision starts with what is already saved. */
const WAIT_MS = 30_000;

/** Asked once per app run: a student who said no to AI is not asked again at every session. */
let declined = false;

const GRADE_STYLE: Record<Grade, { label: string; hint: string; bg: string; edge: string; fg: string }> = {
  again: { label: 'Again', hint: 'Forgot it', bg: '#ffe4e6', edge: '#ff4d6d', fg: '#9f1239' },
  hard: { label: 'Hard', hint: 'Barely', bg: '#fef3c7', edge: '#f59e0b', fg: '#92400e' },
  good: { label: 'Good', hint: 'Got it', bg: '#dbe1ff', edge: '#3d5afe', fg: '#183ce6' },
  easy: { label: 'Easy', hint: 'Knew it', bg: '#dcfce7', edge: '#22c55e', fg: '#14532d' },
};

/** "tomorrow", "in 3 days", for the day a card is next due. */
function whenText(day: string, today: string): string {
  const days = Math.round((new Date(`${day}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000);
  return days <= 1 ? 'tomorrow' : `in ${days} days`;
}

interface Plan {
  /** The local day the plan was made for. A session that runs past midnight still files its answers under this day. */
  today: string;
  hasCourse: boolean;
  totalCards: number;
  queue: Queue;
  order: Card[];
  isNew: Set<string>;
}

const planFor = (cards: Card[], hasCourse: boolean, today: string): Plan => {
  const queue = buildQueue(cards, useRevisionStore.getState().cards, today);
  return { today, hasCourse, totalCards: cards.length, queue, order: [...queue.due, ...queue.fresh], isNew: new Set(queue.fresh.map((c) => c.id)) };
};

/** Gets today's deck ready (writing questions for finished lessons that have none yet) and then hands it to the session. */
export default function ReviseScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const profile = useAcademicProfile();
  const [plan, setPlan] = useState<Plan | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const today = dayKey();
      const course = getActiveCourse(profile.path, profile.subjects);
      const done = course ? lessonIdsForPath(profile.path, useUserStore.getState().lessonsDone) : [];
      if (!course || done.length === 0) return setPlan(planFor([], !!course, today));

      const settings = useSettingsStore.getState();
      if (!settings.aiConsent && !declined) declined = !(await ensureAiConsent());
      const language = useSettingsStore.getState().language;
      const saved = () => revisionDeck({ course, path: profile.path, language, doneLessonIds: done, banks: useQuestionBank.getState().banks, scheduled: useRevisionStore.getState().cards, saved: savedRevisionCards(useSavedCards.getState().cards[profile.path]) });

      let timer: ReturnType<typeof setTimeout> | undefined;
      const slow = new Promise<'slow'>((resolve) => {
        timer = setTimeout(() => resolve('slow'), WAIT_MS);
      });
      const prepared = prepareRevision({ profile, course, doneLessonIds: done, language, consented: () => useSettingsStore.getState().aiConsent });
      const result = await Promise.race([prepared, slow]);
      clearTimeout(timer);
      // Writing carries on in the background and is kept for next time; this session starts with what is saved.
      const cards = result === 'slow' ? saved() : result.cards;
      if (!cancelled) setPlan(planFor(cards, true, today));
    })().catch(() => {
      if (!cancelled) setPlan(planFor([], false, dayKey()));
    });
    return () => {
      cancelled = true;
    };
    // The deck is fixed when revision opens, so that it cannot reshuffle mid-session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!plan) return <QuizPreparing lesson={false} unit={false} revise />;
  return <ReviseSession plan={plan} />;
}

function ReviseSession({ plan }: { plan: Plan }) {
  const router = useRouter();
  const profile = useAcademicProfile();
  const completeSession = useUserStore((s) => s.completeSession);
  const { today } = plan;

  const [order, setOrder] = useState<Card[]>(plan.order);
  const [pos, setPos] = useState(0);
  const [revealed, setRevealed] = useState(false);
  /** The option picked on an AI-written question (null until one is). */
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [remembered, setRemembered] = useState<string[]>([]);
  const [reasks, setReasks] = useState<Record<string, number>>({});
  const listen = useListen('revise');
  // The answer just tapped swells and the others fade for a moment before the next card comes in.
  const [chosen, setChosen] = useState<Grade | null>(null);
  const calm = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const card = order[pos];
  const quiz = useMemo(() => (card?.ai ? toQuiz(card.ai.question) : null), [card]);
  const previews = useMemo(() => (card ? previewIntervals(useRevisionStore.getState().cards[card.id], today) : null), [card, today]);

  const finish = (rememberedIds: string[], answered: number) => {
    listen.stop();
    if (answered > 0) {
      completeSession({ academicPath: profile.path, xp: sessionXp(rememberedIds.length), answered: 0, correct: 0, source: 'review' });
      router.replace({ pathname: '/feedback', params: { to: '/(tabs)/practice' } });
    } else {
      router.back();
    }
  };

  const onGrade = (grade: Grade) => {
    if (!card) return;
    useRevisionStore.getState().grade(card.id, grade, today);
    const ok = grade !== 'again';
    if (ok) {
      haptic.success();
      playSound('correct');
    } else {
      haptic.select();
    }
    const nextResults = [...results, ok];
    const nextRemembered = ok && !remembered.includes(card.id) ? [...remembered, card.id] : remembered;
    let nextOrder = order;
    if (!ok && (reasks[card.id] ?? 0) < MAX_REASKS) {
      nextOrder = [...order, card];
      setReasks({ ...reasks, [card.id]: (reasks[card.id] ?? 0) + 1 });
    }
    setResults(nextResults);
    setRemembered(nextRemembered);
    if (pos + 1 >= nextOrder.length) return finish(nextRemembered, nextResults.length);
    setOrder(nextOrder);
    setPos(pos + 1);
    setRevealed(false);
    setPicked(null);
    listen.stop();
  };

  const choose = (grade: Grade) => {
    if (chosen) return;
    haptic.select();
    setChosen(grade);
    timer.current = setTimeout(
      () => {
        setChosen(null);
        onGrade(grade);
      },
      calm ? 0 : 200,
    );
  };

  /** Picks an option on an AI-written question: the answer shows at once, and a wrong one goes to My Mistakes as in a quiz. */
  const onPick = (i: number) => {
    if (!card?.ai || !quiz || picked !== null) return;
    setPicked(i);
    useQuestionBank.getState().asked(card.ai.bankKey, [card.ai.question.id]);
    if (i === quiz.correct) {
      haptic.success();
      playSound('correct');
    } else {
      haptic.error();
      playSound('wrong');
      useMistakesStore.getState().record(card.ai.bankKey, quiz.id, i, snapshotOf(quiz, { label: card.lessonTitle }));
    }
  };

  /* ------------------------------------------------------------------ nothing to revise */
  if (!card) {
    const noLessons = plan.totalCards === 0;
    return (
      <Screen tabBar={false} headerPadding={8} header={<FlowHeader title="Revise" />}>
        <View className="items-center gap-space-md px-gutter pt-12">
          <Image source={noLessons ? images.reading : images.celebrate} contentFit="contain" style={{ width: 170, height: 180 }} accessibilityLabel="Professor Ollie" />
          <Text variant="headline-md" className="text-center">
            {noLessons ? 'Finish a lesson to unlock revision' : 'You are all caught up!'}
          </Text>
          <Text variant="body-md" className="text-center text-on-surface-variant">
            {noLessons
              ? 'Every lesson you finish adds questions, key ideas and formulas here. Ollie brings each one back just before you would forget it.'
              : plan.queue.nextDue
                ? `Nothing is due right now. Your next review is ${whenText(plan.queue.nextDue, today)}.`
                : 'There are no new cards today. Finish another lesson to add more.'}
          </Text>
          <View className="w-full max-w-[420px] gap-space-sm pt-space-sm">
            <TactileButton label={noLessons || !plan.hasCourse ? 'Go to Learn' : 'Practice questions'} size="md" trailingIcon="arrow_forward" onPress={() => router.replace(noLessons ? '/(tabs)/learn' : '/quiz')} />
            <TactileButton label="Back to Practice" tone="soft" size="md" onPress={() => router.back()} />
          </View>
        </View>
      </Screen>
    );
  }

  /* ------------------------------------------------------------------ a card */
  const total = order.length;
  const isNew = plan.isNew.has(card.id) && !(card.id in useRevisionStore.getState().cards);
  const isAi = !!quiz;
  const answered = isAi ? picked !== null : revealed;
  const wrong = isAi && picked !== null && picked !== quiz.correct;
  // A right pick is graded by how sure the student was; a wrong one is simply "again".
  const gradeChoices: Grade[] = !answered ? [] : !isAi ? GRADES : wrong ? ['again'] : ['hard', 'good', 'easy'];
  const spoken = quiz
    ? picked === null
      ? questionForSpeech(quiz.prompt, quiz.options)
      : explanationForSpeech(quiz.explanation)
    : plainForSpeech(revealed ? `${card.front}. ${card.back.replace(/\n/g, '. ')}` : card.front);
  const backLines = card.back.split('\n');
  const tileState = (i: number): AnswerState => {
    if (!quiz || picked === null) return 'default';
    if (i === quiz.correct) return 'correct';
    return i === picked ? 'incorrect' : 'default';
  };

  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<FlowHeader title="Revise" />}
      belowHeader={
        <View className="gap-space-xs bg-surface px-gutter py-space-sm" style={{ boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
          <View className="flex-row items-center gap-space-xs">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={results.length > 0 ? 'Finish revising' : 'Close'}
              onPress={() => finish(remembered, results.length)}
              className="h-10 w-10 items-center justify-center rounded-full bg-surface-container"
            >
              <Icon name="close" size={20} color={colors['on-surface']} />
            </Pressable>
            <View className="flex-1 flex-row items-baseline justify-between px-space-xs">
              <Text variant="label-md" weight="800" className="text-on-surface">
                {`Card ${Math.min(pos + 1, total)} of ${total}`}
              </Text>
              <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                {remembered.length ? `${remembered.length} remembered` : ''}
              </Text>
            </View>
          </View>
          {total <= MAX_SEGMENTS ? <SegmentedProgress results={results} total={total} showCurrent /> : <ProgressBar value={Math.round((results.length / total) * 100)} height={10} inset={2} trackColor={colors['surface-container-high']} />}
        </View>
      }
      footer={
        <View className="w-full max-w-[640px] self-center px-gutter py-space-md">
          {!answered ? (
            isAi ? (
              <Text variant="label-md" weight="700" className="py-3 text-center text-on-surface-variant">
                Pick the answer you think is right
              </Text>
            ) : (
              <TactileButton
                label="Show answer"
                size="md"
                trailingIcon="visibility"
                labelWeight="800"
                onPress={() => {
                  haptic.tap();
                  playSound('select');
                  setRevealed(true);
                }}
              />
            )
          ) : (
            <View className="flex-row gap-space-xs">
              {gradeChoices.map((g, i) => {
                const st = GRADE_STYLE[g];
                const lone = gradeChoices.length === 1;
                return (
                  <GradeButton
                    key={g}
                    index={i}
                    label={lone ? 'Continue' : st.label}
                    sub={lone ? 'It comes back soon' : previews ? intervalLabel(previews[g]) : ''}
                    bg={st.bg}
                    edge={st.edge}
                    fg={st.fg}
                    mode={chosen === null ? 'idle' : chosen === g ? 'chosen' : 'faded'}
                    accessibilityLabel={`${lone ? 'Continue' : st.label}: ${st.hint}. Comes back ${previews ? intervalLabel(previews[g]).toLowerCase() : ''}`}
                    onPress={() => choose(g)}
                  />
                );
              })}
            </View>
          )}
        </View>
      }
    >
      <SwapIn key={`${pos}-${card.id}`} className="w-full max-w-[640px] gap-space-md self-center px-gutter pt-space-md">
        <View className="flex-row flex-wrap items-center gap-space-xs">
          <View className="flex-row items-center gap-1 rounded-full bg-primary-fixed px-3 py-1">
            <Icon name={KIND_ICON[card.kind]} size={14} color={colors.primary} />
            <Text variant="label-sm" weight="800" className="text-on-primary-fixed">
              {KIND_LABEL[card.kind].toUpperCase()}
            </Text>
          </View>
          {isNew ? (
            <View className="rounded-full bg-tertiary-fixed px-2.5 py-1">
              <Text variant="label-sm" weight="800" className="text-tertiary">
                NEW
              </Text>
            </View>
          ) : null}
        </View>

        <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: shadowSm }}>
          <Text variant="label-sm" weight="700" className="text-on-surface-variant" numberOfLines={1}>
            {card.lessonTitle}
          </Text>
          <View className="flex-row items-start gap-space-sm">
            <View className="min-w-0 flex-1">
              <Text variant="headline-sm" style={{ fontSize: 20, lineHeight: 28 }}>
                {card.front.replace(/\*\*/g, '')}
              </Text>
            </View>
            <ListenButton state={listen.state} onPress={() => listen.toggle(spoken)} />
          </View>

          {isAi ? (
            <>
              <View className="gap-space-sm pt-space-xs">
                {quiz.options.map((text, i) => (
                  <Reveal key={`${card.id}-${i}`} index={i} step={60}>
                    <AnswerTile letter={['A', 'B', 'C', 'D'][i]} text={text} state={tileState(i)} disabled={picked !== null} onPress={() => onPick(i)} />
                  </Reveal>
                ))}
              </View>
              {picked !== null ? (
                <Reveal index={0}>
                  <View className="rounded-xl bg-primary-fixed/40 p-space-sm">
                    <RichText text={card.ai!.question.explanation} />
                  </View>
                </Reveal>
              ) : null}
            </>
          ) : revealed ? (
            <Reveal index={0} className="gap-space-xs border-t border-outline-variant pt-space-sm">
              <View className="gap-1.5 rounded-xl bg-primary-fixed/40 p-space-sm">
                {backLines.map((line, i) => (
                  <RichText key={i} text={line} />
                ))}
              </View>
            </Reveal>
          ) : (
            <Text variant="body-sm" className="text-on-surface-variant">
              Say the answer to yourself, then tap Show answer.
            </Text>
          )}
        </View>

        {answered ? (
          <Text variant="label-sm" weight="700" className="text-center text-on-surface-variant">
            {wrong ? 'That one will come back soon.' : 'How well did you remember it?'}
          </Text>
        ) : null}
      </SwapIn>
    </Screen>
  );
}
