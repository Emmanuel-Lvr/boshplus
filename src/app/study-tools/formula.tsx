import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { images } from '@/assets';
import { Btn, Col, Grid, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { RoundBtn, SoftCard } from '@/components/kit/SoftParts';
import { TickDot } from '@/components/library/Booklet';
import { useCopy, useToolUsed } from '@/components/studytools/parts';
import { LETTER_COLOURS, MathInk } from '@/components/tools/MathInk';
import { Head, OllieSays, Quiet, SlideIn, ToolPage } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import type { Formula } from '@/studytools/formulas/types';
import { toPlainText } from '@/studytools/formulas/markup';
import { equationLines, NUMBER, numbersIn, symbolKey, symbolsOf } from '@/studytools/formulas/symbols';
import { recordLab } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { formulasIn } from '@/studytools/words';

const HALF_TURN = 260;
const STEP_MS = 950;

/** A picture-free stamp for the answer: it lands turned and large, then sits straight. */
function Stamp({ children }: { children: React.ReactNode }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) v.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.back(1.6)) });
  }, [calm, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 3), transform: [{ scale: 1.7 - 0.7 * v.value }, { rotate: `${(1 - v.value) * -7}deg` }] }));
  return <Animated.View style={anim}>{children}</Animated.View>;
}

export default function FormulaScreen() {
  useToolUsed('formulas');
  const router = useRouter();
  const t = useT();
  const lang = useSettingsStore((x) => x.language);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const formula = formulasIn(lang).find((f) => f.id === id);
  if (!formula) {
    return (
      <ToolPage title={t('tl.form.one')} fallback="/study-tools/formulas" footer={<Btn label={t('tl.form.openBox')} tone="violet" onPress={() => router.replace('/study-tools/formulas')} />}>
        <OllieSays picture={images.thinking} text={t('tl.form.missing')} />
      </ToolPage>
    );
  }
  // A new card is a new page: it starts on its front.
  return <FormulaCard key={formula.id} id={formula.id} />;
}

/** The colour of each letter in the formula, in the order its parts are listed. */
function coloursOf(formula: Formula): Record<string, string> {
  const map: Record<string, string> = {};
  formula.variables.flatMap((v) => symbolsOf(v.symbol)).forEach((x, i) => (map[symbolKey(x)] ??= LETTER_COLOURS[i % LETTER_COLOURS.length]));
  return map;
}

