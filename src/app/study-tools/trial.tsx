import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { images } from '@/assets';
import { Stars, useLab } from '@/components/studytools/lab';
import { MathView, ToolScreen } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { PopIn, Rise, SwapIn, useCountUp, usePop, useShake } from '@/components/ui/motion';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { playSound } from '@/lib/sounds';
import { useAcademicProfile } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { dayFor, questsFinished, trialStars, trialXp, TRIAL_LENGTH } from '@/studytools/game/lab';
import { labStateOf, useLabStore } from '@/studytools/game/store';
import { getElement } from '@/studytools/chemistry/elements';
import { buildElementQuiz, buildTrial, buildUnitQuiz, dailySeed, type TrialQuestion } from '@/studytools/game/trial';
import { colors, game } from '@/theme';

const practiceSeed = () => `practice:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}`;

type OptionState = 'idle' | 'right' | 'wrong' | 'reveal' | 'faded';

/** One answer: it shakes if it was the wrong pick, and the right one lights up green either way. */
function Option({ letter, text, state, disabled, onPress }: { letter: string; text: string; state: OptionState; disabled: boolean; onPress: () => void }) {
  const shake = useShake(state === 'wrong');
  const pop = usePop(state === 'right', 1.04);
  const tone = {
    idle: { bg: colors['surface-container-lowest'], border: colors['outline-variant'], badge: colors['surface-container'], badgeInk: colors['on-surface-variant'], edge: colors['outline-variant'] },
    right: { bg: 'rgba(34,197,94,0.14)', border: game.mint, badge: game.mint, badgeInk: '#ffffff', edge: game['mint-edge'] },
    reveal: { bg: 'rgba(34,197,94,0.10)', border: game.mint, badge: game.mint, badgeInk: '#ffffff', edge: game['mint-edge'] },
    wrong: { bg: 'rgba(255,77,106,0.12)', border: game.rose, badge: game.rose, badgeInk: '#ffffff', edge: game['rose-edge'] },
    faded: { bg: colors['surface-container-lowest'], border: colors['outline-variant'], badge: colors['surface-container'], badgeInk: colors['on-surface-variant'], edge: colors['outline-variant'] },
  }[state];
  const mark = state === 'right' || state === 'reveal' ? 'check_circle' : state === 'wrong' ? 'cancel' : null;
  return (
    <Animated.View style={[shake, pop]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Answer ${letter}: ${text}`}
        accessibilityState={{ disabled, selected: state === 'right' || state === 'wrong' }}
        disabled={disabled}
        onPress={onPress}
        style={{
          minHeight: 58,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: 16,
          borderWidth: 2,
          borderColor: tone.border,
          backgroundColor: tone.bg,
          opacity: state === 'faded' ? 0.55 : 1,
          boxShadow: `0 3px 0 0 ${tone.edge}`,
        }}
      >
        <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.badge }}>
          <Text variant="label-md" weight="900" style={{ color: tone.badgeInk }}>
            {letter}
          </Text>
        </View>
        <Text variant="body-md" weight="800" className="min-w-0 flex-1">
          {text}
        </Text>
        {mark ? <Icon name={mark} size={24} color={state === 'wrong' ? game['rose-edge'] : game['mint-edge']} /> : null}
      </Pressable>
    </Animated.View>
  );
}

function Segments({ total, results, pos }: { total: number; results: boolean[]; pos: number }) {
  return (
    <View className="min-w-0 flex-1 flex-row gap-1.5" accessible accessibilityLabel={`Question ${Math.min(pos + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const answered = i < results.length;
        const bg = answered ? (results[i] ? game.mint : game.rose) : i === pos ? colors['primary-container'] : colors['surface-container-high'];
        return <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: bg }} />;
      })}
    </View>
  );
}

