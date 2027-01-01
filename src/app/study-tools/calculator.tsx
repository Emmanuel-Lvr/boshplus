import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useCopy, useToolUsed } from '@/components/studytools/parts';
import { Key, TurnKey, type KeyDef, type KeyTone } from '@/components/tools/Keys';
import { PAPER, PaperRoll, RollLine } from '@/components/tools/PaperRoll';
import { Drop, Quiet, ToolPage, ToolSeg, useNum } from '@/components/tools/ToolKit';
import { useT, type StringKey } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useSettingsStore } from '@/store/settings';
import { currentValue, initialCalcState, insertValue, missingClosers, pressKey, preview, shownResult, type CalcKey, type CalcState } from '@/studytools/calculator/engine';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { expressionText, formatNumber, groupDigits } from '@/studytools/math/format';
import { writtenSum } from '@/studytools/math/local';
import { sumProblem } from '@/studytools/math/problem';
import { useStudyToolsStore } from '@/studytools/store';

const txt = (text: string): CalcKey => ({ type: 'text', text });
const k = (label: string, key: CalcKey, tone: KeyTone, say?: StringKey): KeyDef => ({ label, key, tone, say });
const digit = (d: string): KeyDef => k(d, txt(d), 'number');
const fn = (label: string, token: string, say?: StringKey): KeyDef => k(label, txt(token), 'soft', say);
const two = (label: string, token: string, say: StringKey, f?: string): KeyDef => ({ ...k(label, txt(token), 'violet', say), f, second: true });

/** The main pad: AC ⌫ ± ÷ on top, the digits, and 0 . EXP = along the bottom. */
const MAIN: KeyDef[][] = [
  [k('AC', { type: 'clear' }, 'clear', 'tl.key.ac'), { ...k('⌫', { type: 'delete' }, 'quiet', 'tl.key.del'), long: { type: 'clear' } }, k('±', { type: 'sign' }, 'quiet', 'tl.key.sign'), k('÷', txt('÷'), 'sign', 'tl.key.div')],
  [digit('7'), digit('8'), digit('9'), k('×', txt('×'), 'sign', 'tl.key.mul')],
  [digit('4'), digit('5'), digit('6'), k('−', txt('−'), 'sign', 'tl.key.sub')],
  [digit('1'), digit('2'), digit('3'), k('+', txt('+'), 'sign', 'tl.key.add')],
  [digit('0'), k('.', txt('.'), 'number', 'tl.key.point'), k('EXP', txt('×10^('), 'quiet', 'tl.key.exp'), k('=', { type: 'equals' }, 'equals', 'tl.key.eq')],
];

/** Basic has no scientific rows, so the brackets, percent and root get a row of their own. */
const BASIC_EXTRA: KeyDef[] = [fn('(', '(', 'tl.key.open'), fn(')', ')', 'tl.key.close'), fn('%', '%', 'tl.key.percent'), fn('√', '√(', 'tl.key.sqrt')];

/** The scientific keys. A key with two faces turns over on "2nd", and goes back to its first face once used. */
const SCIENTIFIC: [front: KeyDef, back?: KeyDef][][] = [
  [[fn('2nd', '', 'tl.key.second')], [fn('sin', 'sin('), two('sin⁻¹', 'sin⁻¹(', 'tl.key.inv', 'sin')], [fn('cos', 'cos('), two('cos⁻¹', 'cos⁻¹(', 'tl.key.inv', 'cos')], [fn('tan', 'tan('), two('tan⁻¹', 'tan⁻¹(', 'tl.key.inv', 'tan')], [fn('log', 'log(', 'tl.key.log'), two('log₂', 'log2(', 'tl.key.log2')]],
  [[fn('ln', 'ln(', 'tl.key.ln'), two('logₐ', 'logb(', 'tl.key.loga')], [fn('√', '√(', 'tl.key.sqrt'), two('10ˣ', '10^(', 'tl.key.tenx')], [fn('x²', '²', 'tl.key.sq'), two('sinh', 'sinh(', 'tl.key.sinh')], [fn('xʸ', '^', 'tl.key.pow'), two('cosh', 'cosh(', 'tl.key.cosh')], [fn('(', '(', 'tl.key.open')]],
  [[fn(')', ')', 'tl.key.close')], [fn('π', 'π', 'tl.key.pi')], [fn('e', 'e', 'tl.key.e')], [fn('1/x', '^(−1)', 'tl.key.inverse'), two('eˣ', 'e^(', 'tl.key.ex')], [fn('%', '%', 'tl.key.percent'), two('tanh', 'tanh(', 'tl.key.tanh')]],
  [[fn('x³', '³', 'tl.key.cube')], [fn('ⁿ√', 'root(', 'tl.key.root')], [fn('n!', '!', 'tl.key.fact')], [fn('|x|', 'abs(', 'tl.key.abs'), two('mod', 'mod(', 'tl.key.mod')], [fn(',', ',', 'tl.key.comma')]],
];

