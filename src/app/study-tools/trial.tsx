import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { ConfettiRain } from '@/components/game/ConfettiRain';
import { Ans, Bob, Btn, Col, Foot, K, KCard, KPill, List, Ms, Pop, Row, RowI, Sect, Segs, T, kp, tint, type AnsState, type SegState, type Tone } from '@/components/kit';
import { useLab, useStreak } from '@/components/studytools/lab';
import { MathView, ToolScreen } from '@/components/studytools/parts';
import { SwapIn, useCountUp, usePop, useShake } from '@/components/ui/motion';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { useAcademicProfile } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { dayFor, questsFinished, trialStars, trialXp, TRIAL_LENGTH } from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { getElement } from '@/studytools/chemistry/elements';
import { buildElementQuiz, buildTrial, buildUnitQuiz, dailySeed } from '@/studytools/game/trial';

const practiceSeed = () => `practice:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`;

type OptionState = 'idle' | 'right' | 'wrong' | 'reveal' | 'faded';

const ANS: Record<OptionState, AnsState> = { idle: 'idle', faded: 'idle', right: 'ok', reveal: 'ok', wrong: 'no' };

/** One answer: it shakes if it was the wrong pick, and the right one lights up green either way. */
function Option({ letter, text, state, disabled, onPress }: { letter: string; text: string; state: OptionState; disabled: boolean; onPress: () => void }) {
  const p = kp();
  const shake = useShake(state === 'wrong');
  const pop = usePop(state === 'right', 1.04);
  const mark = state === 'right' || state === 'reveal' ? 'check_circle' : state === 'wrong' ? 'cancel' : null;
  return (
    <Animated.View style={[shake, pop, { opacity: state === 'faded' ? 0.55 : 1 }]}>
      <Ans k={letter} label={text} state={ANS[state]} disabled={disabled} onPress={onPress} accessibilityLabel={`Answer ${letter}: ${text}`} right={mark ? <Ms name={mark} fill color={state === 'wrong' ? p.roseInk : p.mintInk} /> : undefined} />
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

function Result({ outcome, bestCombo, quiz = false }: { outcome: Outcome; bestCombo: number; quiz?: boolean }) {
  const p = kp();
  const { day, quests } = useLab();
  const streak = useStreak();
  const xp = useCountUp(outcome.xp, 900);
  const stars = trialStars(outcome.score);
  const headline = outcome.score === TRIAL_LENGTH ? 'Flawless!' : 'Trial complete!';
  const finished = questsFinished(day, quests);
  return (
    <Col gap={16} style={{ alignItems: 'center', paddingTop: 16 }}>
      {outcome.score >= 4 ? <ConfettiRain /> : null}
      <Bob>
        <Image source={outcome.paid ? images.chest : outcome.score >= 4 ? images.celebrate : images.mascot} contentFit="contain" style={{ width: 160, height: 160 }} accessibilityLabel="Ollie" />
      </Bob>
      {outcome.personalBest ? <KPill lg tone="gold" icon="workspace_premium" label="New best" style={{ alignSelf: 'center' }} /> : null}
      <T k="h1" center accessibilityRole="header">
        {headline}
      </T>
      <View accessible accessibilityLabel={`${stars} stars out of 3`} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {[0, 1, 2].map((i) => (
          <Pop key={i} delay={150 + i * 120}>
            <Ms name="star" fill={i < stars} size={i === 1 ? 48 : 40} color={i < stars ? K.gold : p.track} />
          </Pop>
        ))}
      </View>
      <Row gap={10} style={{ alignSelf: 'stretch' }}>
        <StatTile tone="mint" icon="check_circle" value={`${outcome.score} / ${TRIAL_LENGTH}`} label="Right" />
        <StatTile tone="orange" icon="local_fire_department" value={`×${bestCombo}`} label="Best combo" />
        <StatTile tone="gold" icon="bolt" value={outcome.paid ? `+${xp}` : '0'} label={outcome.paid ? 'XP' : 'XP · practice'} />
      </Row>
      <T k="sm" center color={p.sub}>
        {quiz
          ? 'Practice only: it does not change your Daily Trial or your quests.'
          : outcome.paid
            ? `Your streak is safe for today${streak > 0 ? `: ${streak} ${streak === 1 ? 'day' : 'days'}` : ''}. ${finished} of ${quests.length} quests done.`
            : `${finished} of ${quests.length} quests done today.`}
      </T>
    </Col>
  );
}

function StatTile({ tone, icon, value, label }: { tone: Tone; icon: string; value: string; label: string }) {
  const c = tint(tone);
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: c.bg }}>
      <Ms name={icon} fill color={c.fg} />
      <T k="num" color={c.fg} numberOfLines={1}>
        {value}
      </T>
      <T k="tag" color={c.fg} numberOfLines={1}>
        {label}
      </T>
    </View>
  );
}