function ComboChip({ combo }: { combo: number }) {
  const pop = usePop(combo, 1.35);
  if (combo < 2) return null;
  return (
    <Animated.View style={pop}>
      <View className="flex-row items-center gap-1 rounded-full px-2.5 py-1" style={{ backgroundColor: 'rgba(255,143,31,0.18)' }} accessible accessibilityLabel={`${combo} in a row`}>
        <Icon name="local_fire_department" size={16} color={game['orange-edge']} />
        <Text variant="label-sm" weight="900" style={{ color: game['orange-edge'] }}>
          {combo} in a row
        </Text>
      </View>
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

function Result({ questions, picks, outcome, onCollect, onAgain, quiz = false, backLabel = 'Back to the element' }: { questions: TrialQuestion[]; picks: number[]; outcome: Outcome; onCollect: () => void; onAgain: () => void; quiz?: boolean; backLabel?: string }) {
  const { day, quests } = useLab();
  const xp = useCountUp(outcome.xp, 900);
  const stars = trialStars(outcome.score);
  const headline = outcome.score === TRIAL_LENGTH ? 'Flawless!' : outcome.score >= 3 ? 'Great work!' : 'Good effort!';
  const sub =
    outcome.score === TRIAL_LENGTH ? 'Every answer right. That is a clean sheet.' : outcome.score >= 3 ? 'Most of them right. Check the ones you missed below.' : 'Each one you miss is one you will remember next time.';
  const finished = questsFinished(day, quests);

  return (
    <View className="gap-space-md px-gutter">
      <View className="items-center gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
        <Image source={outcome.score >= 4 ? images.celebrate : images.mascot} contentFit="contain" style={{ width: 120, height: 120 }} accessibilityLabel="Ollie" />
        <PopIn delay={150}>
          <Stars count={stars} size={44} />
        </PopIn>
        <Text variant="headline-md" weight="900" className="text-center">
          {headline}
        </Text>
        <Text variant="body-md" className="text-center text-on-surface-variant">
          {sub}
        </Text>
        <View className="flex-row flex-wrap items-center justify-center gap-2">
          <View className="rounded-full bg-primary-fixed px-3 py-1.5">
            <Text variant="label-md" weight="900" className="text-primary">
              {outcome.score} of {TRIAL_LENGTH} right
            </Text>
          </View>
          <View className="flex-row items-center gap-1 rounded-full px-3 py-1.5" style={{ backgroundColor: outcome.paid ? 'rgba(255,201,60,0.3)' : colors['surface-container'] }}>
            <Icon name="bolt" size={16} color={outcome.paid ? game['yellow-edge'] : colors.outline} />
            <Text variant="label-md" weight="900" style={{ color: outcome.paid ? game.ink : colors['on-surface-variant'] }}>
              {outcome.paid ? `+${xp} XP` : 'Practice · no XP'}
            </Text>
          </View>
          {outcome.personalBest ? (
            <PopIn delay={300}>
              <View className="flex-row items-center gap-1 rounded-full px-3 py-1.5" style={{ backgroundColor: colors['tertiary-fixed'] }}>
                <Icon name="military_tech" size={16} color={colors.tertiary} />
                <Text variant="label-md" weight="900" style={{ color: colors.tertiary }}>
                  New best
                </Text>
              </View>
            </PopIn>
          ) : null}
        </View>
        <Text variant="label-sm" weight="700" className="text-center text-on-surface-variant">
          {quiz ? 'Practice only: it does not change your Daily Trial or your quests.' : finished === quests.length ? `All ${quests.length} quests done today. Open your chest in the toolbox.` : `${finished} of ${quests.length} quests done today.`}
        </Text>
      </View>

      <View className="gap-2">
        <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
          Your answers
        </Text>
        {questions.map((q, i) => {
          const right = picks[i] === q.answer;
          return (
            <Rise key={q.id} delay={i * 60}>
              <View className="gap-1 rounded-2xl bg-surface-container-lowest p-space-sm" style={{ boxShadow: `0 2px 0 0 ${colors['outline-variant']}` }}>
                <View className="flex-row items-start gap-2">
                  <Icon name={right ? 'check_circle' : 'cancel'} size={22} color={right ? game['mint-edge'] : game['rose-edge']} />
                  <Text variant="body-sm" weight="800" className="min-w-0 flex-1">
                    {q.prompt}
                  </Text>
                </View>
                <Text variant="label-sm" weight="700" className="ml-8 text-on-surface-variant">
                  {right ? `You said ${q.options[q.answer]}` : `Answer: ${q.options[q.answer]}${picks[i] !== undefined && picks[i] >= 0 ? ` · you said ${q.options[picks[i]]}` : ''}`}
                </Text>
              </View>
            </Rise>
          );
        })}
      </View>

      <View className="gap-space-xs">
        <TactileButton label={outcome.paid ? 'Collect XP' : quiz ? backLabel : 'Back to the toolbox'} tone={outcome.paid ? 'reward' : 'primary'} trailingIcon="arrow_forward" onPress={onCollect} />
        <TactileButton label="Play another round" tone="soft" leadingIcon="replay" onPress={onAgain} />
      </View>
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
    setPhase('play');
  };

  const collect = () => {
    if (outcome?.paid) router.replace({ pathname: '/feedback', params: { to: '/study-tools' } });
    else if (isQuiz) router.back();
    else router.replace('/study-tools');
  };

  const fallback = quizElement ? `/study-tools/element?number=${quizElement.number}` : quizUnits ? '/study-tools/unit-converter' : '/study-tools';
  const title = quizElement ? `${quizElement.name} Quiz` : quizUnits ? 'Unit Conversions' : practice ? 'Practice Round' : 'Daily Trial';

  if (phase === 'result' && outcome) {
    return (
      <ToolScreen title={title} subtitle="Round complete" fallback={fallback}>
        <Result questions={questions} picks={picks} outcome={outcome} onCollect={collect} onAgain={again} quiz={isQuiz} backLabel={quizUnits ? 'Back to the converter' : 'Back to the element'} />
      </ToolScreen>
    );
  }

  const stateOf = (i: number): OptionState => {
    if (!answered) return 'idle';
    if (i === picked) return correct ? 'right' : 'wrong';
    if (i === q.answer) return 'reveal';
    return 'faded';
  };

  return (
    <ToolScreen title={title} subtitle={practice ? 'No XP, just practice' : `${TRIAL_LENGTH} questions · up to +${trialXp(TRIAL_LENGTH)} XP`} fallback={fallback}>
      <View className="gap-space-md px-gutter">
        {/* The row keeps its height whether or not the combo chip is there, so the question does not jump when it appears. */}
        <View className="flex-row items-center gap-space-sm" style={{ minHeight: 30 }}>
          <Segments total={questions.length} results={results} pos={pos} />
          <ComboChip combo={combo} />
        </View>

        <SwapIn key={q.id}>
          <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
            <View className="flex-row items-center gap-1.5 self-start rounded-full bg-primary-fixed px-2.5 py-1">
              <Icon name={q.icon} size={16} color={colors.primary} />
              <Text variant="label-sm" weight="900" className="uppercase tracking-wider text-primary">
                {q.topic} · {pos + 1} of {questions.length}
              </Text>
            </View>
            <Text variant="headline-sm" weight="900" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 27 }}>
              {q.prompt}
            </Text>
            {q.equation ? (
              <View className="items-center rounded-xl bg-surface-container px-3 py-2">
                <MathView markup={q.equation} size={22} />
              </View>
            ) : null}
          </View>
          <View className="mt-space-sm gap-2.5">
            {q.options.map((text, i) => (
              <Option key={`${q.id}:${i}`} letter={String.fromCharCode(65 + i)} text={text} state={stateOf(i)} disabled={answered} onPress={() => choose(i)} />
            ))}
          </View>
        </SwapIn>

        {answered ? (
          <PopIn>
            <View
              accessibilityLiveRegion="polite"
              className="gap-space-sm rounded-2xl p-space-md"
              style={{ backgroundColor: correct ? 'rgba(34,197,94,0.12)' : 'rgba(255,77,106,0.10)', borderWidth: 1.5, borderColor: correct ? game.mint : game.rose }}
            >
              <View className="flex-row items-center gap-2">
                <Icon name={correct ? 'check_circle' : 'info'} size={24} color={correct ? game['mint-edge'] : game['rose-edge']} />
                <Text variant="headline-sm" weight="900" style={{ color: correct ? game['mint-edge'] : game['rose-edge'] }}>
                  {correct ? (combo >= 3 ? `Correct! ${combo} in a row` : 'Correct!') : 'Not quite'}
                </Text>
              </View>
              <Text variant="body-sm" className="text-on-surface">
                {q.explain}
              </Text>
              <TactileButton label={pos + 1 >= questions.length ? 'See results' : 'Next question'} tone={correct ? 'success' : 'primary'} trailingIcon="arrow_forward" onPress={next} />
            </View>
          </PopIn>
        ) : null}
      </View>
    </ToolScreen>
  );
}