type MemoryOp = 'clear' | 'recall' | 'add' | 'subtract';
const NONE: CalcKey = { type: 'clear' };
const MEMORY: { op?: MemoryOp; def: KeyDef }[] = [
  { op: 'clear', def: k('MC', NONE, 'quiet', 'tl.key.mc') },
  { op: 'recall', def: k('MR', NONE, 'quiet', 'tl.key.mr') },
  { op: 'add', def: k('M+', NONE, 'quiet', 'tl.key.mplus') },
  { op: 'subtract', def: k('M−', NONE, 'quiet', 'tl.key.mminus') },
  { def: k('ANS', { type: 'ans' }, 'quiet', 'tl.key.ans') },
];

/** The blinking line where the next key goes. */
function Caret() {
  const calm = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (!calm) v.value = withRepeat(withSequence(withTiming(1, { duration: 550 }), withTiming(0, { duration: 60 }), withTiming(0, { duration: 380 }), withTiming(1, { duration: 60 })), -1, false);
  }, [calm, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={[{ width: 2, height: 24, marginHorizontal: 1, borderRadius: 1, backgroundColor: '#7c4dff' }, anim]} />;
}

/** "+2 XP" floating up from the paper when a sum paid. */
function XpFloat() {
  const calm = useReducedMotion();
  const gain = useLabStore((s) => s.lastGain);
  const [start] = useState(gain?.id);
  const fresh = gain && gain.id !== start ? gain : null;
  const v = useSharedValue(1);
  const id = fresh?.id;
  useEffect(() => {
    if (id === undefined) return;
    v.value = 0;
    v.value = withDelay(500, withTiming(1, { duration: 1700, easing: Easing.linear }));
  }, [id, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value <= 0 || v.value >= 1 ? 0 : v.value < 0.2 ? v.value * 5 : v.value > 0.7 ? (1 - v.value) / 0.3 : 1, transform: [{ translateY: v.value < 0.2 ? 16 - 80 * v.value : v.value > 0.7 ? -90 * (v.value - 0.7) : 0 }] }));
  if (!fresh || calm) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 26, bottom: 44, minHeight: 28, paddingHorizontal: 11, borderRadius: 14, justifyContent: 'center', backgroundColor: '#FFC93C' }, anim]}>
      <T size={15} lh={20} w="900" color="#3f2f00">
        {`+${fresh.xp} XP`}
      </T>
    </Animated.View>
  );
}

export default function CalculatorScreen() {
  useToolUsed('calculator');
  // Opened from the search: start with that sum, already worked out. Opened from the roll (`again`): with that sum, ready to change.
  const params = useLocalSearchParams<{ expr?: string; again?: string }>();
  return <Calculator key={params.again ?? ''} expr={params.expr ?? ''} again={!!params.again} />;
}

