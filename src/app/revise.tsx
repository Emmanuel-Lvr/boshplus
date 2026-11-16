import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { images } from '@/assets';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { GradeButton } from '@/components/game/GradeButton';
import { QuizPreparing } from '@/components/game/QuizPreparing';
import { Bar, Btn, Col, Foot, Hdr, Ico, KCard, KPill, LinkBtn, Row, Segs, T, kp, type SegState } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { RichText } from '@/components/lesson/LessonBlocks';
import { Reveal, SwapIn } from '@/components/ui/motion';
import { getActiveCourse, lessonIdsForPath } from '@/content';
import { snapshotOf } from '@/data/mistakes';
import { MAX_SEGMENTS } from '@/data/quiz-progress';
import { useListen } from '@/hooks/use-listen';
import { useT } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { explanationForSpeech, plainForSpeech, questionForSpeech } from '@/lib/speech-text';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { toQuiz } from '@/questions/bank';
import { KIND_ICON, KIND_LABEL, type Card } from '@/srs/cards';
import { revisionDeck } from '@/srs/deck';
import { prepareRevision } from '@/srs/prepare';
import { buildQueue, GRADES, intervalLabel, previewIntervals, sessionXp, type Grade, type Queue } from '@/srs/schedule';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { savedRevisionCards, useSavedCards } from '@/store/savedCards';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

/** How often a forgotten card is asked again in the same session before it is left for tomorrow. */
const MAX_REASKS = 2;

/** How long a student waits for new questions to be written before revision starts with what is already saved. */
const WAIT_MS = 30_000;

/** Asked once per app run: a student who said no to AI is not asked again at every session. */
let declined = false;

const GRADE_LOOK: Record<Grade, { label: 'rv.again' | 'rv.hard' | 'rv.good' | 'rv.easy'; hint: 'rv.hintAgain' | 'rv.hintHard' | 'rv.hintGood' | 'rv.hintEasy'; icon: string; color: string; edge: string }> = {
  again: { label: 'rv.again', hint: 'rv.hintAgain', icon: 'replay', color: '#FF4D6D', edge: '#d92546' },
  hard: { label: 'rv.hard', hint: 'rv.hintHard', icon: 'sentiment_neutral', color: '#FFC93C', edge: '#DDA312' },
  good: { label: 'rv.good', hint: 'rv.hintGood', icon: 'sentiment_satisfied', color: '#3d5afe', edge: '#2741d9' },
  easy: { label: 'rv.easy', hint: 'rv.hintEasy', icon: 'sentiment_very_satisfied', color: '#22C55E', edge: '#16A34A' },
};

