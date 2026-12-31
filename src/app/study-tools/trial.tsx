import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Btn, Col, Ms, Pop, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { useStreak } from '@/components/studytools/lab';
import { QuestChest } from '@/components/tools/Chest';
import { MathInk } from '@/components/tools/MathInk';
import { TestTubes } from '@/components/tools/TestTubes';
import { Head, OllieSays, Quiet, SlideIn, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { SheetIn, SwapIn, usePop, useShake } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playEvent, playSound } from '@/lib/sounds';
import { useAcademicProfile } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { getElement } from '@/studytools/chemistry/elements';
import { dayFor, trialXp, TRIAL_LENGTH } from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { buildElementQuiz, buildTrial, buildUnitQuiz, dailySeed } from '@/studytools/game/trial';
import { elementName } from '@/studytools/words';

const practiceSeed = () => `practice:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`;

type OptionState = 'idle' | 'right' | 'wrong' | 'reveal' | 'faded';

/** One answer: it shakes if it was the wrong pick, and the right one lights up green either way. */
function Option({ letter, text, state, onPress }: { letter: string; text: string; state: OptionState; onPress: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const shake = useShake(state === 'wrong');
  const pop = usePop(state === 'right', 1.04);
  const ok = state === 'right' || state === 'reveal';
  const no = state === 'wrong';
  const color = ok ? c.ok : no ? c.no : p.text;
  return (
    <Animated.View style={[shake, pop, { opacity: state === 'faded' ? 0.55 : 1 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('tl.tr.answer', { letter, text })} accessibilityState={{ disabled: state !== 'idle', selected: state === 'right' || no }} disabled={state !== 'idle'} onPress={onPress} style={{ paddingBottom: 4 }}>
        {({ pressed }) => (
          <View style={{ minHeight: 58, borderRadius: 19, paddingVertical: 10, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ok ? c.okBg : no ? c.noBg : p.card, top: pressed ? 4 : 0, boxShadow: pressed ? undefined : `0 4px 0 0 ${ok ? c.okLip : no ? c.noLip : s.lip}` }}>
            <T size={text.length > 26 ? 17 : 20} lh={text.length > 26 ? 23 : 26} w="900" color={color} style={{ flex: 1 }}>
              {text}
            </T>
            {ok || no ? <Ms name={ok ? 'check_circle' : 'cancel'} fill size={28} color={color} /> : null}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

interface Outcome {
  score: number;
  /** XP this run paid out (0 for a practice round). */
  xp: number;
  paid: boolean;
  personalBest: boolean;
}

/** The chest shakes, opens, and the XP jumps out. */
function Prize({ xp }: { xp: number }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => {
      setOpen(true);
      playEvent('chest.open');
    }, 1100);
    return () => clearTimeout(id);
  }, []);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('tl.tr.chest', { xp })} style={{ height: 282, alignItems: 'center' }}>
      <View style={{ position: 'absolute', top: 20, width: 258, height: 258, borderRadius: 129, backgroundColor: toolInk().stage }} />
      <View style={{ position: 'absolute', top: 66 }}>
        <QuestChest state={open ? 'open' : 'ready'} size={226} />
      </View>
      {open ? (
        <Pop>
          <Row gap={8} style={{ height: 62, paddingLeft: 16, paddingRight: 24, borderRadius: 31, backgroundColor: '#7c4dff', boxShadow: '0 5px 0 0 #5a2fd6' }}>
            <ArtIcon name="ui-xp" size={40} />
            <T size={33} lh={42} w="900" color="#ffffff" maxFontSizeMultiplier={1.1}>
              +{xp} XP
            </T>
          </Row>
        </Pop>
      ) : null}
    </View>
  );
}

/** Five quick questions made from the tools' own data. The first one each day pays XP and keeps the streak going. */
export default function TrialScreen() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const insets = useSafeAreaInsets();
  const lang = useSettingsStore((x) => x.language);
  const profile = useAcademicProfile();
  const streak = useStreak();
  const completeSession = useUserStore((x) => x.completeSession);
  const finishTrial = useLabStore((x) => x.finishTrial);
  // Opened from an element's page: five questions about that element. It is only practice: it never touches the Daily Trial.
  const params = useLocalSearchParams<{ element?: string; units?: string }>();
  const quizElement = getElement(Number.parseInt(params.element ?? '', 10));
  // Or from the unit converter: five conversions. Also practice only.
  const quizUnits = params.units === '1';
  const isQuiz = quizElement !== undefined || quizUnits;

  // Today's trial is the first round. Once it is cleared, every round after it (and any visit later in the day) is practice.
  // This is decided once, on arrival: clearing the trial must not turn it into "practice" under the student's eyes. The seed is
  // fixed with it, so a round never reshuffles mid-game.
  const [round, setRound] = useState(() => {
    const cleared = dayFor(labStateOf(useLabStore.getState()), dayKey()).trialDone;
    return { practice: cleared, seed: cleared ? practiceSeed() : dailySeed(dayKey()) };
  });
  const { seed } = round;
  const practice = round.practice || isQuiz;
  const questions = useMemo(() => (quizElement ? buildElementQuiz(quizElement.number, seed, lang) : quizUnits ? buildUnitQuiz(seed, TRIAL_LENGTH, lang) : buildTrial(seed, TRIAL_LENGTH, lang)), [seed, quizElement, quizUnits, lang]);

  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [picks, setPicks] = useState<number[]>([]);
  const [results, setResults] = useState<boolean[]>([]);
  const [combo, setCombo] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [phase, setPhase] = useState<'play' | 'result'>('play');
  const [showAnswers, setShowAnswers] = useState(false);
  const [sheet, setSheet] = useState(170);
  const finished = useRef(false);
  const comboPop = usePop(combo, 1.35);

  const q = questions[pos];
  const answered = picked !== null;
  const correct = answered && picked === q.answer;

  const choose = (index: number) => {
    if (answered || finished.current) return;
    const ok = index === q.answer;
    setPicked(index);
    const nextResults = [...results, ok];
    setResults(nextResults);
    setPicks([...picks, index]);
    setCombo(ok ? combo + 1 : 0);
    if (ok) {
      haptic.success();
      playSound('correct');
    } else {
      haptic.error();
      playSound('wrong');
    }

    if (nextResults.length === questions.length) {
      // Recorded the moment the last answer is in, so closing the app on the result screen loses nothing.
      finished.current = true;
      const score = nextResults.filter(Boolean).length;
      if (isQuiz) {
        setOutcome({ score, xp: 0, paid: false, personalBest: false });
        return;
      }
      const bestBefore = useLabStore.getState().bestTrial;
      const { firstToday } = finishTrial(score);
      // Only today's own trial pays, and only the first time it is finished.
      const paid = firstToday && !practice;
      if (paid) completeSession({ academicPath: profile.path, xp: trialXp(score), answered: 0, correct: 0, source: 'trial' });
      setOutcome({ score, xp: paid ? trialXp(score) : 0, paid, personalBest: score > bestBefore && score > 0 });
    }
  };

  const next = () => {
    if (!answered) return;
    if (pos + 1 >= questions.length) {
      setPhase('result');
      return;
    }
    setPos(pos + 1);
    setPicked(null);
  };

  const again = () => {
    finished.current = false;
    setRound({ practice: true, seed: practiceSeed() });
    setPos(0);
    setPicked(null);
    setPicks([]);
    setResults([]);
    setCombo(0);
    setOutcome(null);
    setShowAnswers(false);
    setPhase('play');
  };

  const collect = () => {
    if (outcome?.paid) router.replace({ pathname: '/feedback', params: { to: '/study-tools' } });
    else if (isQuiz && router.canGoBack()) router.back();
    else router.replace(fallback as never);
  };

  const fallback = quizElement ? `/study-tools/element?number=${quizElement.number}` : quizUnits ? '/study-tools/unit-converter' : '/study-tools';
  const about = quizElement ? elementName(quizElement, lang) : '';
  const title = quizElement ? t('tl.tr.element', { name: about }) : quizUnits ? t('tl.tr.units') : practice ? t('tl.tr.practice') : t('tl.wall.trial');
  const right = results.filter(Boolean).length;
  const tubes = <TestTubes results={results} total={TRIAL_LENGTH} label={t('tl.tr.tubes', { n: right, total: TRIAL_LENGTH })} fresh={phase === 'play' && answered} />;

  if (phase === 'result' && outcome) {
    const perfect = outcome.score === TRIAL_LENGTH;
    const bonus = perfect ? trialXp(TRIAL_LENGTH) - trialXp(TRIAL_LENGTH - 1) - (trialXp(TRIAL_LENGTH - 1) - trialXp(TRIAL_LENGTH - 2)) : 0;
    const lines: [string, string][] = outcome.paid
      ? [
          [outcome.score === 0 ? t('tl.tr.right0') : outcome.score === 1 ? t('tl.tr.right1') : t('tl.tr.right', { n: outcome.score }), `${outcome.xp - bonus} XP`],
          ...(bonus > 0 ? [[t('tl.tr.clean'), `${bonus} XP`] as [string, string]] : []),
          ...(streak > 0 ? [[t('tl.tr.streak'), streak === 1 ? t('tl.tr.day1') : t('tl.tr.days', { n: streak })] as [string, string]] : []),
        ]
      : [];
    return (
      <View style={{ flex: 1 }}>
        <ToolPage
          title={title}
          fallback={fallback}
          footer={
            <>
              <Btn tone="gold" label={outcome.paid ? t('tl.tr.collect', { xp: outcome.xp }) : quizUnits ? t('tl.tr.toConverter') : quizElement ? t('tl.tr.toElement', { name: about }) : t('tl.tr.toTools')} onPress={collect} />
              <Quiet label={t('tl.tr.again')} onPress={again} />
            </>
          }
        >
          <Col gap={14}>
            <T size={32} lh={40} w="900" center accessibilityRole="header">
              {t('tl.tr.score', { n: outcome.score, total: TRIAL_LENGTH })}
            </T>
            {outcome.personalBest ? (
              <View style={{ alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, backgroundColor: c.goldBg }}>
                <T size={15} lh={20} w="900" color={c.goldInk}>
                  {t('tl.tr.best')}
                </T>
              </View>
            ) : null}
            {tubes}
            {outcome.paid ? (
              <Prize xp={outcome.xp} />
            ) : (
              <>
                <Image source={outcome.score >= 4 ? images.celebrate : images.mascot} contentFit="contain" style={{ alignSelf: 'center', width: 170, height: 190 }} accessible={false} accessibilityIgnoresInvertColors />
                <T size={16} lh={23} w="700" center color={p.sub}>
                  {t('tl.tr.onlyPractice')}
                </T>
              </>
            )}
            {lines.length > 0 ? (
              <SoftCard style={{ paddingVertical: 2, gap: 0 }}>
                {lines.map(([a, b], i) => (
                  <SlideIn key={a} index={i}>
                    <Row between gap={10} style={{ minHeight: 48, borderBottomWidth: i === lines.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                      <T size={17} lh={23} w="800" style={{ flex: 1 }}>
                        {a}
                      </T>
                      <T size={17} lh={23} w="900">
                        {b}
                      </T>
                    </Row>
                  </SlideIn>
                ))}
              </SoftCard>
            ) : null}
            <Quiet label={t('tl.tr.answers')} icon={showAnswers ? 'expand_less' : 'expand_more'} onPress={() => setShowAnswers((v) => !v)} />
            {showAnswers ? (
              <Col gap={10}>
                <Head title={t('tl.tr.answers')} />
                <SoftCard style={{ paddingVertical: 4, gap: 0 }}>
                  {questions.map((x, i) => {
                    const ok = picks[i] === x.answer;
                    return (
                      <Row key={x.id} gap={12} style={{ alignItems: 'flex-start', paddingVertical: 11, borderBottomWidth: i === questions.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                        <Ms name={ok ? 'check_circle' : 'cancel'} fill size={24} color={ok ? c.ok : c.no} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <T size={16} lh={22} w="900">
                            {x.prompt}
                          </T>
                          {x.equation ? <MathInk markup={x.equation} size={17} color={p.text} /> : null}
                          <T size={15} lh={21} w="700" color={p.sub}>
                            {ok ? t('tl.tr.youSaid', { x: x.options[x.answer] }) : t('tl.tr.theAnswer', { x: x.options[x.answer], y: x.options[picks[i]] ?? '' })}
                          </T>
                        </View>
                      </Row>
                    );
                  })}
                </SoftCard>
              </Col>
            ) : null}
          </Col>
        </ToolPage>
        {outcome.score >= 4 ? <ConfettiRain /> : null}
      </View>
    );
  }

  const stateOf = (i: number): OptionState => {
    if (!answered) return 'idle';
    if (i === picked) return correct ? 'right' : 'wrong';
    return i === q.answer ? 'reveal' : 'faded';
  };
  return (
    <View style={{ flex: 1, backgroundColor: s.page }}>
      <ToolPage
        title={title}
        fallback={fallback}
        backLabel={t('tl.tr.leave')}
        right={
          combo >= 2 ? (
            <Animated.View accessible accessibilityLabel={t('tl.tr.combo', { n: combo })} style={[{ minWidth: 44, height: 44, paddingHorizontal: 11, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC93C' }, comboPop]}>
              <T size={17} lh={23} w="900" color="#3f2f00" maxFontSizeMultiplier={1.1}>
                ×{combo}
              </T>
            </Animated.View>
          ) : undefined
        }
      >
        <Col gap={18}>
          {tubes}
          <SwapIn key={q.id}>
            <Col gap={16}>
              <Col gap={4}>
                <T size={16} lh={21} w="800" color={p.sub}>
                  {t(practice ? 'tl.tr.atPractice' : 'tl.tr.at', { n: pos + 1, total: questions.length })}
                </T>
                <T size={q.prompt.length > 34 ? 23 : 27} lh={q.prompt.length > 34 ? 30 : 34} w="900" accessibilityRole="header">
                  {q.prompt}
                </T>
              </Col>
              {q.equation ? (
                <SoftCard style={{ alignItems: 'center', paddingVertical: 14 }}>
                  <MathInk markup={q.equation} size={22} color={p.text} center />
                </SoftCard>
              ) : null}
              <Col gap={9}>
                {q.options.map((text, i) => (
                  <Option key={`${q.id}:${i}`} letter={String.fromCharCode(65 + i)} text={text} state={stateOf(i)} onPress={() => choose(i)} />
                ))}
              </Col>
            </Col>
          </SwapIn>
          {/* Room to scroll the last answers out from under the sheet. */}
          {answered ? <View style={{ height: sheet }} /> : null}
        </Col>
      </ToolPage>
      {answered ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <SheetIn>
            <View onLayout={(e) => setSheet(e.nativeEvent.layout.height)} accessibilityViewIsModal style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 14) + 4, gap: 12, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: p.card, boxShadow: `0 -4px 0 0 ${correct ? c.okLip : s.lip}` }}>
              <OllieSays picture={correct ? images.celebrate : images.tutorAvatar} size={58} tone={correct ? 'ok' : 'plain'}>
                <T size={17} lh={23} w="900" color={correct ? c.ok : undefined}>
                  {correct ? (combo >= 2 ? t('tl.tr.yesCombo', { n: combo }) : t('tl.tr.yes')) : t('tl.tr.itIs', { x: q.options[q.answer] })}
                </T>
                <T size={15} lh={21} w="700" color={correct ? c.ok : undefined}>
                  {q.explain}
                </T>
              </OllieSays>
              <Btn tone="gold" label={t(pos + 1 >= questions.length ? 'tl.tr.results' : 'tl.tr.next')} onPress={next} />
            </View>
          </SheetIn>
        </View>
      ) : null}
    </View>
  );
}