function Calculator({ expr: opened, again }: { expr: string; again: boolean }) {
  const router = useRouter();
  const t = useT();
  const num = useNum();
  const p = kp();
  const language = useSettingsStore((s) => s.language);
  const french = language === 'fr';
  const angle = useStudyToolsStore((s) => s.calcAngle);
  const setAngle = useStudyToolsStore((s) => s.setCalcAngle);
  const mode = useStudyToolsStore((s) => s.calcMode);
  const setMode = useStudyToolsStore((s) => s.setCalcMode);
  const memory = useStudyToolsStore((s) => s.calcMemory);
  const setMemory = useStudyToolsStore((s) => s.setCalcMemory);
  const history = useStudyToolsStore((s) => s.history);
  const addHistory = useStudyToolsStore((s) => s.addHistory);
  const { height: windowHeight } = useWindowDimensions();
  const ctx = useMemo(() => ({ angle }), [angle]);

  const [state, setState] = useState<CalcState>(() => {
    const expr = opened.slice(0, 120).replace(/\s+/g, '').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
    if (expr === '') return initialCalcState;
    const typed = { ...initialCalcState, expression: expr, cursor: expr.length };
    return again ? typed : pressKey(typed, { type: 'equals' }, { angle });
  });
  const [second, setSecond] = useState(false);
  const [fractions, setFractions] = useState(false);
  const line = useRef<ScrollViewInstance>(null);
  const { copied, copy } = useCopy();

  const press = (key: CalcKey, once = false) => {
    if (key.type === 'move') haptic.select();
    else haptic.tap();
    if (key.type === 'text' && key.text === '') {
      setSecond((v) => !v);
      return;
    }
    const next = pressKey(state, key, ctx);
    setState(next);
    // Kept here, not inside the state update, so it happens once per press.
    if (key.type === 'equals') {
      if (next.error) haptic.warning();
      else if (next.justEvaluated && next.answer !== null) {
        addHistory(next.expression, next.answer);
        recordLab('calc', `${next.expression}=${next.answer}`);
      }
    }
    if (once) setSecond(false);
  };

  /** M+ and M− add to or take from the memory the number on screen; MR types it in; MC empties it. */
  const memoryKey = (op: MemoryOp) => {
    haptic.tap();
    if (op === 'clear') return setMemory(0);
    if (op === 'recall') {
      if (memory !== 0) setState((st) => insertValue(st, expressionText(memory)));
      return;
    }
    const value = currentValue(state, ctx);
    if (value === null) return;
    setMemory(op === 'add' ? memory + value : memory - value);
  };

  const live = preview(state, ctx);
  const done = state.justEvaluated && state.answer !== null && !state.error ? shownResult(state.answer) : null;
  const soFar = !done && !state.error && live !== null ? shownResult(live) : null;
  const pick = (r: { text: string; fraction: string | null }) => (fractions && r.fraction ? r.fraction : num(groupDigits(r.text)));
  // "≈" when the number drawn is a rounded one, "=" when it is exact.
  const rounded = done !== null && state.answer !== null && !(fractions && done.fraction) && Number(done.text) !== state.answer;
  const problem = state.error ? sumProblem(state.error, t) : null;

  const scientific = mode === 'scientific';
  // The sums before the one on the bottom line, oldest first.
  const before = scientific ? [] : history.slice(state.justEvaluated ? 1 : 0).slice(0, 2).reverse();
  // Keys grow with the phone, so a tall screen is used instead of left empty; on a short one the page scrolls.
  const keyHeight = scientific ? 44 : Math.max(48, Math.min(58, Math.floor((windowHeight - 570) / MAIN.length)));
  const gap = scientific ? 4 : 5;
  const written = (expr: string) => writtenSum(expr, language);
  const left = state.expression.slice(0, state.cursor);
  const right = state.expression.slice(state.cursor);
  const exprSize = scientific ? 19 : 23;
  const canLeft = state.expression !== '' && (state.cursor > 0 || state.justEvaluated);
  const canRight = state.expression !== '' && !state.justEvaluated && state.cursor < state.expression.length;

  const arrow = (icon: string, label: string, direction: -1 | 1, on: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !on }} disabled={!on} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} onPress={() => press({ type: 'move', direction })} style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0 }}>
      <Ms name={icon} size={24} color="#4a2bd1" />
    </Pressable>
  );

  return (
    <ToolPage
      title={t('tl.tool.calculator')}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(angle === 'deg' ? 'tl.calc.deg' : 'tl.calc.rad')}
          onPress={() => {
            haptic.select();
            setAngle(angle === 'deg' ? 'rad' : 'deg');
          }}
          style={{ minWidth: 52, height: 44, borderRadius: 22, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card, marginBottom: 3, boxShadow: `0 3px 0 0 ${soft().lip}` }}
        >
          <T size={14} lh={19} w="900" color={soft().ink} maxFontSizeMultiplier={1.1}>
            {angle === 'deg' ? 'DEG' : 'RAD'}
          </T>
        </Pressable>
      }
    >
      <View>
        <PaperRoll height={scientific ? 104 : 206} feed={before.map((h) => h.id).join()}>
          {before.map((h) => (
            <RollLine key={h.id} sum={written(h.expression)} answer={num(groupDigits(formatNumber(h.result)))} />
          ))}
          <View style={{ height: scientific ? 74 : 104, paddingTop: scientific ? 2 : 10 }}>
            <Row gap={2}>
              {arrow('chevron_left', t('tl.calc.left'), -1, canLeft)}
              <ScrollView
                ref={line}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center' }}
                onContentSizeChange={() => state.cursor >= state.expression.length && line.current?.scrollToEnd({ animated: false })}
                accessible
                accessibilityLabel={state.expression ? t('tl.calc.expr', { sum: written(state.expression) }) : t('tl.calc.empty')}
                style={{ flex: 1, minHeight: 30 }}
              >
                <T size={exprSize} lh={30} w="800" color={PAPER.ink} maxFontSizeMultiplier={1.1}>
                  {written(left)}
                </T>
                {state.justEvaluated ? null : <Caret />}
                <T size={exprSize} lh={30} w="800" color={PAPER.ink} maxFontSizeMultiplier={1.1}>
                  {written(right)}
                  {/* Brackets still open, drawn faintly: "=" closes them. */}
                  {!state.justEvaluated && missingClosers(state.expression) > 0 ? <T size={exprSize} lh={30} w="800" color="#b9b3d6">{')'.repeat(missingClosers(state.expression))}</T> : null}
                </T>
              </ScrollView>
              {arrow('chevron_right', t('tl.calc.right'), 1, canRight)}
            </Row>
            {problem ? (
              <View accessible accessibilityRole="alert" accessibilityLabel={`${problem.title} ${problem.hint}`} style={{ alignItems: 'flex-end' }}>
                <T size={scientific ? 17 : 19} lh={24} w="900" color={PAPER.no} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>
                  {problem.title}
                </T>
                <T size={15} lh={20} w="700" color={PAPER.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>
                  {problem.hint}
                </T>
              </View>
            ) : done ? (
              <Row gap={8} between>
                <Pressable accessibilityRole="button" accessibilityLabel={copied ? t('tl.copied') : t('tl.copyResult')} hitSlop={8} onPress={() => copy(num(done.text))} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                  <Ms name={copied ? 'check' : 'content_copy'} size={20} color={copied ? PAPER.ok : '#4a2bd1'} />
                </Pressable>
                <Drop at={`${state.expression}${state.answer}`} style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('tl.calc.result', { n: pick(done) })} accessibilityLiveRegion="polite" onPress={() => copy(num(done.text))}>
                    <T size={scientific ? 38 : 50} lh={scientific ? 44 : 58} w="900" color={PAPER.ok} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.35} maxFontSizeMultiplier={1}>
                      {`${rounded ? '≈' : '='} ${pick(done)}`}
                    </T>
                  </Pressable>
                </Drop>
              </Row>
            ) : soFar ? (
              <T size={22} lh={30} w="800" color={PAPER.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1.1} accessibilityLabel={t('tl.calc.soFar', { n: pick(soFar) })} style={{ textAlign: 'right' }}>
                {pick(soFar)}
              </T>
            ) : null}
          </View>
        </PaperRoll>
        <XpFloat />
      </View>

      <Col gap={12} style={{ marginTop: 6 }}>
        <ToolSeg
          label={t('tl.calc.mode')}
          value={mode}
          onChange={setMode}
          items={[
            { key: 'basic', label: t('tl.calc.basic') },
            { key: 'scientific', label: t('tl.calc.scientific') },
          ]}
        />
        {scientific ? (
          <Col gap={3}>
            {SCIENTIFIC.map((row, r) => (
              <Row key={r} gap={7}>
                {row.map(([front, back], i) =>
                  back ? (
                    <TurnKey key={front.label} front={front} back={back} over={second} index={r + i} height={44} size={17} onPress={(def) => press(def.key, def.second)} />
                  ) : (
                    <Key key={front.label} def={front.label === ',' && french ? { ...front, label: ';' } : front} height={44} size={17} on={front.label === '2nd' ? second : undefined} onPress={() => press(front.key)} />
                  ),
                )}
              </Row>
            ))}
            <Row gap={7}>
              {MEMORY.map(({ op, def }) => (
                <Key key={def.label} def={def} height={44} size={15} dim={(op === 'clear' || op === 'recall') && memory === 0} onPress={() => (op ? memoryKey(op) : press(def.key))} />
              ))}
              <Key
                def={k('a/b', NONE, 'quiet', 'tl.key.frac')}
                height={44}
                size={15}
                on={fractions}
                onPress={() => {
                  haptic.select();
                  setFractions((v) => !v);
                }}
              />
            </Row>
          </Col>
        ) : (
          <Row gap={9}>
            {BASIC_EXTRA.map((def) => (
              <Key key={def.label} def={def} height={46} size={20} onPress={() => press(def.key)} />
            ))}
          </Row>
        )}

        <Col gap={gap}>
          {MAIN.map((row, i) => (
            <Row key={i} gap={scientific ? 7 : 9}>
              {row.map((def) => (
                <Key
                  key={def.label}
                  def={def.label === '.' && french ? { ...def, label: ',' } : def}
                  height={keyHeight}
                  size={def.label === 'EXP' || def.label === 'AC' ? 18 : 24}
                  onPress={() => press(def.key)}
                  onLong={
                    def.long
                      ? () => {
                          haptic.warning();
                          press(def.long as CalcKey);
                        }
                      : undefined
                  }
                />
              ))}
            </Row>
          ))}
        </Col>

        <Row between gap={8} style={{ flexWrap: 'wrap' }}>
          <Quiet label={t('tl.calc.all')} icon="chevron_right" onPress={() => router.push('/study-tools/sums')} />
          {done ? <Quiet label={t('tl.calc.ask')} onPress={() => openTutorWith(t('tl.calc.askSum', { sum: state.expression, answer: num(done.text) }))} /> : null}
        </Row>
      </Col>
    </ToolPage>
  );
}
