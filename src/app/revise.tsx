import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { images } from '@/assets';
import { showMoment } from '@/components/moments/host';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { GradeButton } from '@/components/game/GradeButton';
import { QuizPreparing } from '@/components/game/QuizPreparing';
import { Bar, Btn, Col, Foot, Hdr, KPill, LinkBtn, Row, T, kp, type SegState } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { RichText } from '@/components/lesson/LessonBlocks';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { DeckCleared, ShimmerSegs } from '@/components/revise/DeckParts';
import { Confetti, FlipCard, LEAVE_MS, OlliePop, Verdict, XpFloat, type SwipeStamp } from '@/components/revise/FlipCard';
import { Reveal } from '@/components/ui/motion';
import { getActiveCourse, lessonIdsForPath } from '@/content';
import { snapshotOf } from '@/data/mistakes';
import { MAX_SEGMENTS } from '@/data/quiz-progress';
import { useListen } from '@/hooks/use-listen';
import { useT } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playEvent, playSound } from '@/lib/sounds';
import { explanationForSpeech, plainForSpeech, questionForSpeech } from '@/lib/speech-text';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { toQuiz } from '@/questions/bank';
import { KIND_LABEL, type Card } from '@/srs/cards';
import { revisionDeck } from '@/srs/deck';
import { prepareRevision } from '@/srs/prepare';
import { buildQueue, GRADES, intervalLabel, MAX_SESSION_XP, previewIntervals, sessionXp, XP_PER_CARD, type Grade, type Queue } from '@/srs/schedule';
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

const GRADE_LOOK: Record<Grade, { label: 'rv.again' | 'rv.hard' | 'rv.good' | 'rv.easy'; hint: 'rv.hintAgain' | 'rv.hintHard' | 'rv.hintGood' | 'rv.hintEasy'; icon: string; art: number; color: string; edge: string }> = {
  again: { label: 'rv.again', hint: 'rv.hintAgain', icon: 'replay', art: require('../../assets/images/ui/rv-again.webp'), color: '#FF4D6D', edge: '#d92546' },
  hard: { label: 'rv.hard', hint: 'rv.hintHard', icon: 'sentiment_neutral', art: require('../../assets/images/ui/rv-hard.webp'), color: '#FFC93C', edge: '#DDA312' },
  good: { label: 'rv.good', hint: 'rv.hintGood', icon: 'sentiment_satisfied', art: require('../../assets/images/ui/rv-good.webp'), color: '#3d5afe', edge: '#2741d9' },
  easy: { label: 'rv.easy', hint: 'rv.hintEasy', icon: 'sentiment_very_satisfied', art: require('../../assets/images/ui/rv-easy.webp'), color: '#22C55E', edge: '#16A34A' },
};

/** The colour of each grade's swipe stamp: a dark shade of its colour, readable on white. */
const STAMP_INK: Record<Grade, string> = { again: '#B3123A', hard: '#6F5400', good: '#2741D9', easy: '#04694B' };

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

/** `limit` keeps a short session (Learn's "Short on time?" asks for 5 cards): the cards left over stay due for later. */
const planFor = (cards: Card[], hasCourse: boolean, today: string, limit = 0): Plan => {
  const queue = buildQueue(cards, useRevisionStore.getState().cards, today);
  const order = [...queue.due, ...queue.fresh];
  return { today, hasCourse, totalCards: cards.length, queue, order: limit > 0 ? order.slice(0, limit) : order, isNew: new Set(queue.fresh.map((c) => c.id)) };
};

/** Gets today's deck ready (writing questions for finished lessons that have none yet) and then hands it to the session. */
/** The picture for each kind of card (a definition, a formula, a key idea, a worked example, a question). */
const KIND_ART: Record<Card['kind'], ArtName> = { definition: 'explore-dictionary', formula: 'formulas', idea: 'ui-hint', example: 'icon-explain', question: 'explore-quiz' };

/** A card whose next review is this many days away or more counts as mastered. */
const MASTERED_DAYS = 60;

