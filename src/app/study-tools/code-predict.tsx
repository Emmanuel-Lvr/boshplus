import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { EDITOR_BG } from '@/components/code/CodeEditor';
import { Btn, KPill, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useToolUsed } from '@/components/studytools/parts';
import { CodeCard } from '@/components/tools/code/CodeCard';
import { Mono, WinSheet } from '@/components/tools/code/parts';
import { Head, OllieSays, ToolPage, toolInk } from '@/components/tools/ToolKit';
import { PopIn, Reveal } from '@/components/ui/motion';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playSound } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import type { ChallengeLanguage } from '@/studytools/code/challenges';
import { grammarFor } from '@/studytools/code/languages';
import { allQuestions, AUTHORED_QUESTIONS, pickRound, questionIn, type PredictQuestion } from '@/studytools/code/predict';
import { mainFile } from '@/studytools/code/start';
import { recordLab, useLabStore } from '@/studytools/game/store';

const LETTERS = ['A', 'B', 'C', 'D'];
const ROUND = 5;
const LANGS: ChallengeLanguage[] = ['python', 'javascript', 'cpp', 'sql'];
const AUTHORED = new Set(AUTHORED_QUESTIONS.map((q) => q.id));

/** The violet shutter over the answer. It rolls up out of the way once the student has chosen. */
function Shutter({ open }: { open: boolean }) {
  const calm = useReducedMotion();
  const [height, setHeight] = useState(140);
  const v = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    v.value = open && !calm ? withDelay(300, withTiming(1, { duration: 600, easing: Easing.bezier(0.5, 0, 0.3, 1) })) : open ? 1 : 0;
  }, [calm, open, v]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: -v.value * (height + 4) }] }));
  return (
    <Animated.View pointerEvents="none" onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c4dff' }, anim]}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 3 }}>
        {Array.from({ length: Math.ceil(height / 17) }, (_, i) => (
          <View key={i} style={{ height: 14, marginBottom: 3, backgroundColor: '#8f63ff' }} />
        ))}
      </View>
      <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' }}>
        <T size={34} lh={42} w="900" color="#4a2bd1" maxFontSizeMultiplier={1}>
          ?
        </T>
      </View>
    </Animated.View>
  );
}

/** One letter of a word, in its box. The ones a slice takes turn gold and step up, one after another. */
function LetterBox({ letter, at, taken, order }: { letter: string; at: number; taken: boolean; order: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(taken && calm ? 1 : 0);
  useEffect(() => {
    if (taken && !calm) v.value = withDelay(1000 + order * 150, withTiming(1, { duration: 350, easing: Easing.bezier(0.3, 1.6, 0.5, 1) }));
  }, [calm, order, taken, v]);
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * v.value }] }));
  const gold = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value) }));
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Animated.View style={[{ alignSelf: 'stretch', height: 42, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' }, lift]}>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#FFC93C' }, gold]} />
        <Mono size={19} color="#191930" center>
          {letter}
        </Mono>
      </Animated.View>
      <View style={{ marginTop: 3 }}>
        <Mono size={14} color={toolInk().ok} center>
          {at}
        </Mono>
      </View>
    </View>
  );
}

const SliceBoxes = ({ slice }: { slice: NonNullable<PredictQuestion['slice']> }) => (
  <Row gap={slice.word.length > 8 ? 4 : 6} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
    {[...slice.word].map((letter, i) => (
      <LetterBox key={i} letter={letter} at={i} taken={i >= slice.from && i < slice.to} order={i - slice.from} />
    ))}
  </Row>
);

