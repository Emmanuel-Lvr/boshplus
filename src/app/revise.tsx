import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { showMoment } from '@/components/moments/host';
import { AnswerTile, type AnswerState } from '@/components/game/AnswerTile';
import { GradeButton } from '@/components/game/GradeButton';
import { QuizPreparing } from '@/components/game/QuizPreparing';
import { answerInk } from '@/components/game/AnswerSheet';
import { Bar, Btn, Col, Foot, KPill, Ms, Row, T, kp, type SegState } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { Rich, RoundBtn, TopRow } from '@/components/kit/SoftParts';
import { CalmScreen } from '@/components/layout/CalmScreen';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon, type ArtName } from '@/components/ui/ArtIcon';
import { CardBand, DeckCleared, ShimmerSegs } from '@/components/revise/DeckParts';
import { Confetti, FlipCard, LEAVE_MS, Verdict, type SwipeStamp } from '@/components/revise/FlipCard';
import { Reveal } from '@/components/ui/motion';
import { getActiveCourse, lessonIdsForPath } from '@/content';
import { snapshotOf } from '@/data/mistakes';
import { comboTitle, MAX_SEGMENTS } from '@/data/quiz-progress';
import { useListen } from '@/hooks/use-listen';
import { useT, type StringKey, type Translate } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playEvent, playSound } from '@/lib/sounds';
import { explanationForSpeech, plainForSpeech, questionForSpeech } from '@/lib/speech-text';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { toQuiz } from '@/questions/bank';
import type { Card } from '@/srs/cards';
import { revisionDeck } from '@/srs/deck';
import { prepareRevision } from '@/srs/prepare';
import { buildQueue, comingBack, GRADES, intervalLabel, MAX_SESSION_XP, previewIntervals, sessionXp, XP_PER_CARD, type Grade, type Queue } from '@/srs/schedule';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { savedRevisionCards, useSavedCards } from '@/store/savedCards';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { isDark } from '@/theme';

/** How often a forgotten card is asked again in the same session before it is left for tomorrow. */
const MAX_REASKS = 2;

/** How long a student waits for new questions to be written before revision starts with what is already saved. */
const WAIT_MS = 30_000;

/** Asked once per app run: a student who said no to AI is not asked again at every session. */
let declined = false;

const GRADE_LOOK: Record<Grade, { label: 'rv.again' | 'rv.hard' | 'rv.good' | 'rv.easy'; hint: 'rv.hintAgain' | 'rv.hintHard' | 'rv.hintGood' | 'rv.hintEasy'; icon: string; art: number; color: string }> = {
  again: { label: 'rv.again', hint: 'rv.hintAgain', icon: 'replay', art: require('../../assets/images/ui/rv-again.webp'), color: '#e11d48' },
  hard: { label: 'rv.hard', hint: 'rv.hintHard', icon: 'sentiment_neutral', art: require('../../assets/images/ui/rv-hard.webp'), color: '#d9a313' },
  good: { label: 'rv.good', hint: 'rv.hintGood', icon: 'sentiment_satisfied', art: require('../../assets/images/ui/rv-good.webp'), color: '#3d5afe' },
  easy: { label: 'rv.easy', hint: 'rv.hintEasy', icon: 'sentiment_very_satisfied', art: require('../../assets/images/ui/rv-easy.webp'), color: '#16a34a' },
};

/** The pale background of each grade's button. */
const gradeBg = (g: Grade) => {
  const p = kp();
  return isDark() ? { again: p.roseBg, hard: p.goldBg, good: p.tint, easy: p.mintBg }[g] : { again: '#ffe4e9', hard: '#fff1c9', good: '#e8ecff', easy: '#dcf7e6' }[g];
};

/** The colour of each grade's swipe stamp: a dark shade of its colour, readable on white. */
const STAMP_INK: Record<Grade, string> = { again: '#B3123A', hard: '#6F5400', good: '#2741D9', easy: '#04694B' };