export default function ReviseScreen() {
  // Time spent here counts towards the student's study time.
  useStudyTimer();
  const profile = useAcademicProfile();
  const [plan, setPlan] = useState<Plan | null>(null);
  const { limit: limitParam } = useLocalSearchParams<{ limit?: string }>();
  const limit = Math.max(0, Math.min(50, Number(limitParam) || 0));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const today = dayKey();
      const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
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
      if (!cancelled) setPlan(planFor(cards, true, today, limit));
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
  // The grade just tapped swells and the others fade, then the card flies off its own way before the next one deals in.
  const [chosen, setChosen] = useState<Grade | null>(null);
  const [leaving, setLeaving] = useState<Grade | null>(null);
  /** The card shows its back: at once for a flashcard, a moment after the pick for a question (after a shake if wrong). */
  const [flipped, setFlipped] = useState(false);
  /** The last card is done: the "Deck cleared" moment shows before the session summary. */
  const [cleared, setCleared] = useState<{ remembered: string[]; answered: number } | null>(null);
  const calm = useReducedMotion();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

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
    const before = useRevisionStore.getState().cards[card.id]?.interval ?? 0;
    const after = useRevisionStore.getState().grade(card.id, grade, today);
    // Its next review is now two months or more away: mastered (canvas "BoshPlus more app moments", board 11).
    if (!calm && before < MASTERED_DAYS && after.interval >= MASTERED_DAYS) {
      const mastered = Object.values(useRevisionStore.getState().cards).filter((c) => c.interval >= MASTERED_DAYS).length;
      showMoment({ kind: 'card', props: { tag: `${KIND_LABEL[card.kind]} · ${card.lessonTitle}`, front: card.front.replace(/\*\*/g, ''), back: card.back.replace(/\*\*/g, '').split('\n')[0] ?? '', grade: t(GRADE_LOOK[grade].label), before: mastered - 1, after: mastered } });
    }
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
    if (pos + 1 >= nextOrder.length) {
      listen.stop();
      haptic.success();
      playEvent('xp.reward');
      return setCleared({ remembered: nextRemembered, answered: nextResults.length });
    }
    setOrder(nextOrder);
    setPos(pos + 1);
    setRevealed(false);
    setFlipped(false);
    setPicked(null);
    listen.stop();
  };

  const choose = (grade: Grade) => {
    if (chosen) return;
    haptic.select();
    setChosen(grade);
    later(calm ? 0 : 160, () => setLeaving(grade));
    later(calm ? 150 : 160 + LEAVE_MS, () => {
      setChosen(null);
      setLeaving(null);
      onGrade(grade);
    });
  };

  /** Turns a flashcard over (Show answer, or a tap on the card). */
  const reveal = () => {
    if (revealed) return;
    haptic.tap();
    playSound('select');
    setRevealed(true);
    setFlipped(true);
  };

  /** Picks an option on an AI-written question: the answer shows at once, and a wrong one goes to My Mistakes as in a quiz. */
  const onPick = (i: number) => {
    if (!card?.ai || !quiz || picked !== null) return;
    setPicked(i);
    useQuestionBank.getState().asked(card.ai.bankKey, [card.ai.question.id]);
    const right = i === quiz.correct;
    if (right) {
      haptic.success();
      playSound('correct');
    } else {
      haptic.error();
      playSound('wrong');
      useMistakesStore.getState().record(card.ai.bankKey, quiz.id, i, snapshotOf(quiz, { label: card.lessonTitle }));
    }
    // The picked tile shows its colour for a beat (a wrong pick shakes the card), then the card turns over.
    later(calm ? 0 : right ? 300 : 300 + 440, () => setFlipped(true));
  };

  /* ------------------------------------------------------------------ the deck is done */
  if (cleared) {
    const cards = new Set(order.map((c) => c.id)).size;
    return (
      <Screen tabBar={false}>
        <Hdr inset={false} title={t('practice.reviewTitle')} onBack={() => finish(cleared.remembered, cleared.answered)} backIcon="close" backLabel={t('rv.finish')} />
        <DeckCleared
          calm={calm}
          title={t('rv.deckCleared')}
          line={t('rv.deckLine', { n: cleared.remembered.length, total: cards })}
          xp={sessionXp(cleared.remembered.length)}
          continueLabel={t('rv.continue')}
          onContinue={() => finish(cleared.remembered, cleared.answered)}
        />
      </Screen>
    );
  }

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
  const answered = isAi ? picked !== null && flipped : revealed;
  const right = isAi && picked !== null && picked === quiz.correct;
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
  let run = 0;
  for (let i = results.length - 1; i >= 0 && results[i]; i--) run++;
  // The XP a remembered card adds, while the session is still under its XP limit.
  const cardXp = (remembered.length + 1) * XP_PER_CARD <= MAX_SESSION_XP ? XP_PER_CARD : 0;
  const header = (
    <Row gap={8}>
      <ArtIcon name={KIND_ART[card.kind]} size={36} />
      <T k="tag" color={p.sub} numberOfLines={1} style={{ flex: 1 }}>
        {KIND_LABEL[card.kind]} · {card.lessonTitle}
      </T>
      {isNew ? <KPill fill="gold" label={t('rv.new')} /> : null}
    </Row>
  );
  const stamps: Partial<Record<Grade, SwipeStamp>> = {};
  for (const g of gradeChoices) stamps[g] = { label: gradeChoices.length === 1 ? t('rv.continue') : t(GRADE_LOOK[g].label), art: GRADE_LOOK[g].art, color: STAMP_INK[g] };
  const listenBtn = <LinkBtn center icon={listen.state !== 'idle' ? 'stop' : 'volume_up'} label={listen.state !== 'idle' ? t('tutor.stopListening') : t('tutor.listen')} onPress={() => listen.toggle(spoken)} />;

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
              <Btn label={t('rv.show')} onPress={reveal} />
            )
          ) : (
            <Col gap={10}>
              <T k="lbl" center color={p.sub}>
                {wrong ? t('rv.soon') : t('rv.swipeHint')}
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
                      art={look.art}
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
        right={
          <Row gap={6} style={{ marginRight: 10 }}>
            {run >= 2 ? (
              <Animated.View key={run} entering={calm ? undefined : ZoomIn.springify().damping(12)}>
                <KPill lg tone="orange" icon="local_fire_department" label={t('rv.inARow', { n: run })} />
              </Animated.View>
            ) : null}
            <KPill lg tone="violet" icon="style" label={t('rv.left', { n: left })} />
          </Row>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 16, paddingBottom: 24 }}>
        {total <= MAX_SEGMENTS ? <ShimmerSegs calm={calm} items={segMap} accessibilityLabel={t('rv.cardOf', { n: Math.min(pos + 1, total), total })} /> : <Bar thick value={Math.round((results.length / total) * 100)} />}

        {/* The deck: the card on top turns over in 3D and flies off when graded; the ones underneath slide forward. */}
        <FlipCard
          key={`${pos}-${card.id}`}
          accessibilityLabel={t('rv.flashcard')}
          flipped={flipped}
          calm={calm}
          shake={isAi && picked !== null && !right}
          glow={right && flipped}
          leaving={leaving}
          behind={Math.min(2, total - pos - 1)}
          swipe={{ stamps, onSwipe: choose }}
          front={
            isAi ? (
              <>
                {header}
                <T k="h2" center>
                  {card.front.replace(/\*\*/g, '')}
                </T>
                <Col gap={10}>
                  {quiz.options.map((text, i) => (
                    <Reveal key={`${card.id}-${i}`} index={i + 2} step={60}>
                      <AnswerTile letter={['A', 'B', 'C', 'D'][i]} text={text} state={tileState(i)} disabled={picked !== null} onPress={() => onPick(i)} />
                    </Reveal>
                  ))}
                </Col>
                {listenBtn}
              </>
            ) : (
              <>
                {header}
                <Pressable accessibilityRole="button" accessibilityLabel={`${card.front.replace(/\*\*/g, '')}. ${t('rv.tapFlip')}`} onPress={reveal} style={{ flex: 1, minHeight: 220, justifyContent: 'center', alignItems: 'center', gap: 14 }}>
                  <T k="h1" center>
                    {card.front.replace(/\*\*/g, '')}
                  </T>
                  <T k="sm" center color={p.sub}>
                    {t('rv.sayIt')}
                  </T>
                  <KPill lg tone="blue" icon="sync" label={t('rv.tapFlip')} />
                </Pressable>
                {listenBtn}
              </>
            )
          }
          back={
            isAi ? (
              <>
                {header}
                <Verdict right={right} title={right ? t('rv.correct') : t('rv.notQuite')} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: p.mintBg }}>
                  <T k="tag" color={p.mintInk}>
                    {t('rv.answerTag')}
                  </T>
                  <T k="b" w="900" color={p.mintInk} style={{ flex: 1 }}>
                    {quiz.options[quiz.correct]}
                  </T>
                </View>
                <View style={{ padding: 12, borderRadius: 16, backgroundColor: p.tint }}>
                  <RichText text={card.ai!.question.explanation} />
                </View>
                {listenBtn}
              </>
            ) : (
              <>
                {header}
                <View style={{ flex: 1, justifyContent: 'center', gap: 10, minHeight: 220 }}>
                  <T k="b" w="900" center color={p.violetInk}>
                    {card.front.replace(/\*\*/g, '')}
                  </T>
                  <View style={{ alignSelf: 'stretch', height: 1.5, backgroundColor: p.line }} />
                  {backLines.map((line, i) => (
                    <T key={i} k="h3" center color={p.primary}>
                      {line.replace(/\*\*/g, '')}
                    </T>
                  ))}
                </View>
                {listenBtn}
              </>
            )
          }
          overlay={
            isAi && flipped && !leaving ? (
              <>
                {right && !calm ? <Confetti /> : null}
                {right && cardXp > 0 ? <XpFloat xp={cardXp} calm={calm} /> : null}
                <OlliePop right={right} calm={calm} />
              </>
            ) : null
          }
        />
      </View>
    </Screen>
  );
}
