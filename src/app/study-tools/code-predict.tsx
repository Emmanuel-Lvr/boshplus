import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { LayoutAnimation, Text as RNText, View, type ScrollViewInstance } from 'react-native';

import { images } from '@/assets';
import { MascotImage } from '@/components/ollie/MascotImage';
import { MONO } from '@/components/code/CodeEditor';
import { CodeText, grammarOf } from '@/components/code/CodeText';
import { LanguageLogo } from '@/components/code/parts';
import { Ans, Btn, Col, Foot, Hero, K, KCard, KPill, Ms, Pop, Ring, Row, Sect, Segs, T, kp, type SegState } from '@/components/kit';
import { Chips, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { LANGUAGE_NAME, type ChallengeLanguage } from '@/studytools/code/challenges';
import { allQuestions, pickRound, type PredictQuestion } from '@/studytools/code/predict';
import { recordLab, useLabStore } from '@/studytools/game/store';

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
      playSound('correct');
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
      playSound('wrong');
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

  const p = kp();
  const last = round !== null && index + 1 >= round.length;
  const footer =
    round === null ? (
      <Foot>
        <Btn tone={total === 0 ? 'off' : 'mint'} icon="play_arrow" label={reviewCount > 0 ? `Start a round (${Math.min(3, reviewCount)} to review)` : 'Start a round'} disabled={total === 0} onPress={start} />
      </Foot>
    ) : q ? (
      picked !== null ? (
        <Foot>
          <Btn label={last ? 'See how you did' : 'Next question'} onPress={next} />
        </Foot>
      ) : undefined
    ) : (
      <Foot style={{ gap: 8 }}>
        <Btn tone="mint" icon="refresh" label="Another round" onPress={start} />
        <Btn
          sm
          tone="ghost"
          label="Change language"
          onPress={() => {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setRound(null);
          }}
        />
      </Foot>
    );
  return (
    <ToolScreen title="What does it print?" subtitle="Read the code, then answer" tool="code" fallback="/study-tools/code-challenges" scrollRef={scroller} right={q ? <KPill upper tone="blue" label={LANGUAGE_NAME[q.language as ChallengeLanguage] ?? q.language} style={{ marginRight: 10 }} /> : undefined} footer={footer}>
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        {round === null ? (
          <>
            <Hero>
              <Row gap={14}>
                <Ring size="md" value={total === 0 ? 0 : Math.round((doneCount / total) * 100)} color={K.gold} track="rgba(255,255,255,0.18)" hole="#1b2163" accessibilityLabel={`${doneCount} of ${total} answered right`}>
                  <T k="h3" color="#fff" maxFontSizeMultiplier={1.1}>
                    {doneCount}/{total}
                  </T>
                </Ring>
                <Col gap={4} f1>
                  <T k="tag" color={K.gold}>
                    A round is {ROUND} questions
                  </T>
                  <T k="h2" color="#fff" accessibilityRole="header">
                    {doneCount} answered right
                  </T>
                  <T k="sm" color="#c9ceff">
                    {reviewCount > 0 ? `${reviewCount} to look at again: they come first.` : 'Trace the code in your head, like in the exam.'}
                  </T>
                </Col>
              </Row>
            </Hero>
            <Chips options={options} value={filter} onChange={setFilter} label="Question language" />
          </>
        ) : null}

        {q ? (
          <>
            <Row gap={10}>
              <View accessible accessibilityRole="progressbar" accessibilityLabel={`Question ${index + 1} of ${round?.length}`} style={{ flex: 1 }}>
                <Segs items={(round ?? []).map((r, i): SegState => (i < index ? (slips.some((x) => x.question.id === r.id) ? 'no' : 'ok') : i === index ? (picked === null ? 'now' : picked === q.answer ? 'ok' : 'no') : 'off'))} />
              </View>
              <T k="lbl" color={p.sub}>
                {index + 1} of {round?.length}
              </T>
            </Row>
            {missed[q.id] !== undefined ? <KPill upper tone="gold" icon="replay" label="Look again" style={{ alignSelf: 'flex-start' }} /> : null}
            {q.data ? (
              <View style={{ gap: 4, borderRadius: 16, padding: 14, backgroundColor: K.ink }}>
                <T k="tag" color="#9a9cb5">
                  The data
                </T>
                <CodeText code={q.data.replace(/\s+$/, '')} grammar="sql" size={12} />
              </View>
            ) : null}
            <View style={{ borderRadius: 16, padding: 14, backgroundColor: K.ink }}>
              <CodeText code={q.code.replace(/\s+$/, '')} grammar={grammarOf(q.language)} size={14} lineHeight={24} selectable />
            </View>
            {q.setup ? (
              <KCard tight flat style={{ gap: 4 }}>
                <T k="tag" color={p.sub}>
                  This runs first
                </T>
                <RNText style={{ fontFamily: MONO, fontSize: 13, color: p.text }}>{q.setup}</RNText>
              </KCard>
            ) : null}
            <Col gap={6}>
              <T k="h3" accessibilityRole="header" style={{ marginBottom: 4 }}>
                {q.prompt}
              </T>
              {q.options.map((option, i) => {
                const isAnswer = i === q.answer;
                const chosen = picked === i;
                const reveal = picked !== null;
                return (
                  <Ans
                    key={`${i}-${option}`}
                    k={LETTERS[i]}
                    state={reveal ? (isAnswer ? 'ok' : chosen ? 'no' : 'idle') : 'idle'}
                    disabled={reveal}
                    onPress={() => choose(i)}
                    accessibilityLabel={`Option ${LETTERS[i]}: ${option}${reveal && isAnswer ? ', correct' : reveal && chosen ? ', your answer' : ''}`}
                    right={
                      reveal && (isAnswer || chosen) ? (
                        <Row gap={8}>
                          <T k="tag" color={isAnswer ? p.mintInk : p.roseInk}>
                            {isAnswer ? 'Correct' : 'Your answer'}
                          </T>
                          <Ms name={isAnswer ? 'check_circle' : 'cancel'} fill color={isAnswer ? p.mintInk : p.roseInk} />
                        </Row>
                      ) : undefined
                    }
                  >
                    <RNText style={{ fontFamily: MONO, fontSize: 15, lineHeight: 22, fontWeight: '700', color: p.text }}>{option}</RNText>
                  </Ans>
                );
              })}
            </Col>
            {picked !== null ? (
              picked === q.answer ? (
                <Pop>
                  <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
                    <Row gap={12} top accessibilityRole="alert">
                      <Image source={images.celebrate} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                      <Col gap={2} f1>
                        <T k="h3">Right!</T>
                        <T k="sm" color={p.sub}>
                          {q.explanation}
                        </T>
                      </Col>
                    </Row>
                  </KCard>
                </Pop>
              ) : (
                <KCard tight borderColor={K.violet} lipColor={K.violet} style={{ gap: 10 }}>
                  <Row gap={12} top accessibilityRole="alert">
                    <Image source={images.oops} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                    <Col gap={2} f1>
                      <T k="b" w="800">
                        Not quite — you’ve got this!
                      </T>
                      <T k="sm" color={p.sub}>
                        {q.explanation}
                      </T>
                    </Col>
                  </Row>
                  <Row gap={8}>
                    <Ms name="replay" size={18} color={p.violetInk} />
                    <T k="sm" w="800" color={p.violetInk} style={{ flex: 1 }}>
                      This one will come back in a later round.
                    </T>
                  </Row>
                </KCard>
              )
            ) : null}
          </>
        ) : null}

        {finished && round ? (
          <>
            <KCard bg={score >= 4 ? p.goldBg : undefined} borderColor={score >= 4 ? K.gold : undefined} lipColor={score >= 4 ? '#E0A800' : undefined}>
              <Row gap={12}>
                <MascotImage source={score >= 4 ? images.celebrate : images.reading} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityLabel="Ollie" />
                <Col gap={2} f1>
                  <T k="h2">
                    {score} out of {round.length}
                  </T>
                  <T k="sm" color={p.sub}>
                    {score === round.length ? 'A perfect round!' : score >= 3 ? 'Good reading. Look again at the ones you missed.' : 'Tracing gets easier with practice. Go through each line slowly.'}
                  </T>
                </Col>
                {xp > 0 ? <KPill xp label={`+${xp} XP`} /> : null}
              </Row>
            </KCard>
            {slips.length > 0 ? (
              <Col gap={8}>
                <Sect title="To Look At Again" />
                {slips.map(({ question, picked: chosen }) => (
                  <KCard key={question.id} tight style={{ gap: 8 }}>
                    <Row gap={8}>
                      <LanguageLogo language={question.language} size={28} />
                      <T k="lbl" numberOfLines={2} style={{ flex: 1 }}>
                        {question.prompt}
                      </T>
                    </Row>
                    <View style={{ borderRadius: 14, padding: 10, backgroundColor: K.ink }}>
                      <CodeText code={question.code.replace(/\s+$/, '')} grammar={grammarOf(question.language)} size={12} lineHeight={17} />
                    </View>
                    <T k="sm">
                      <T k="sm" w="800" color={p.roseInk}>
                        You said{' '}
                      </T>
                      <RNText style={{ fontFamily: MONO, fontSize: 13 }}>{question.options[chosen].replace(/\n/g, ' ; ')}</RNText>
                    </T>
                    <T k="sm">
                      <T k="sm" w="800" color={p.mintInk}>
                        It prints{' '}
                      </T>
                      <RNText style={{ fontFamily: MONO, fontSize: 13 }}>{question.options[question.answer].replace(/\n/g, ' ; ')}</RNText>
                    </T>
                    <T k="sm" color={p.sub}>
                      {question.explanation}
                    </T>
                  </KCard>
                ))}
              </Col>
            ) : null}
          </>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
