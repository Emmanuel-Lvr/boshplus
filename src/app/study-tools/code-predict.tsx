import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { LayoutAnimation, Pressable, Text as RNText, View, type ScrollViewInstance } from 'react-native';

import { images } from '@/assets';
import { MONO } from '@/components/code/CodeEditor';
import { CodeText, grammarOf } from '@/components/code/CodeText';
import { LanguageLogo } from '@/components/code/parts';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { type ChallengeLanguage } from '@/studytools/code/challenges';
import { allQuestions, pickRound, type PredictQuestion } from '@/studytools/code/predict';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { colors } from '@/theme';

const GOOD = '#16a34a';
const BAD = '#dc2626';
const LETTERS = ['A', 'B', 'C', 'D'];
const ROUND = 5;

type Filter = 'all' | ChallengeLanguage;

/** "What does it print?": five questions about code, each with four options and the reason after you answer. */
export default function PredictScreen() {
  useToolUsed('code');
  const answered = useChallengeStore((s) => s.answered);
  const missed = useChallengeStore((s) => s.missed);
  const generated = useChallengeStore((s) => s.generated);
  const questions = useMemo(() => allQuestions(generated), [generated]);

  const [filter, setFilter] = useState<Filter>('all');
  const [round, setRound] = useState<PredictQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [xp, setXp] = useState(0);
  /** The questions of this round that were answered wrong, with what was picked. */
  const [slips, setSlips] = useState<{ question: PredictQuestion; picked: number }[]>([]);
  const roundNumber = useRef(0);
  const scroller = useRef<ScrollViewInstance>(null);

  const inFilter = (q: PredictQuestion, f: Filter) => f === 'all' || q.language === f;
  const left = (f: Filter) => questions.filter((q) => inFilter(q, f) && answered[q.id] === undefined).length;
  const reviewCount = questions.filter((q) => inFilter(q, filter) && missed[q.id] !== undefined).length;
  const total = questions.filter((q) => inFilter(q, filter)).length;
  const doneCount = total - left(filter);

  const options: { id: Filter; label: string }[] = [
    { id: 'all', label: `All · ${left('all')} left` },
    { id: 'python', label: `Python · ${left('python')}` },
    { id: 'javascript', label: `JavaScript · ${left('javascript')}` },
    { id: 'cpp', label: `C++ · ${left('cpp')}` },
    { id: 'sql', label: `SQL · ${left('sql')}` },
  ];

  const start = () => {
    roundNumber.current += 1;
    const next = pickRound(questions, filter, answered, `${filter}:${roundNumber.current}:${Date.now()}`, ROUND, missed);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setRound(next);
    setIndex(0);
    setPicked(null);
    setScore(0);
    setXp(0);
    setSlips([]);
  };

  const choose = (choice: number) => {
    if (!round || picked !== null) return;
    const q = round[index];
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPicked(choice);
    if (choice === q.answer) {
      haptic.success();
      setScore((s) => s + 1);
      // The first right answer to each question pays the Lab (which applies its daily cap).
      if (useChallengeStore.getState().recordAnswered(q.id)) {
        const before = useLabStore.getState().lastGain?.id;
        recordLab('predict', q.id);
        const after = useLabStore.getState().lastGain;
        if (after && after.id !== before) setXp((x) => x + after.xp);
      }
    } else {
      haptic.error();
      useChallengeStore.getState().recordMissed(q.id);
      setSlips((s) => [...s, { question: q, picked: choice }]);
    }
    setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 200);
  };

  const next = () => {
    if (!round) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setPicked(null);
    setIndex((i) => i + 1);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  const finished = round !== null && index >= round.length;
  const q = round && !finished ? round[index] : null;

  return (
    <ToolScreen title="What does it print?" subtitle="Read the code, then answer" tool="code" fallback="/study-tools/code-challenges" scrollRef={scroller}>
      <View className="gap-space-lg px-gutter pb-space-xl">
        {round === null ? (
          <>
            <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: colors['primary-container'], boxShadow: `0 4px 0 0 ${colors.primary}` }}>
              <View className="min-w-0 flex-1 gap-1">
                <Text variant="label-sm" weight="900" className="uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.8)' }}>
                  A round is {ROUND} questions
                </Text>
                <Text variant="headline-md" weight="900" style={{ color: colors['on-primary'] }}>
                  {doneCount} of {total} answered right
                </Text>
                <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: doneCount }} className="h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.25)' }}>
                  <View style={{ width: `${total === 0 ? 0 : Math.round((doneCount / total) * 100)}%`, height: '100%', borderRadius: 999, backgroundColor: '#ffffff' }} />
                </View>
                <Text variant="body-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
                  {reviewCount > 0 ? `${reviewCount} to look at again: they come first.` : 'Trace the code in your head, like in the exam.'}
                </Text>
              </View>
              <Image source={images.tutor} contentFit="contain" style={{ width: 72, height: 86 }} accessibilityLabel="Professor Ollie" />
            </View>
            <Chips options={options} value={filter} onChange={setFilter} label="Question language" />
            <TactileButton label={reviewCount > 0 ? `Start a round (${Math.min(3, reviewCount)} to review)` : 'Start a round'} tone="success" size="lg" leadingIcon="play_arrow" labelWeight="900" disabled={total === 0} onPress={start} />
          </>
        ) : null}

        {q ? (
          <View className="gap-space-sm">
            {/* Where you are in the round: one segment for each question */}
            <View accessibilityRole="progressbar" accessibilityLabel={`Question ${index + 1} of ${round?.length}`} className="flex-row gap-1.5">
              {round?.map((r, i) => (
                <View
                  key={r.id}
                  style={{
                    flex: 1,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: i < index ? (slips.some((s) => s.question.id === r.id) ? BAD : GOOD) : i === index ? colors.primary : colors['surface-container-high'],
                  }}
                />
              ))}
            </View>
            <View className="flex-row items-center justify-between">
              <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                Question {index + 1} of {round?.length}
              </Text>
              <View className="flex-row items-center gap-1.5">
                {missed[q.id] !== undefined ? (
                  <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: colors['secondary-fixed'] }}>
                    <Text variant="label-sm" weight="900" style={{ color: colors['on-secondary-fixed'] }}>
                      Look again
                    </Text>
                  </View>
                ) : null}
                <LanguageLogo language={q.language} size={26} />
              </View>
            </View>

            {q.data ? (
              <View className="gap-1 rounded-xl p-2.5" style={{ backgroundColor: '#11131c' }}>
                <Text variant="label-sm" weight="800" className="uppercase tracking-wider" style={{ color: '#94a3b8' }}>
                  The data
                </Text>
                <CodeText code={q.data.replace(/\s+$/, '')} grammar="sql" size={12} />
              </View>
            ) : null}

            <View className="rounded-2xl p-3" style={{ backgroundColor: '#11131c' }}>
              <CodeText code={q.code.replace(/\s+$/, '')} grammar={grammarOf(q.language)} size={13} lineHeight={20} selectable />
            </View>

            {q.setup ? (
              <View className="gap-1 rounded-xl p-2.5" style={{ backgroundColor: colors['surface-container'] }}>
                <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                  This runs first
                </Text>
                <RNText style={{ fontFamily: MONO, fontSize: 13, color: colors['on-surface'] }}>{q.setup}</RNText>
              </View>
            ) : null}

            <Text variant="body-lg" weight="800">
              {q.prompt}
            </Text>

            <View style={{ gap: 8 }}>
              {q.options.map((option, i) => {
                const isAnswer = i === q.answer;
                const chosen = picked === i;
                const reveal = picked !== null;
                const border = reveal ? (isAnswer ? GOOD : chosen ? BAD : colors['outline-variant']) : colors['outline-variant'];
                const bg = reveal ? (isAnswer ? 'rgba(34,197,94,0.14)' : chosen ? 'rgba(220,38,38,0.12)' : colors['surface-container-lowest']) : colors['surface-container-lowest'];
                return (
                  <Pressable
                    key={`${i}-${option}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Option ${LETTERS[i]}: ${option}`}
                    accessibilityState={{ disabled: reveal }}
                    disabled={reveal}
                    onPress={() => choose(i)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 2, borderColor: border, backgroundColor: bg }}
                  >
                    <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors['surface-container'] }}>
                      <Text variant="label-md" weight="900">
                        {LETTERS[i]}
                      </Text>
                    </View>
                    <RNText style={{ flex: 1, fontFamily: MONO, fontSize: 14, color: colors['on-surface'] }}>{option}</RNText>
                    {reveal && isAnswer ? <Icon name="check_circle" size={22} color={GOOD} /> : reveal && chosen ? <Icon name="cancel" size={22} color={BAD} /> : null}
                  </Pressable>
                );
              })}
            </View>

            {picked !== null ? (
              <View className="gap-2">
                <View className="gap-1 rounded-2xl p-space-md" style={{ backgroundColor: picked === q.answer ? 'rgba(34,197,94,0.14)' : colors['error-container'] }}>
                  <Text variant="label-lg" weight="900" style={{ color: picked === q.answer ? GOOD : colors['on-error-container'] }}>
                    {picked === q.answer ? 'Right!' : `Not quite. The answer is ${LETTERS[q.answer]}.`}
                  </Text>
                  <Text variant="body-sm" style={{ color: picked === q.answer ? colors['on-surface'] : colors['on-error-container'] }}>
                    {q.explanation}
                  </Text>
                  {picked !== q.answer ? (
                    <Text variant="label-md" weight="700" style={{ color: colors['on-error-container'] }}>
                      This one will come back in a later round.
                    </Text>
                  ) : null}
                </View>
                <TactileButton label={index + 1 >= (round?.length ?? 0) ? 'See how you did' : 'Next question'} tone="primary" size="md" leadingIcon="arrow_forward" onPress={next} />
              </View>
            ) : null}
          </View>
        ) : null}

        {finished && round ? (
          <View className="gap-space-sm">
            <View className="flex-row items-center gap-space-sm rounded-3xl p-space-md" style={{ backgroundColor: score >= 4 ? 'rgba(34,197,94,0.14)' : colors['surface-container'] }}>
              <Image source={score >= 4 ? images.celebrate : images.reading} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityLabel="Ollie" />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text variant="headline-md" weight="900">
                  {score} out of {round.length}
                </Text>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {score === round.length ? 'A perfect round!' : score >= 3 ? 'Good reading. Look again at the ones you missed.' : 'Tracing gets easier with practice. Go through each line slowly.'}
                  {xp > 0 ? ` +${xp} XP.` : ''}
                </Text>
              </View>
            </View>

            {slips.length > 0 ? (
              <View className="gap-2">
                <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                  To look at again
                </Text>
                {slips.map(({ question, picked: chosen }) => (
                  <View key={question.id} className="gap-1.5 rounded-2xl bg-surface-container-lowest p-3" style={{ borderLeftWidth: 4, borderLeftColor: BAD }}>
                    <View className="flex-row items-center gap-2">
                      <LanguageLogo language={question.language} size={24} />
                      <Text variant="label-md" weight="800" className="flex-1" numberOfLines={2}>
                        {question.prompt}
                      </Text>
                    </View>
                    <View className="rounded-xl p-2" style={{ backgroundColor: '#11131c' }}>
                      <CodeText code={question.code.replace(/\s+$/, '')} grammar={grammarOf(question.language)} size={12} lineHeight={17} />
                    </View>
                    <Text variant="body-sm">
                      <Text variant="body-sm" weight="800" style={{ color: BAD }}>
                        You said{' '}
                      </Text>
                      <RNText style={{ fontFamily: MONO, fontSize: 13 }}>{question.options[chosen].replace(/\n/g, ' ; ')}</RNText>
                    </Text>
                    <Text variant="body-sm">
                      <Text variant="body-sm" weight="800" style={{ color: GOOD }}>
                        It prints{' '}
                      </Text>
                      <RNText style={{ fontFamily: MONO, fontSize: 13 }}>{question.options[question.answer].replace(/\n/g, ' ; ')}</RNText>
                    </Text>
                    <Text variant="body-sm" className="text-on-surface-variant">
                      {question.explanation}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <TactileButton label="Another round" tone="success" size="lg" leadingIcon="refresh" labelWeight="900" onPress={start} />
            <TactileButton
              label="Change language"
              tone="soft"
              size="md"
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setRound(null);
              }}
            />
          </View>
        ) : null}
      </View>
    </ToolScreen>
  );
}