/** Five quick questions made from the tools' own data. The first one each day pays XP and keeps the streak going. */
export default function TrialScreen() {
  const router = useRouter();
  const profile = useAcademicProfile();
  const completeSession = useUserStore((s) => s.completeSession);
  const finishTrial = useLabStore((s) => s.finishTrial);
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
  const questions = useMemo(() => (quizElement ? buildElementQuiz(quizElement.number, seed) : quizUnits ? buildUnitQuiz(seed) : buildTrial(seed)), [seed, quizElement, quizUnits]);

  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [picks, setPicks] = useState<number[]>([]);
  const [results, setResults] = useState<boolean[]>([]);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [phase, setPhase] = useState<'play' | 'result'>('play');
  const finished = useRef(false);

  const q = questions[pos];
  const answered = picked !== null;
  const correct = answered && picked === q.answer;

  const choose = (index: number) => {
    if (answered || finished.current) return;
    const ok = index === q.answer;
    setPicked(index);
    const nextResults = [...results, ok];
    const nextPicks = [...picks, index];
    setResults(nextResults);
    setPicks(nextPicks);
    setCombo(ok ? combo + 1 : 0);
    if (ok) setBestCombo(Math.max(bestCombo, combo + 1));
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
    setBestCombo(0);
    setOutcome(null);
    setPhase('play');
  };

  const collect = () => {
    if (outcome?.paid) router.replace({ pathname: '/feedback', params: { to: '/study-tools' } });
    else if (isQuiz) router.back();
    else router.replace('/study-tools');
  };

  const fallback = quizElement ? `/study-tools/element?number=${quizElement.number}` : quizUnits ? '/study-tools/unit-converter' : '/study-tools';
  const title = quizElement ? `${quizElement.name} Quiz` : quizUnits ? 'Unit Conversions' : practice ? 'Practice Round' : 'Daily Trial';

  const p = kp();
  if (phase === 'result' && outcome) {
    return (
      <ToolScreen
        title={title}
        subtitle="Round complete"
        fallback={fallback}
        footer={
          <Foot style={{ gap: 8 }}>
            <Btn tone={outcome.paid ? 'gold' : 'primary'} label={outcome.paid ? `Collect XP (+${outcome.xp} XP)` : isQuiz ? (quizUnits ? 'Back to the converter' : 'Back to the element') : 'Back to the toolbox'} onPress={collect} />
            <Btn tone="ghost" icon="replay" label="Play another round" onPress={again} />
          </Foot>
        }
      >
        <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
          <Result outcome={outcome} bestCombo={bestCombo} quiz={isQuiz} />
          <Col gap={8}>
            <Sect title="Your Answers" />
            <List>
              {questions.map((q2, i) => {
                const right = picks[i] === q2.answer;
                return (
                  <RowI key={q2.id} last={i === questions.length - 1} style={{ alignItems: 'flex-start' }}>
                    <Ms name={right ? 'check_circle' : 'cancel'} fill color={right ? p.mintInk : p.roseInk} />
                    <Col gap={2} f1>
                      <T k="b" w="800">
                        {q2.prompt}
                      </T>
                      <T k="sm" color={p.sub}>
                        {right ? `You said ${q2.options[q2.answer]}` : `Answer: ${q2.options[q2.answer]}${picks[i] !== undefined && picks[i] >= 0 ? ` · you said ${q2.options[picks[i]]}` : ''}`}
                      </T>
                    </Col>
                  </RowI>
                );
              })}
            </List>
          </Col>
        </Col>
      </ToolScreen>
    );
  }
  const stateOf = (i: number): OptionState => {
    if (!answered) return 'idle';
    if (i === picked) return correct ? 'right' : 'wrong';
    if (i === q.answer) return 'reveal';
    return 'faded';
  };
  const segs: SegState[] = questions.map((_, i) => (i < results.length ? (results[i] ? 'ok' : 'no') : i === pos ? 'now' : 'off'));
  return (
    <ToolScreen
      title={title}
      subtitle={practice ? 'No XP, just practice' : `${TRIAL_LENGTH} questions · up to +${trialXp(TRIAL_LENGTH)} XP`}
      fallback={fallback}
      backIcon="close"
      backLabel="Leave the trial"
      right={combo >= 2 ? <ComboChip combo={combo} /> : undefined}
      footer={
        <Foot>
          <Btn tone={answered ? 'primary' : 'off'} disabled={!answered} label={!answered ? 'Tap an answer' : pos + 1 >= questions.length ? 'See results' : 'Next question'} onPress={next} />
        </Foot>
      }
    >
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Segs items={segs} accessibilityLabel={`Question ${Math.min(pos + 1, questions.length)} of ${questions.length}`} />
        <SwapIn key={q.id}>
          <Col gap={16}>
            <Row between>
              <T k="tag" color={p.sub}>
                {practice ? 'Practice' : 'Daily Trial'} · Question {pos + 1} of {questions.length}
              </T>
              <KPill upper tone="cyan" icon={q.icon} iconFill={false} label={q.topic} />
            </Row>
            <T k="h2" accessibilityRole="header">
              {q.prompt}
            </T>
            {q.equation ? (
              <KCard tight flat style={{ alignItems: 'center' }}>
                <MathView markup={q.equation} size={22} />
              </KCard>
            ) : null}
            <Col gap={6}>
              {q.options.map((text, i) => (
                <Option key={`${q.id}:${i}`} letter={String.fromCharCode(65 + i)} text={text} state={stateOf(i)} disabled={answered} onPress={() => choose(i)} />
              ))}
            </Col>
          </Col>
        </SwapIn>
        {answered ? (
          <Pop>
            <KCard tight bg={correct ? p.mintBg : p.roseBg} borderColor={correct ? K.mint : K.rose} lipColor={correct ? K.mint : K.rose}>
              <Row gap={12} accessibilityLiveRegion="polite">
                <Image source={correct ? images.celebrate : images.oops} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T k="b" w="800" color={correct ? p.mintInk : p.roseInk}>
                    {correct ? (combo >= 2 ? `Correct! Combo ×${combo}` : 'Correct!') : 'Not quite — you’ve got this!'}
                  </T>
                  <T k="sm">{q.explain}</T>
                </Col>
              </Row>
            </KCard>
          </Pop>
        ) : null}
      </Col>
    </ToolScreen>
  );
}

function ComboChip({ combo }: { combo: number }) {
  const pop = usePop(combo, 1.35);
  return (
    <Animated.View style={[pop, { marginRight: 10 }]}>
      <KPill lg fill="orange" icon="local_fire_department" label={`Combo ×${combo}`} accessibilityLabel={`${combo} in a row`} />
    </Animated.View>
  );
}