/** "tomorrow", "in 3 days", for the day a card is next due. */
function whenText(day: string, today: string, t: ReturnType<typeof useT>): string {
  const days = Math.round((new Date(`${day}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000);
  return days <= 1 ? t('rv.tomorrow') : t('rv.inDays', { n: days });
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
  const t = useT();
  const p = kp();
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
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/practice');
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
      <Screen tabBar={false}>
        <Hdr inset={false} title={t('practice.reviewTitle')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/practice'))} backIcon="close" backLabel={t('rv.close')} />
        <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingTop: 32 }}>
          <Image source={noLessons ? images.reading : images.celebrate} contentFit="contain" style={{ width: 170, height: 180 }} accessibilityLabel="Professor Ollie" />
          <T k="h2" center>
            {noLessons ? t('rv.lessTitle') : t('rv.caught')}
          </T>
          <T k="b" center color={p.sub}>
            {noLessons ? t('rv.lessBody') : plan.queue.nextDue ? t('rv.nextDue', { when: whenText(plan.queue.nextDue, today, t) }) : t('rv.noNew')}
          </T>
          <View style={{ alignSelf: 'stretch', gap: 10, paddingTop: 8 }}>
            <Btn label={noLessons || !plan.hasCourse ? t('rv.goLearn') : t('rv.practiceQ')} trailingIcon="arrow_forward" onPress={() => router.replace(noLessons ? '/(tabs)/learn' : '/quiz')} />
            <Btn tone="soft" label={t('rv.backPractice')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/practice'))} />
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

  const segMap: SegState[] = Array.from({ length: total }, (_, i) => (i < results.length ? (results[i] ? 'ok' : 'no') : i === results.length ? 'now' : 'off'));
  const left = Math.max(0, total - results.length);

  return (
    <Screen
      tabBar={false}
      footer={
        <Foot>
          {!answered ? (
            isAi ? (
              <T k="lbl" center color={p.sub} style={{ paddingVertical: 14 }}>
                {t('rv.pick')}
              </T>
            ) : (
              <Btn
                label={t('rv.show')}
                onPress={() => {
                  haptic.tap();
                  playSound('select');
                  setRevealed(true);
                }}
              />
            )
          ) : (
            <Col gap={10}>
              <T k="lbl" center color={p.sub}>
                {wrong ? t('rv.soon') : t('rv.howWell')}
              </T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {gradeChoices.map((g, i) => {
                  const look = GRADE_LOOK[g];
                  const lone = gradeChoices.length === 1;
                  const when = previews ? intervalLabel(previews[g]) : '';
                  return (
                    <GradeButton
                      key={g}
                      index={i}
                      label={lone ? t('rv.continue') : t(look.label)}
                      sub={lone ? t('rv.comesBack') : when}
                      icon={look.icon}
                      color={look.color}
                      edge={look.edge}
                      mode={chosen === null ? 'idle' : chosen === g ? 'chosen' : 'faded'}
                      accessibilityLabel={`${lone ? t('rv.continue') : t(look.label)}: ${t(look.hint)}. ${t('rv.comesBackIn', { when: when.toLowerCase() })}`}
                      onPress={() => choose(g)}
                    />
                  );
                })}
              </View>
            </Col>
          )}
        </Foot>
      }
    >
      <Hdr
        inset={false}
        title={t('rv.cardOf', { n: Math.min(pos + 1, total), total })}
        onBack={() => finish(remembered, results.length)}
        backIcon="close"
        backLabel={results.length > 0 ? t('rv.finish') : t('rv.close')}
        right={<KPill lg tone="violet" icon="style" label={t('rv.left', { n: left })} style={{ marginRight: 10 }} />}
      />
      <View style={{ paddingHorizontal: 16, gap: 16, paddingBottom: 24 }}>
        {total <= MAX_SEGMENTS ? <Segs items={segMap} accessibilityLabel={t('rv.cardOf', { n: Math.min(pos + 1, total), total })} /> : <Bar thick value={Math.round((results.length / total) * 100)} />}

        {/* The deck: two cards peek out from under the one on top. */}
        <View>
          <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, top: 20, bottom: -20, borderRadius: 22, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, opacity: 0.5 }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 10, right: 10, top: 10, bottom: -10, borderRadius: 22, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, opacity: 0.8 }} />
          <SwapIn key={`${pos}-${card.id}`}>
            <KCard flat accessibilityLabel={t('rv.flashcard')} style={{ minHeight: 360, gap: 14, borderWidth: 1.5 }}>
              <Row gap={8}>
                <Ico size="sm" tone="blue" icon={KIND_ICON[card.kind]} iconFill={false} />
                <T k="tag" color={p.sub} numberOfLines={1} style={{ flex: 1 }}>
                  {KIND_LABEL[card.kind]} · {card.lessonTitle}
                </T>
                {isNew ? <KPill fill="gold" label={t('rv.new')} /> : null}
              </Row>

              <View style={{ flex: 1, justifyContent: 'center', gap: 12 }}>
                <T k="h2" center>
                  {card.front.replace(/\*\*/g, '')}
                </T>

                {isAi ? (
                  <>
                    <Col gap={10}>
                      {quiz.options.map((text, i) => (
                        <Reveal key={`${card.id}-${i}`} index={i} step={60}>
                          <AnswerTile letter={['A', 'B', 'C', 'D'][i]} text={text} state={tileState(i)} disabled={picked !== null} onPress={() => onPick(i)} />
                        </Reveal>
                      ))}
                    </Col>
                    {picked !== null ? (
                      <Reveal index={0}>
                        <View style={{ padding: 12, borderRadius: 16, backgroundColor: p.tint }}>
                          <RichText text={card.ai!.question.explanation} />
                        </View>
                      </Reveal>
                    ) : null}
                  </>
                ) : revealed ? (
                  <Reveal index={0}>
                    <Col gap={8} style={{ alignItems: 'center' }}>
                      <View style={{ alignSelf: 'stretch', height: 1.5, backgroundColor: p.line }} />
                      {backLines.map((line, i) => (
                        <T key={i} k="h3" center color={p.primary}>
                          {line.replace(/\*\*/g, '')}
                        </T>
                      ))}
                    </Col>
                  </Reveal>
                ) : (
                  <T k="sm" center color={p.sub}>
                    {t('rv.sayIt')}
                  </T>
                )}
              </View>

              <LinkBtn center icon={listen.state !== 'idle' ? 'stop' : 'volume_up'} label={listen.state !== 'idle' ? t('tutor.stopListening') : t('tutor.listen')} onPress={() => listen.toggle(spoken)} />
            </KCard>
          </SwapIn>
        </View>
      </View>
    </Screen>
  );
}