/** Guess the output: five programs to read, each with its answer behind a shutter. */
export default function GuessOutput() {
  const t = useT();
  const p = kp();
  const c = toolInk();
  const lang = useSettingsStore((s) => s.language);
  useToolUsed('code');
  const params = useLocalSearchParams<{ language?: string }>();
  const filter = LANGS.find((l) => l === params.language) ?? 'all';
  const generated = useChallengeStore((s) => s.generated);

  const deal = () => {
    const { answered, missed } = useChallengeStore.getState();
    return pickRound(allQuestions(generated), filter, answered, `${filter}:${Date.now()}`, ROUND, missed);
  };
  const [dealt, setDealt] = useState<PredictQuestion[]>(deal);
  const round = useMemo(() => dealt.map((q) => questionIn(q, lang)), [dealt, lang]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  /** What was picked for each question already answered. */
  const [picks, setPicks] = useState<number[]>([]);
  const [gain, setGain] = useState(0);
  const [xp, setXp] = useState(0);
  const [sheet, setSheet] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const answerAt = useRef(0);

  const q = round[index];
  const right = q !== undefined && picked === q.answer;
  const score = picks.filter((x, i) => x === round[i].answer).length;

  const choose = (choice: number) => {
    if (!q || picked !== null) return;
    setPicked(choice);
    setPicks((x) => [...x, choice]);
    setGain(0);
    if (choice === q.answer) {
      haptic.success();
      playSound('correct');
      // The first right answer to each question pays the Lab (which applies its daily cap).
      if (useChallengeStore.getState().recordAnswered(q.id)) {
        const before = useLabStore.getState().lastGain?.id;
        recordLab('predict', q.id);
        const after = useLabStore.getState().lastGain;
        const earned = after && after.id !== before ? after.xp : 0;
        setGain(earned);
        setXp((x) => x + earned);
      }
    } else {
      haptic.error();
      playSound('wrong');
      useChallengeStore.getState().recordMissed(q.id);
    }
    // The answer is what to look at now, above the sheet.
    setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, answerAt.current - 150), animated: true }), 120);
  };
  const next = () => {
    setPicked(null);
    setIndex((i) => i + 1);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };
  const again = () => {
    setDealt(deal());
    setIndex(0);
    setPicked(null);
    setPicks([]);
    setXp(0);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  if (round.length === 0) {
    return (
      <ToolPage title={t('tl.code.pr.title')} fallback="/study-tools/code-challenges">
        <View style={{ marginTop: 30 }}>
          <OllieSays picture={images.thinking} text={t('tl.code.pr.none')} />
        </View>
      </ToolPage>
    );
  }

  if (!q) {
    const slips = round.flatMap((x, i) => (picks[i] === x.answer ? [] : [{ q: x, picked: picks[i] }]));
    return (
      <ToolPage title={t('tl.code.ts.guess')} fallback="/study-tools/code-challenges" scrollRef={scroller} footer={<Btn tone="gold" label={t('tl.code.pr.another')} onPress={again} />}>
        <PopIn style={{ alignItems: 'center', marginTop: 10 }}>
          <Image source={score >= 4 ? images.celebrate : images.reading} contentFit="contain" style={{ width: 150, height: 160 }} accessible={false} accessibilityIgnoresInvertColors />
        </PopIn>
        <T size={32} lh={40} w="900" center accessibilityRole="header" style={{ marginTop: 6 }}>
          {t('tl.code.pr.score', { n: score, total: round.length })}
        </T>
        <T size={17} lh={24} w="700" center color={p.sub} style={{ marginTop: 4, marginBottom: 10 }}>
          {t(score === round.length ? 'tl.code.pr.perfect' : score >= 3 ? 'tl.code.pr.good' : 'tl.code.pr.keep')}
        </T>
        {xp > 0 ? (
          <Row center>
            <KPill xp label={`+${xp} XP`} accessibilityLabel={t('tl.xpA11y', { n: xp })} />
          </Row>
        ) : null}
        {slips.length > 0 ? <Head title={t('tl.code.pr.again')} style={{ marginTop: 20, marginBottom: 8 }} /> : null}
        <View style={{ gap: 22 }}>
          {slips.map(({ q: slip, picked: said }) => (
            <View key={slip.id} style={{ gap: 8 }}>
              <CodeCard code={slip.setup ? `${slip.code.replace(/\s+$/, '')}\n\n${slip.setup}` : slip.code} grammar={grammarFor(slip.language, mainFile(slip.language))} language={slip.language} name={mainFile(slip.language)} size={14} rowHeight={24} />
              {AUTHORED.has(slip.id) ? null : (
                <T size={16} lh={22} w="800">
                  {slip.prompt}
                </T>
              )}
              <Mono size={16} color={c.no}>
                {t('tl.code.pr.youSaid', { x: slip.options[said].replace(/\n/g, ' ; ') })}
              </Mono>
              <Mono size={16} color={c.ok}>
                {`${t(slip.language === 'sql' ? 'tl.code.pr.returns' : 'tl.code.pr.prints')} ${slip.options[slip.answer].replace(/\n/g, ' ; ')}`}
              </Mono>
              <T size={16} lh={23} w="700" color={p.sub}>
                {slip.explanation}
              </T>
            </View>
          ))}
        </View>
      </ToolPage>
    );
  }

  const answer = q.options[q.answer];
  const lines = answer.split('\n').length;
  // Two by two when the answers are short; under one another when they are not.
  const wide = q.options.some((o) => o.includes('\n') || o.length > 12);
  const option = (text: string, i: number) => {
    const isAnswer = picked !== null && i === q.answer;
    const chosen = picked === i;
    return (
      <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('tl.code.pr.option', { letter: LETTERS[i], text })} accessibilityState={{ disabled: picked !== null, selected: chosen }} disabled={picked !== null} onPress={() => choose(i)} style={{ width: wide ? '100%' : '48%', flexGrow: 1 }}>
        {({ pressed }) => (
          <View style={{ minHeight: 60, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', marginBottom: 4, top: pressed ? 4 : 0, backgroundColor: isAnswer ? c.okBg : chosen ? c.noBg : p.card, boxShadow: pressed ? undefined : `0 4px 0 0 ${isAnswer ? c.okLip : chosen ? c.noLip : soft().lip}` }}>
            <Mono size={wide ? 15 : 20} center color={isAnswer ? c.ok : chosen ? c.no : p.text}>
              {text}
            </Mono>
          </View>
        )}
      </Pressable>
    );
  };
  return (
    <View style={{ flex: 1 }}>
      <ToolPage
        title={t('tl.code.pr.title')}
        fallback="/study-tools/code-challenges"
        scrollRef={scroller}
        right={
          <View accessible accessibilityLabel={t('tl.code.pr.score', { n: index + 1, total: round.length })} style={{ minWidth: 46, alignItems: 'center' }}>
            <T size={15} lh={20} w="900" maxFontSizeMultiplier={1.15}>
              {`${index + 1}/${round.length}`}
            </T>
          </View>
        }
      >
        <Reveal key={q.id}>
          {q.data ? (
            <View style={{ marginBottom: 14 }}>
              <CodeCard code={q.data} grammar="sql" language="sql" name={t('tl.code.tk.data')} size={13} rowHeight={22} maxRows={8} />
            </View>
          ) : null}
          <CodeCard code={q.code} grammar={grammarFor(q.language, mainFile(q.language))} language={q.language} name={mainFile(q.language)} size={16} rowHeight={q.code.split('\n').length > 6 ? 28 : 34} />
          {q.setup ? (
            <Row gap={10} wrap style={{ marginTop: 14 }}>
              <T size={15} lh={21} w="700" color={p.sub}>
                {t('tl.code.pr.runsFirst')}
              </T>
              <Mono size={16}>{q.setup}</Mono>
            </Row>
          ) : null}
          {AUTHORED.has(q.id) ? null : (
            <T size={18} lh={25} w="900" style={{ marginTop: 14 }}>
              {q.prompt}
            </T>
          )}

          <View onLayout={(e) => (answerAt.current = e.nativeEvent.layout.y)} style={{ marginTop: 16, minHeight: 102, borderRadius: 20, overflow: 'hidden', backgroundColor: EDITOR_BG }}>
            <View accessible accessibilityLabel={picked === null ? t('tl.code.pr.hidden') : `${t(q.language === 'sql' ? 'tl.code.pr.returns' : 'tl.code.pr.prints')}: ${answer}`} style={{ paddingVertical: 14, paddingHorizontal: 18 }}>
              <T size={15} lh={20} w="800" color="#cfcbf5">
                {t(q.language === 'sql' ? 'tl.code.pr.returns' : 'tl.code.pr.prints')}
              </T>
              <Mono size={lines > 1 ? 18 : answer.length > 16 ? 20 : 30} color="#4ade80">
                {answer}
              </Mono>
            </View>
            <Shutter open={picked !== null} />
          </View>

          <Row wrap gap={12} style={{ marginTop: 20 }}>
            {q.options.map(option)}
          </Row>
        </Reveal>
        {picked !== null ? <View style={{ height: sheet }} /> : null}
      </ToolPage>

      {picked !== null ? (
        <WinSheet key={q.id} lost={!right} picture={!q.slice || !right} title={t(right ? 'tl.code.pr.right' : 'tl.code.pr.wrong')} xp={gain} label={t(index + 1 >= round.length ? 'tl.code.pr.results' : 'tl.code.pr.next')} onPress={next} onHeight={setSheet}>
          {q.slice ? <SliceBoxes slice={q.slice} /> : null}
          <T size={16} lh={23} w="700" color={right ? c.ok : c.no}>
            {q.explanation}
            {right ? '' : ` ${t('tl.code.pr.comesBack')}`}
          </T>
        </WinSheet>
      ) : null}
    </View>
  );
}