/** "tomorrow", "in 3 days", for the day a card is next due. */
function whenText(day: string, today: string, t: Translate): string {
  const days = Math.round((new Date(`${day}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000);
  return days <= 1 ? t('rv.tomorrow') : t('rv.inDays', { n: days });
}

const cardCount = (n: number, t: Translate) => (n === 1 ? t('rv.oneCard') : t('rv.nCards', { n }));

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

/** The picture for each kind of card (a definition, a formula, a key idea, a worked example, a question). */
const KIND_ART: Record<Card['kind'], ArtName> = { definition: 'explore-dictionary', formula: 'formulas', idea: 'ui-hint', example: 'icon-explain', question: 'explore-quiz' };

const KIND_NAME: Record<Card['kind'], StringKey> = { definition: 'rv.kindDefinition', formula: 'rv.kindFormula', idea: 'rv.kindIdea', example: 'rv.kindExample', question: 'rv.kindQuestion' };

/** A card whose next review is this many days away or more counts as mastered. */
const MASTERED_DAYS = 60;

/** Gets today's deck ready (writing questions for finished lessons that have none yet) and then hands it to the session. */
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

/** The back of a flashcard: the question again, small, then the answer as its kind of card needs it. */
function CardAnswer({ card }: { card: Card }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const lines = card.back.split('\n').filter((l) => l.trim());
  const longest = Math.max(...lines.map((l) => l.length));
  const last = lines[lines.length - 1] ?? '';
  const solved = card.kind === 'example' && last.startsWith('Answer: ') ? last.slice('Answer: '.length) : null;
  const good = answerInk(true);
  return (
    <View style={{ flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 }}>
      <Rich text={card.front.replace(/\*\*/g, '')} center size={16} lh={23} w="700" color={p.sub} />
      {card.kind === 'formula' ? (
        <View style={{ paddingVertical: 22, paddingHorizontal: 12, borderRadius: 20, gap: 8, backgroundColor: s.wash }}>
          {lines.map((line, i) => (
            <Rich key={i} text={line} center w="800" size={longest <= 18 ? 28 : longest <= 32 ? 21 : 17} lh={longest <= 18 ? 38 : longest <= 32 ? 30 : 25} color={s.ink} />
          ))}
        </View>
      ) : card.kind === 'example' ? (
        <Col gap={8}>
          {(solved === null ? lines : lines.slice(0, -1)).map((line, i) => (
            <Rich key={i} text={line} size={16} lh={24} w="600" />
          ))}
          {solved === null ? null : (
            <Row gap={8} style={{ marginTop: 4, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: good.bg }}>
              <ArtIcon name="ui-done" size={24} />
              <Rich text={`${t('rv.answerTag')} ${solved}`} w="900" size={17} lh={24} color={good.ink} style={{ flex: 1 }} />
            </Row>
          )}
        </Col>
      ) : (
        lines.map((line, i) => <Rich key={i} text={line} center w="800" size={longest > 160 ? 17 : 20} lh={longest > 160 ? 25 : 29} />)
      )}
    </View>
  );
}

function ReviseSession({ plan }: { plan: Plan }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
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
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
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
      showMoment({ kind: 'card', props: { tag: `${t(KIND_NAME[card.kind])} · ${card.lessonTitle}`, front: card.front.replace(/\*\*/g, ''), back: card.back.replace(/\*\*/g, '').split('\n')[0] ?? '', grade: t(GRADE_LOOK[grade].label), before: mastered - 1, after: mastered } });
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

  /** Picks an option on an AI-written question: the answer shows at once, and a wrong one goes to Fix my mistakes as in a quiz. */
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
    const ids = new Set(order.map((c) => c.id));
    const leave = () => finish(cleared.remembered, cleared.answered);
    const day = (days: number, later: boolean) => (later ? t('rv.dayLater') : days === 0 ? t('rv.dayToday') : days === 1 ? t('rv.dayTomorrow') : t('rv.dayIn', { n: days }));
    return (
      <Screen
        tabBar={false}
        background={s.page}
        bottomPad={16}
        footerBackground={s.page}
        footerShadow="none"
        footer={
          <Foot style={{ backgroundColor: s.page, borderTopColor: s.lip }}>
            <Btn tone="violet" label={t('rv.continue')} trailingIcon="arrow_forward" onPress={leave} />
          </Foot>
        }
      >
        <TopRow>
          <RoundBtn icon="close" label={t('rv.finish')} onPress={leave} />
        </TopRow>
        <DeckCleared
          calm={calm}
          title={t('rv.deckCleared')}
          line={t('rv.deckLine', { n: cleared.remembered.length, total: ids.size })}
          xp={sessionXp(cleared.remembered.length)}
          forecastTitle={t('rv.whenBack')}
          forecastNote={t('rv.whyBack')}
          forecast={comingBack(ids, useRevisionStore.getState().cards, today).map((r) => ({ day: day(r.days, r.later), cards: cardCount(r.n, t), n: r.n }))}
        />
      </Screen>
    );
  }

  /* ------------------------------------------------------------------ nothing to revise */
  if (!card) {
    const noLessons = plan.totalCards === 0;
    const { nextDue, nextCount } = plan.queue;
    const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/practice'));
    return (
      <CalmScreen
        title={t('practice.reviewTitle')}
        onBack={back}
        backIcon="close"
        backLabel={t('rv.close')}
        image={noLessons ? images.reading : images.celebrate}
        heading={noLessons ? t('rv.lessTitle') : t('rv.caught')}
        body={noLessons ? t('rv.lessBody') : nextDue ? t('rv.nextDue', { when: whenText(nextDue, today, t) }) : t('rv.noNew')}
        extra={
          !noLessons && nextDue ? (
            <Row gap={9} style={{ minHeight: 52, paddingLeft: 12, paddingRight: 20, borderRadius: 16, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${s.lip}` }}>
              <ArtIcon name="review-cards" size={36} />
              <T size={16} lh={21} w="900">
                {`${cardCount(nextCount, t)} ${whenText(nextDue, today, t)}`}
              </T>
            </Row>
          ) : undefined
        }
        primary={{ label: noLessons || !plan.hasCourse ? t('rv.goLearn') : t('rv.practiceQ'), onPress: () => router.replace(noLessons ? '/(tabs)/learn' : '/quiz') }}
        secondary={{ label: t('rv.backPractice'), onPress: back }}
      />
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
  // The run the answer just given makes: a right pick counts before the card is graded.
  const runNow = right ? run + 1 : run;
  const listening = listen.state !== 'idle';
  const band = (colour: string, label: string) => (
    <CardBand
      colour={colour}
      art={KIND_ART[card.kind]}
      label={label}
      topic={card.lessonTitle}
      tag={isNew && !answered ? t('rv.new') : undefined}
      listening={listening}
      listenLabel={listening ? t('tutor.stopListening') : t('tutor.listen')}
      onListen={() => listen.toggle(spoken)}
    />
  );
  const stamps: Partial<Record<Grade, SwipeStamp>> = {};
  for (const g of gradeChoices) stamps[g] = { label: gradeChoices.length === 1 ? t('rv.continue') : t(GRADE_LOOK[g].label), art: GRADE_LOOK[g].art, color: STAMP_INK[g] };
  const cardOf = t('rv.cardOf', { n: Math.min(pos + 1, total), total });
  // What is left between the top row and the grade buttons, so a short card still fills the page.
  const room = Math.max(340, Math.min(560, window.height - insets.top - insets.bottom - 66 - 240));
  const front = card.front.replace(/\*\*/g, '');
  const said = picked !== null && quiz ? quiz.options[picked] : '';
  const good = answerInk(true);
  const bad = answerInk(false);

  return (
    <Screen
      tabBar={false}
      background={s.page}
      footerBackground={s.page}
      footerShadow="none"
      footer={
        <Foot style={{ backgroundColor: s.page, borderTopColor: s.page }}>
          {!answered ? (
            isAi ? (
              <T w="700" lh={21} center color={p.sub} style={{ paddingVertical: 14 }}>
                {t('rv.pick')}
              </T>
            ) : (
              <Col gap={12}>
                {run >= 2 ? (
                  <Animated.View key={run} entering={calm ? undefined : ZoomIn.springify().damping(12)} style={{ alignSelf: 'center' }}>
                    <KPill lg tone="orange" icon="local_fire_department" label={t('rv.inARow', { n: run })} />
                  </Animated.View>
                ) : null}
                <Btn tone="violet" label={t('rv.show')} onPress={reveal} />
              </Col>
            )
          ) : wrong ? (
            <Btn tone="violet" label={t('rv.continue')} trailingIcon="arrow_forward" disabled={chosen !== null} onPress={() => choose('again')} />
          ) : (
            <Col gap={10}>
              <Col gap={2}>
                <T size={16} lh={21} w="900" center>
                  {t(isAi ? 'rv.howEasy' : 'rv.howWell')}
                </T>
                <T k="sm" size={14} lh={19} w="600" center color={p.sub}>
                  {t('rv.swipeOr')}
                </T>
              </Col>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {gradeChoices.map((g, i) => {
                  const look = GRADE_LOOK[g];
                  const when = previews ? intervalLabel(previews[g], t) : '';
                  return (
                    <GradeButton
                      key={g}
                      index={i}
                      label={t(look.label)}
                      sub={when}
                      icon={look.icon}
                      art={look.art}
                      color={look.color}
                      bg={gradeBg(g)}
                      mode={chosen === null ? 'idle' : chosen === g ? 'chosen' : 'faded'}
                      accessibilityLabel={`${t(look.label)}: ${t(look.hint)}. ${t('rv.comesBackIn', { when: when.toLowerCase() })}`}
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
      <TopRow>
        <RoundBtn icon="close" label={results.length > 0 ? t('rv.finish') : t('rv.close')} onPress={() => finish(remembered, results.length)} />
        {total <= MAX_SEGMENTS ? <ShimmerSegs calm={calm} items={segMap} accessibilityLabel={cardOf} /> : <Bar tone="violet" value={Math.round((results.length / total) * 100)} accessibilityLabel={cardOf} style={{ flex: 1 }} />}
        <View accessible accessibilityLabel={t('rv.leftA11y', { n: left })} style={{ height: 36, paddingLeft: 6, paddingRight: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${s.lip}` }}>
          <ArtIcon name="review-cards" size={24} />
          <T w="900" lh={20} maxFontSizeMultiplier={1.1}>
            {left}
          </T>
        </View>
      </TopRow>
      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 16 }}>
        {/* The deck: the card on top turns over in 3D and flies off when graded; the ones underneath slide forward. */}
        <FlipCard
          key={`${pos}-${card.id}`}
          accessibilityLabel={t('rv.card')}
          flipped={flipped}
          calm={calm}
          shake={isAi && picked !== null && !right}
          glow={right && flipped}
          leaving={leaving}
          behind={Math.min(2, total - pos - 1)}
          minHeight={room}
          swipe={{ stamps, onSwipe: choose }}
          front={
            <>
              {band('#7c4dff', t(KIND_NAME[card.kind]))}
              {isAi ? (
                <View style={{ flexGrow: 1, padding: 16, gap: 18 }}>
                  <View style={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 6 }}>
                    <Rich text={front} center k="h2" size={front.length > 90 ? 19 : 24} lh={front.length > 90 ? 27 : 32} accessibilityRole="header" />
                  </View>
                  <Col gap={8}>
                    {quiz.options.map((text, i) => (
                      <Reveal key={`${card.id}-${i}`} index={i + 2} step={60}>
                        <AnswerTile letter={['A', 'B', 'C', 'D'][i]} text={text} state={tileState(i)} compact disabled={picked !== null} onPress={() => onPick(i)} />
                      </Reveal>
                    ))}
                  </Col>
                </View>
              ) : (
                <Pressable accessibilityRole="button" accessibilityLabel={`${front}. ${t('rv.tapFlip')}`} onPress={reveal} style={{ flexGrow: 1, padding: 22, gap: 22 }}>
                  <View style={{ flexGrow: 1, justifyContent: 'center' }}>
                    <Rich text={front} center k="h1" size={front.length > 110 ? 20 : front.length > 60 ? 24 : 29} lh={front.length > 110 ? 29 : front.length > 60 ? 33 : 39} />
                  </View>
                  <Row gap={7} center>
                    <Ms name="sync" size={20} color={s.ink} />
                    <T w="800" lh={20} color={s.ink}>
                      {t('rv.turnOver')}
                    </T>
                  </Row>
                </Pressable>
              )}
            </>
          }
          back={
            isAi ? (
              <>
                {band(right ? '#11803c' : '#c2183f', t('rv.answerTag'))}
                <View style={{ flexGrow: 1, justifyContent: 'center', padding: 16, gap: 12 }}>
                  <Verdict right={right} title={right ? (runNow >= 2 ? comboTitle(runNow, t) : t('rv.correct')) : t('rv.notQuite')} sub={right ? t('rv.rememberedIt') : t('rv.backSoon')} xp={right ? cardXp : 0} shown={flipped} calm={calm} />
                  <Rich text={front} w="900" size={front.length > 90 ? 16 : 18} lh={front.length > 90 ? 22 : 25} />
                  {wrong ? (
                    <Row gap={8} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: bad.bg }}>
                      <ArtIcon name="ui-wrong" size={22} />
                      <Rich text={`${t('rv.youSaid')} ${said}`} w="800" lh={21} color={bad.ink} style={{ flex: 1 }} />
                    </Row>
                  ) : null}
                  <Row gap={8} style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: good.bg }}>
                    <ArtIcon name="ui-done" size={24} />
                    <Rich text={`${right ? '' : `${t('rv.answerTag')} `}${quiz.options[quiz.correct]}`} w="800" size={16} lh={22} color={good.ink} style={{ flex: 1 }} />
                  </Row>
                  <Rich text={card.ai!.question.explanation} lh={23} w="600" />
                  {wrong ? (
                    <Row gap={9}>
                      <ArtIcon name="mistakes" size={30} />
                      <T k="sm" size={14} lh={19} w="700" color={p.sub} style={{ flex: 1 }}>
                        {t('rv.savedMs')}
                      </T>
                    </Row>
                  ) : null}
                </View>
              </>
            ) : (
              <>
                {band('#2f3a85', t('rv.answerTag'))}
                <CardAnswer card={card} />
              </>
            )
          }
          overlay={right && flipped && !leaving && !calm ? <Confetti /> : null}
        />
      </View>
    </Screen>
  );
}