function FormulaCard({ id }: { id: string }) {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const calm = useReducedMotion();
  const lang = useSettingsStore((x) => x.language);
  const all = formulasIn(lang);
  const formula = all.find((f) => f.id === id)!;
  const kept = useStudyToolsStore((x) => x.favoriteFormulas.includes(id));
  const toggle = useStudyToolsStore((x) => x.toggleFavoriteFormula);
  const markViewed = useStudyToolsStore((x) => x.markFormulaViewed);
  const { copied, copy } = useCopy();
  useEffect(() => {
    markViewed(id);
    recordLab('formula', id, id);
  }, [id, markViewed]);

  const colours = coloursOf(formula);
  const lines = equationLines(formula.equation);
  const longest = Math.max(...lines.map((l) => toPlainText(l).length));
  const size = longest <= 7 ? 54 : longest <= 12 ? 40 : longest <= 20 ? 30 : longest <= 30 ? 24 : 21;

  /* The back of the card: the example, one thing at a time. */
  const example = formula.example;
  const sum = numbersIn(formula);
  const written = example ? (sum ? example.steps.slice(0, -1) : example.steps) : [];
  const total = written.length + (sum?.values.length ?? 0) + 1;
  const [back, setBack] = useState(false);
  const [step, setStep] = useState(0);
  const turn = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!back || step >= total) return;
    const next = setTimeout(
      () => {
        setStep((n) => n + 1);
        if (step + 1 === total) {
          haptic.success();
          playEvent('task.check');
        } else haptic.select();
      },
      step === 0 ? STEP_MS + 500 : STEP_MS,
    );
    return () => clearTimeout(next);
  }, [back, step, total]);
  const flip = () => {
    haptic.tap();
    const show = () => {
      setBack((b) => !b);
      setStep(back ? 0 : calm ? total : 0);
    };
    if (calm) return show();
    clearTimeout(timer.current);
    // Turned to its edge, the face is changed, then turned the rest of the way.
    turn.value = withTiming(back ? -90 : 90, { duration: HALF_TURN, easing: Easing.in(Easing.quad) });
    timer.current = setTimeout(() => {
      show();
      turn.value = back ? 90 : -90;
      turn.value = withTiming(0, { duration: HALF_TURN + 80, easing: Easing.out(Easing.quad) });
    }, HALF_TURN);
  };
  const face = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateY: `${turn.value}deg` }] }));

  const plain = lines.map(toPlainText).join('   ');
  const mates = all.filter((f) => f.subject === formula.subject);
  const at = mates.findIndex((f) => f.id === id);
  const go = (to: number) => router.replace({ pathname: '/study-tools/formula', params: { id: mates[to].id } });
  const landed = (i: number) => step > written.length + i;
  const paper = { borderRadius: 24, padding: 20, gap: 14, backgroundColor: '#ffffff', boxShadow: '0 5px 0 0 #cbbdf6', marginBottom: 5 } as const;

  /** The question, each number in the colour of the letter it goes to. */
  const problem = () => {
    const text = example!.problem;
    if (!sum) return text;
    const bits: React.ReactNode[] = [];
    let from = 0;
    for (const m of text.matchAll(NUMBER)) {
      const i = sum.values.findIndex((v) => v.value === m[0]);
      if (i < 0) continue;
      bits.push(text.slice(from, m.index));
      bits.push(
        <T key={m.index} size={18} lh={27} w="900" color={colours[sum.values[i].key]} style={step === written.length + i + 1 ? { backgroundColor: '#ffe08a' } : undefined}>
          {m[0]}
        </T>,
      );
      from = m.index + m[0].length;
    }
    return [...bits, text.slice(from)];
  };

  return (
    <ToolPage
      title={t('tl.form.one')}
      fallback="/study-tools/formulas"
      right={
        <RoundBtn
          icon="push_pin"
          on={kept}
          label={t(kept ? 'tl.form.unkeep' : 'tl.form.keep')}
          onPress={() => {
            haptic.select();
            toggle(id);
          }}
        />
      }
      footer={
        <>
          {example ? <Btn label={t(back ? 'tl.form.turnBack' : 'tl.form.showMe')} tone="gold" onPress={flip} /> : null}
          <Quiet
            label={t('tl.askOllie')}
            onPress={() => openTutorWith(back && example ? t('tl.form.askExample', { name: formula.name, f: plain, problem: example.problem }) : t('tl.form.ask', { name: formula.name, f: plain }))}
          />
        </>
      }
    >
      <Col gap={18}>
        <Animated.View style={face}>
          {back && example ? (
            <View style={paper}>
              <View>
                <T size={15} lh={20} w="800" color="#4b4b66">
                  {t('tl.form.example')}
                </T>
                <T size={18} lh={27} w="700" color="#191930">
                  {problem()}
                </T>
              </View>
              {written.slice(0, step).map((x, i) => (
                <SlideIn key={i}>
                  <Row gap={10} style={{ padding: 12, borderRadius: 14, backgroundColor: '#f3efff' }}>
                    <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c4dff' }}>
                      <T size={15} lh={20} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
                        {i + 1}
                      </T>
                    </View>
                    <T size={17} lh={24} w="800" color="#191930" style={{ flex: 1 }}>
                      {x}
                    </T>
                  </Row>
                </SlideIn>
              ))}
              {sum && step >= written.length ? (
                <View accessible accessibilityLabel={example.steps.at(-1)} style={{ minHeight: 120, borderRadius: 18, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: '#f3efff' }}>
                  <MathInk center size={32} markup={`${sum.left.replace(/_(\w+)/g, '_{$1}')} = ${sum.right}`} colours={colours} slots={Object.fromEntries(sum.values.map((v, i) => [v.key, { value: v.value, on: landed(i) }]))} />
                </View>
              ) : null}
              {step >= total ? (
                <Stamp>
                  <View accessibilityLiveRegion="polite" style={{ minHeight: 60, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#dcf7e6' }}>
                    <T size={example.answer.length > 22 ? 19 : 26} lh={example.answer.length > 22 ? 26 : 34} w="900" center color="#0c5f2c">
                      {example.answer}
                    </T>
                  </View>
                </Stamp>
              ) : (
                <View style={{ minHeight: 60 }} />
              )}
            </View>
          ) : (
            <View style={paper}>
              <View>
                <T size={15} lh={20} w="800" color="#4b4b66">
                  {formula.topic}
                </T>
                <T size={24} lh={30} w="900" color="#191930">
                  {formula.name}
                </T>
              </View>
              <View accessible accessibilityLabel={t('tl.form.a11y', { f: plain })} style={{ minHeight: 112, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 10, gap: 8, justifyContent: 'center', backgroundColor: '#f3efff' }}>
                {lines.map((l) => (
                  <MathInk key={l} center markup={l} size={size} colours={colours} />
                ))}
              </View>
              <View style={{ gap: 9 }}>
                {formula.variables.map((v) => (
                  <Row key={v.symbol} gap={12} style={{ minHeight: 44 }}>
                    <Row gap={4} wrap style={{ maxWidth: '45%' }}>
                      {symbolsOf(v.symbol).map((x) => (
                        <View key={x} style={{ minWidth: 38, minHeight: 38, paddingHorizontal: 7, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colours[symbolKey(x)] }}>
                          <MathInk fixed markup={x} size={x.length > 4 ? 15 : 19} color="#ffffff" />
                        </View>
                      ))}
                    </Row>
                    <T size={16} lh={22} w="800" color="#191930" style={{ flex: 1 }}>
                      {v.meaning}
                    </T>
                    {v.unit ? <MathInk fixed markup={v.unit} size={15} color="#4b4b66" /> : null}
                  </Row>
                ))}
              </View>
            </View>
          )}
        </Animated.View>

        <OllieSays picture={images.tutorAvatar} text={formula.explanation} />

        {formula.conditions ? (
          <Col gap={8}>
            <Head title={t('tl.form.when')} />
            <SoftCard style={{ gap: 10 }}>
              {formula.conditions
                .split(/(?<=\.)\s+/)
                .filter(Boolean)
                .map((x) => (
                  <Row key={x} gap={10} style={{ alignItems: 'flex-start' }}>
                    <TickDot size={22} color="#11803c" />
                    <T size={16} lh={22} w="700" style={{ flex: 1 }}>
                      {x}
                    </T>
                  </Row>
                ))}
            </SoftCard>
          </Col>
        ) : null}

        <Row gap={18} style={{ justifyContent: 'center' }}>
          <Quiet label={t(copied ? 'tl.copied' : 'tl.copy')} onPress={() => copy(`${formula.name}: ${plain}`)} />
          <Quiet label={t('tl.form.share')} onPress={() => Share.share({ message: `${formula.name}: ${plain}\n${formula.explanation}\nBoshPlus` }).catch(() => {})} />
        </Row>
        <Grid cols={2}>
          <Btn sm tone={at <= 0 ? 'off' : 'lilac'} disabled={at <= 0} label={t('tl.form.prev')} accessibilityLabel={at > 0 ? `${t('tl.form.prev')}: ${mates[at - 1].name}` : t('tl.form.prev')} onPress={() => go(at - 1)} />
          <Btn sm tone={at >= mates.length - 1 ? 'off' : 'lilac'} disabled={at >= mates.length - 1} label={t('tl.form.next')} accessibilityLabel={at < mates.length - 1 ? `${t('tl.form.next')}: ${mates[at + 1].name}` : t('tl.form.next')} onPress={() => go(at + 1)} />
        </Grid>
        <T size={14} lh={19} w="700" center color={p.sub} style={{ borderTopColor: s.track }}>
          {t('tl.nOf', { n: at + 1, total: mates.length })}
        </T>
      </Col>
    </ToolPage>
  );
}
