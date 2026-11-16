import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { images } from '@/assets';
import { Col, IconBtn, K, KCard, LinkBtn, List, Ms, Note, Row, RowI, Sect, Seg, T, kp } from '@/components/kit';
import { ToolScreen, useCopy, usePressed, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { openTutorWith } from '@/lib/tutor-handoff';
import { currentValue, initialCalcState, insertValue, missingClosers, pressKey, preview, shownResult, type CalcKey, type CalcState } from '@/studytools/calculator/engine';
import { ACTION_XP, DAILY_ACTION_XP_CAP, dayFor } from '@/studytools/game/lab';
import { labStateOf, recordLab, useLabStore } from '@/studytools/game/store';
import { expressionText, formatNumber, groupDigits } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';

type KeyStyle = 'number' | 'operator' | 'function' | 'action' | 'equals' | 'memory' | 'ans' | 'clear' | 'utility';

interface KeyDef {
  label: string;
  /** Material Symbols name drawn instead of the label (the label is still what a screen reader hears). */
  icon?: string;
  key: CalcKey;
  style: KeyStyle;
  a11y?: string;
  /** What a long press does (Delete clears everything). */
  long?: CalcKey;
  /** A key that only exists on the 2nd layer: pressing it drops back to the first. */
  second?: boolean;
  /** A small tag on the key's corner ("+2 XP"). */
  badge?: string;
}

const text = (t: string): CalcKey => ({ type: 'text', text: t });
const k = (label: string, key: CalcKey, style: KeyStyle, a11y?: string, long?: CalcKey): KeyDef => ({ label, key, style, a11y, long, ...(label === '⌫' ? { icon: 'backspace' } : {}) });

/** The main pad, as in the design: AC ⌫ ± ÷ on top, the digits, and 0 . EXP = along the bottom. */
const MAIN: KeyDef[][] = [
  [k('AC', { type: 'clear' }, 'clear', 'All clear'), k('⌫', { type: 'delete' }, 'utility', 'Delete', { type: 'clear' }), k('±', { type: 'sign' }, 'utility', 'Change sign'), k('÷', text('÷'), 'operator', 'Divide')],
  [k('7', text('7'), 'number'), k('8', text('8'), 'number'), k('9', text('9'), 'number'), k('×', text('×'), 'operator', 'Multiply')],
  [k('4', text('4'), 'number'), k('5', text('5'), 'number'), k('6', text('6'), 'number'), k('−', text('−'), 'operator', 'Subtract')],
  [k('1', text('1'), 'number'), k('2', text('2'), 'number'), k('3', text('3'), 'number'), k('+', text('+'), 'operator', 'Add')],
  [k('0', text('0'), 'number'), k('.', text('.'), 'number', 'Decimal point'), k('EXP', text('×10^('), 'utility', 'Times ten to the power'), k('=', { type: 'equals' }, 'equals', 'Equals')],
];

/** Basic mode has no scientific rows, so the brackets and percent get a row of their own. */
const BASIC_EXTRA: KeyDef[] = [k('(', text('('), 'function', 'Open bracket'), k(')', text(')'), 'function', 'Close bracket'), k('%', text('%'), 'function', 'Percent'), k('√', text('√('), 'function', 'Square root')];

/**
 * The scientific keys: the design's three rows (2nd sin cos tan log / ln √ x² xʸ ( / ) π e 1/x %) and a fourth row of the keys
 * that would not fit. "2nd" swaps a second layer in (inverse trig, hyperbolic, other logarithms, 10ˣ, eˣ, mod); those keys drop
 * back to the first layer once used.
 */
function scientific(second: boolean): KeyDef[][] {
  const two = (label: string, token: string, a11y: string): KeyDef => ({ ...k(label, text(token), 'function', a11y), second: true });
  const f = (label: string, token: string, a11y: string): KeyDef => k(label, text(token), 'function', a11y);
  const trig = (name: 'sin' | 'cos' | 'tan') => (second ? two(`${name}⁻¹`, `${name}⁻¹(`, `Inverse ${name}`) : f(name, `${name}(`, name));
  const mainRows: KeyDef[][] = second
    ? [
        [k('2nd', { type: 'text', text: '' }, 'action', 'Second function'), trig('sin'), trig('cos'), trig('tan'), two('log₂', 'log2(', 'Logarithm base 2')],
        [two('logₐ', 'logb(', 'Logarithm to any base: logₐ(x, base)'), two('10ˣ', '10^(', 'Ten to the power'), two('sinh', 'sinh(', 'Hyperbolic sine'), two('cosh', 'cosh(', 'Hyperbolic cosine'), f('(', '(', 'Open bracket')],
        [f(')', ')', 'Close bracket'), f('π', 'π', 'Pi'), f('e', 'e', 'Euler number'), two('eˣ', 'e^(', 'E to the power'), two('tanh', 'tanh(', 'Hyperbolic tangent')],
        [f('x³', '³', 'Cubed'), f('ⁿ√', 'root(', 'Nth root'), f('n!', '!', 'Factorial'), two('mod', 'mod(', 'Remainder'), f(',', ',', 'Comma, for functions with two values')],
      ]
    : [
        [k('2nd', { type: 'text', text: '' }, 'action', 'Second function'), trig('sin'), trig('cos'), trig('tan'), f('log', 'log(', 'Logarithm base 10')],
        [f('ln', 'ln(', 'Natural logarithm'), f('√', '√(', 'Square root'), f('x²', '²', 'Squared'), f('xʸ', '^', 'Power'), f('(', '(', 'Open bracket')],
        [f(')', ')', 'Close bracket'), f('π', 'π', 'Pi'), f('e', 'e', 'Euler number'), f('1/x', '^(−1)', 'Reciprocal'), f('%', '%', 'Percent')],
        [f('x³', '³', 'Cubed'), f('ⁿ√', 'root(', 'Nth root'), f('n!', '!', 'Factorial'), f('|x|', 'abs(', 'Absolute value'), f(',', ',', 'Comma, for functions with two values')],
      ];
  return mainRows;
}

/** One key: a tinted tile on a solid lip of its own hue that the key sinks into when pressed. */
function KeyButton({ def, height, onPress, onLong, active, dim, radius = 12 }: { def: KeyDef; height: number; onPress: () => void; onLong?: () => void; active?: boolean; dim?: boolean; radius?: number }) {
  const { pressed, handlers } = usePressed();
  const p = kp();
  const palette: Record<KeyStyle, { bg: string; fg: string; edge: string; border?: string }> = {
    number: { bg: p.card, fg: p.text, edge: p.line, border: p.line },
    operator: { bg: p.tint, fg: p.onTint, edge: p.tintEdge, border: p.tintEdge },
    function: { bg: p.violetBg, fg: p.violetInk, edge: 'transparent' },
    action: { bg: active ? K.violet : p.violetBg, fg: active ? '#ffffff' : p.violetInk, edge: 'transparent' },
    equals: { bg: K.gold, fg: K.onXp, edge: '#E0A800', border: '#E0A800' },
    memory: { bg: p.track, fg: p.sub, edge: 'transparent' },
    ans: { bg: p.goldBg, fg: p.goldInk, edge: 'transparent' },
    clear: { bg: p.track, fg: K.rose, edge: p.line },
    utility: { bg: p.track, fg: p.text, edge: p.line },
  };
  const { bg, fg, edge, border } = palette[def.style];
  const lip = edge === 'transparent' ? 0 : 3;
  const label = def.label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={def.a11y ?? label}
      accessibilityHint={onLong ? 'Press and hold to clear everything' : undefined}
      accessibilityState={active !== undefined ? { selected: active } : undefined}
      onPress={onPress}
      onLongPress={onLong}
      delayLongPress={350}
      {...handlers}
      // A plain object, never a function: see `usePressed`. The transform is always an array.
      style={{
        flex: 1,
        height,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius,
        backgroundColor: bg,
        borderWidth: border ? 1.5 : 0,
        borderColor: border,
        opacity: dim ? 0.5 : pressed && lip === 0 ? 0.7 : 1,
        transform: [{ translateY: pressed && lip > 0 ? lip : 0 }],
        boxShadow: pressed || lip === 0 ? undefined : `0 ${lip}px 0 0 ${edge}`,
      }}
    >
      {def.icon ? (
        <Icon name={def.icon} size={22} color={fg} />
      ) : (
        // A fixed size by label length, not adjustsFontSizeToFit: on iOS that shrinks labels in a flex row to a speck.
        <T k="b" w={def.style === 'number' || def.style === 'operator' || def.style === 'equals' ? '900' : '800'} numberOfLines={1} maxFontSizeMultiplier={1.15} color={fg} size={def.style === 'equals' || def.style === 'number' || def.style === 'operator' ? 22 : label.length > 3 ? 13 : 14} lh={def.style === 'equals' || def.style === 'number' || def.style === 'operator' ? 26 : 18}>
          {label}
        </T>
      )}
      {def.badge ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: -4, right: -3, borderRadius: 9, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: K.xp }}>
          <T k="tag" w="900" allowFontScaling={false} size={9} lh={12} color={K.onXp} style={{ textTransform: 'none', letterSpacing: 0 }}>
            {def.badge}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function CalculatorScreen() {
  useToolUsed('calculator');
  const angle = useStudyToolsStore((s) => s.calcAngle);
  const setAngle = useStudyToolsStore((s) => s.setCalcAngle);
  const mode = useStudyToolsStore((s) => s.calcMode);
  const setMode = useStudyToolsStore((s) => s.setCalcMode);
  const memory = useStudyToolsStore((s) => s.calcMemory);
  const setMemory = useStudyToolsStore((s) => s.setCalcMemory);
  const history = useStudyToolsStore((s) => s.history);
  const addHistory = useStudyToolsStore((s) => s.addHistory);
  const clearHistory = useStudyToolsStore((s) => s.clearHistory);
  const labStore = useLabStore();
  const lab = labStateOf(labStore);
  const { height: windowHeight } = useWindowDimensions();

  // Opened from the toolbox's quick calculation: start with that sum, already worked out.
  const params = useLocalSearchParams<{ expr?: string }>();
  const [state, setState] = useState<CalcState>(() => {
    const expr = (params.expr ?? '').slice(0, 120).replace(/\s+/g, '').replace(/\*/g, '×').replace(/\//g, '÷');
    if (expr.trim() === '') return initialCalcState;
    return pressKey({ ...initialCalcState, expression: expr }, { type: 'equals' }, { angle });
  });
  const [inverse, setInverse] = useState(false);
  const [showFraction, setShowFraction] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const ctx = useMemo(() => ({ angle }), [angle]);
  const expressionScroll = useRef<ScrollViewInstance>(null);
  const { copied, copy } = useCopy();

  const press = (key: CalcKey, second = false) => {
    if (key.type === 'move') haptic.select();
    else haptic.tap();
    if (key.type === 'text' && key.text === '') {
      setInverse((v) => !v);
      return;
    }
    const next = pressKey(state, key, ctx);
    setState(next);
    // History is written here, not inside the state update, so it happens once per press.
    if (key.type === 'equals' && next.justEvaluated && next.answer !== null && !next.error) {
      addHistory(next.expression, next.answer);
      recordLab('calc', `${next.expression}=${next.answer}`);
    }
    if (second) setInverse(false);
  };

  /** M+ and M− add to or take from the memory the number on screen; MR types it in; MC empties it. */
  const memoryKey = (op: 'clear' | 'recall' | 'add' | 'subtract') => {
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
  const shown = state.justEvaluated && state.answer !== null ? shownResult(state.answer) : null;
  const liveShown = live !== null ? shownResult(live) : null;
  // While a number is being typed it is the number on the big line (as on any calculator), not a stale 0.
  const typing = state.expression.match(/\d+\.?\d*|\.\d+/g)?.at(-1);
  const resultText = shown?.text ?? (liveShown ? liveShown.text : (typing ?? ''));
  const fractionText = showFraction ? (shown?.fraction ?? liveShown?.fraction ?? null) : null;
  // "≈" when the number drawn is a rounded one, "=" when it is exact.
  const approximate = shown !== null && state.answer !== null && Number(shown.text) !== state.answer;

  const sciKeys = useMemo(() => scientific(inverse), [inverse]);
  const lastAnswer = history[0];
  const previousAnswer = history[1];

  const day = dayFor(lab, dayKey());
  const xpLeft = day.xp < DAILY_ACTION_XP_CAP;

  // Keys grow with the phone, so a tall screen is used instead of left empty; on a shorter phone the page scrolls rather than
  // squeezing the keys further.
  const compact = mode === 'scientific';
  const fixed = compact ? 690 : 560;
  // The design's keys are 48 to 52 pt tall; a tall phone gets the top of that range, a short one scrolls.
  const keyHeight = Math.max(50, Math.min(58, Math.floor((windowHeight - fixed) / MAIN.length)));

  const confirmClear = () =>
    Alert.alert('Clear history?', 'Your saved calculations will be deleted from this phone.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: clearHistory },
    ]);

  const memoryRow: { key: string; def: KeyDef; op?: 'clear' | 'recall' | 'add' | 'subtract' }[] = [
    { key: 'MC', op: 'clear', def: { label: 'MC', key: { type: 'clear' }, style: 'memory', a11y: 'Clear the memory' } },
    { key: 'MR', op: 'recall', def: { label: 'MR', key: { type: 'clear' }, style: 'memory', a11y: 'Recall the memory' } },
    { key: 'M+', op: 'add', def: { label: 'M+', key: { type: 'clear' }, style: 'memory', a11y: 'Add the number on screen to the memory' } },
    { key: 'M−', op: 'subtract', def: { label: 'M−', key: { type: 'clear' }, style: 'memory', a11y: 'Take the number on screen from the memory' } },
    { key: 'ANS', def: { label: 'ANS', key: { type: 'ans' }, style: 'ans', a11y: 'Previous answer' } },
  ];

  const visibleHistory = showHistory ? history.slice(0, 20) : history.slice(0, 3);

  const p = kp();
  const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
  const flipAngle = () => {
    haptic.select();
    setAngle(angle === 'deg' ? 'rad' : 'deg');
  };
  const ask = () => {
    haptic.tap();
    const sum = state.expression || lastAnswer?.expression;
    openTutorWith(sum ? `Explain, step by step, how to work out ${sum}${state.answer !== null && state.justEvaluated ? ` (the calculator says ${formatNumber(state.answer)})` : ''}. Show each step in the right order.` : 'Show me, step by step, how to work out a scientific calculator sum such as sin(30) + 2 × 4².');
  };
  const quick = (label: string, value: string, a11y: string, onPress: () => void, on?: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={on !== undefined ? { selected: on } : undefined} onPress={onPress} hitSlop={4} style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: on ? K.violet : 'rgba(255,255,255,0.08)' }}>
      <T k="tag" color={on ? '#fff' : '#9aa0c8'} numberOfLines={1} style={{ maxWidth: 150 }}>
        {label}
        {value ? <T k="tag" color="#ffffff">{` ${value}`}</T> : null}
      </T>
    </Pressable>
  );

  return (
    <ToolScreen
      title="Scientific Calculator"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel={`Angle mode: ${angle === 'deg' ? 'degrees' : 'radians'}. Tap to change.`} onPress={flipAngle} style={{ height: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: p.line, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}`, justifyContent: 'center', marginRight: 6 }}>
          <T k="lbl" size={14}>
            {angle === 'deg' ? 'DEG' : 'RAD'}
          </T>
        </Pressable>
      }
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Seg
          items={[
            { key: 'basic' as const, label: 'Basic' },
            { key: 'scientific' as const, label: 'Scientific' },
          ]}
          value={mode}
          onChange={setMode}
          accessibilityLabel="Mode"
        />

        <View style={{ backgroundColor: K.ink, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, gap: 6, boxShadow: '0 4px 0 0 #000' }}>
          <Row gap={6} between>
            <Row gap={6} wrap f1>
              {[lastAnswer, previousAnswer].map((h, i) =>
                h
                  ? quick(i === 0 ? 'ANS' : 'PREV', groupDigits(formatNumber(h.result)), `Recent answer ${formatNumber(h.result)}, from ${h.expression}. Tap to use it.`, () => {
                      haptic.tap();
                      setState((st) => insertValue(st, expressionText(h.result)));
                    })
                  : null,
              )}
              {memory !== 0 ? (
                <View accessible accessibilityLabel={`Memory holds ${formatNumber(memory)}`}>
                  <T k="tag" color={K.gold}>
                    M
                  </T>
                </View>
              ) : null}
            </Row>
            {quick(
              'a/b',
              '',
              'Show answers as fractions',
              () => {
                haptic.select();
                setShowFraction((v) => !v);
              },
              showFraction,
            )}
          </Row>

          <Row gap={2}>
            <IconBtn icon="chevron_left" label="Move the cursor left" color="#9aa0c8" size={22} disabled={state.expression === '' || (state.cursor === 0 && !state.justEvaluated)} onPress={() => press({ type: 'move', direction: -1 })} />
            <ScrollView
              ref={expressionScroll}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center' }}
              onContentSizeChange={() => state.cursor >= state.expression.length && expressionScroll.current?.scrollToEnd({ animated: false })}
              accessibilityLabel={`Expression: ${state.expression || 'empty'}`}
              style={{ flex: 1, minHeight: 30 }}
            >
              {state.expression === '' ? (
                <T k="b" color="#6b7199">
                  Type a calculation
                </T>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <T numberOfLines={1} color="#c9ceff" style={{ fontFamily: mono, fontWeight: '700', fontSize: 16, lineHeight: 22 }}>
                    {state.expression.slice(0, state.cursor)}
                  </T>
                  {/* The caret: where the next key goes. Hidden while an answer is showing. */}
                  {state.justEvaluated ? null : <View style={{ width: 2, height: 18, borderRadius: 2, backgroundColor: K.gold, marginHorizontal: 1 }} />}
                  <T numberOfLines={1} color="#c9ceff" style={{ fontFamily: mono, fontWeight: '700', fontSize: 16, lineHeight: 22 }}>
                    {state.expression.slice(state.cursor)}
                  </T>
                  {/* Brackets still open, drawn faintly: "=" closes them. */}
                  {!state.justEvaluated && missingClosers(state.expression) > 0 ? (
                    <T numberOfLines={1} color="#4a4f7a" style={{ fontFamily: mono, fontWeight: '700', fontSize: 16, lineHeight: 22 }}>
                      {')'.repeat(missingClosers(state.expression))}
                    </T>
                  ) : null}
                </View>
              )}
            </ScrollView>
            <IconBtn icon="chevron_right" label="Move the cursor right" color="#9aa0c8" size={22} disabled={state.expression === '' || state.justEvaluated || state.cursor >= state.expression.length} onPress={() => press({ type: 'move', direction: 1 })} />
          </Row>

          {/* An error takes the answer's place instead of a box that pushes the keys down. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state.error ? `Error: ${state.error}` : shown ? `Result: ${resultText}. Tap to copy.` : resultText ? `Result so far: ${resultText}` : 'No result yet'}
            accessibilityLiveRegion="polite"
            disabled={!shown}
            onPress={() => copy(shown?.text ?? '')}
            style={{ minHeight: 50, justifyContent: 'center' }}
          >
            {state.error ? (
              <Row gap={8} style={{ justifyContent: 'flex-end' }}>
                <Ms name="error" fill size={22} color="#ff8fa3" />
                <T k="h3" numberOfLines={2} color="#ff8fa3" style={{ flexShrink: 1, textAlign: 'right' }}>
                  {state.error}
                </T>
              </Row>
            ) : (
              <Row gap={8} style={{ justifyContent: 'flex-end', alignItems: 'baseline' }}>
                {shown ? (
                  <T k="h3" color={approximate ? K.gold : '#6ee7b7'}>
                    {approximate ? '≈' : '='}
                  </T>
                ) : null}
                <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} color="#ffffff" maxFontSizeMultiplier={1.1} style={{ flexShrink: 1, textAlign: 'right', fontWeight: '900', fontSize: 44, lineHeight: 50, letterSpacing: -0.5, opacity: shown ? 1 : 0.7 }}>
                  {groupDigits(resultText) || '0'}
                </T>
              </Row>
            )}
          </Pressable>
          <Row gap={8} between>
            <Pressable accessibilityRole="button" accessibilityLabel="Copy result" disabled={!shown} onPress={() => copy(shown?.text ?? '')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: shown ? 1 : 0.4 }}>
              <Ms name={copied ? 'check' : 'content_copy'} size={14} color={copied ? '#6ee7b7' : '#9aa0c8'} />
              <T k="tag" color={copied ? '#6ee7b7' : '#9aa0c8'}>
                {copied ? 'Copied' : 'Copy'}
              </T>
            </Pressable>
            {fractionText ? (
              <T k="lbl" color={K.gold}>
                = {fractionText}
              </T>
            ) : null}
          </Row>
        </View>

        {/* Memory registers, and ANS */}
        <Row gap={6}>
          {memoryRow.map(({ key, def, op }) => (
            <KeyButton key={key} def={def} height={36} dim={op === 'clear' || op === 'recall' ? memory === 0 : false} onPress={() => (op ? memoryKey(op) : press(def.key))} />
          ))}
        </Row>

        {/* Scientific rows, or the brackets row in Basic mode */}
        {mode === 'scientific' ? (
          <Col gap={6}>
            {sciKeys.map((row, i) => (
              <Row key={i} gap={6}>
                {row.map((def) => (
                  <KeyButton key={def.label} def={def} height={44} active={def.label === '2nd' ? inverse : undefined} onPress={() => press(def.key, def.second)} />
                ))}
              </Row>
            ))}
          </Col>
        ) : (
          <Row gap={6}>
            {BASIC_EXTRA.map((def) => (
              <KeyButton key={def.label} def={def} height={44} onPress={() => press(def.key)} />
            ))}
          </Row>
        )}

        {/* The main pad */}
        <Col gap={8}>
          {MAIN.map((row, i) => (
            <Row key={i} gap={8}>
              {row.map((def) => {
                const withBadge = def.style === 'equals' && xpLeft ? { ...def, badge: `+${ACTION_XP.calc} XP` } : def;
                return (
                  <KeyButton
                    key={def.label}
                    def={withBadge}
                    height={i === 0 ? Math.min(keyHeight, 50) : keyHeight}
                    radius={16}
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
                );
              })}
            </Row>
          ))}
        </Col>

        <Col gap={8}>
          <Sect title="Recent Calculations" right={history.length > 0 ? <LinkBtn label="Clear" onPress={confirmClear} /> : undefined} />
          {visibleHistory.length === 0 ? (
            <Note icon="history">Press = and your calculations are kept here, so you can use an answer again.</Note>
          ) : (
            <List>
              {visibleHistory.map((h, i) => (
                <RowI
                  key={h.id}
                  last={i === visibleHistory.length - 1}
                  onPress={() => {
                    haptic.tap();
                    setState((st) => insertValue(st, h.expression));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${h.expression} equals ${formatNumber(h.result)}. Use the expression again`}
                >
                  <Col f1>
                    <T k="sm" color={p.sub} numberOfLines={1} style={{ fontFamily: mono }}>
                      {h.expression}
                    </T>
                    <T k="b" w="800" numberOfLines={1}>
                      {groupDigits(formatNumber(h.result))}
                    </T>
                  </Col>
                  <IconBtn
                    icon="north_west"
                    color={p.mute}
                    label={`Use result ${formatNumber(h.result)}`}
                    onPress={() => {
                      haptic.tap();
                      setState((st) => insertValue(st, expressionText(h.result)));
                    }}
                  />
                </RowI>
              ))}
            </List>
          )}
          {history.length > 3 ? <LinkBtn center label={showHistory ? 'Show less' : `Show all ${Math.min(history.length, 20)}`} trailingIcon={showHistory ? 'expand_less' : 'expand_more'} onPress={() => setShowHistory((v) => !v)} /> : null}
        </Col>

        <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={ask} accessibilityRole="button" accessibilityLabel="Ask the tutor to explain this calculation">
          <Row gap={12}>
            <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T k="b" w="800" color={p.violetInk}>
                Need step-by-step breakdown?
              </T>
              <T k="sm" color={p.sub}>
                Ask AI Tutor to resolve this formula.
              </T>
            </Col>
            <Ms name="arrow_forward" color={p.violetInk} />
          </Row>
        </KCard>
      </Col>
    </ToolScreen>
  );
}
