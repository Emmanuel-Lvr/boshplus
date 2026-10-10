import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { CopyButton, EmptyState, IconButton, Segmented, ToolScreen, useCopy, usePressed, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { currentValue, initialCalcState, insertValue, missingClosers, pressKey, preview, shownResult, type CalcKey, type CalcState } from '@/studytools/calculator/engine';
import { expressionText, formatNumber, groupDigits } from '@/studytools/math/format';
import { recordLab } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { colors, isDark } from '@/theme';

type KeyStyle = 'number' | 'operator' | 'function' | 'action' | 'equals';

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
}

const text = (t: string): CalcKey => ({ type: 'text', text: t });
const k = (label: string, key: CalcKey, style: KeyStyle, a11y?: string, long?: CalcKey): KeyDef => ({ label, key, style, a11y, long, ...(label === '⌫' ? { icon: 'backspace' } : {}) });

const BASIC: KeyDef[][] = [
  [k('(', text('('), 'function', 'Open bracket'), k(')', text(')'), 'function', 'Close bracket'), k('%', text('%'), 'function', 'Percent'), k('⌫', { type: 'delete' }, 'action', 'Delete', { type: 'clear' })],
  [k('AC', { type: 'clear' }, 'action', 'All clear'), k('±', { type: 'sign' }, 'function', 'Change sign'), k('Ans', { type: 'ans' }, 'function', 'Previous answer'), k('÷', text('÷'), 'operator', 'Divide')],
  [k('7', text('7'), 'number'), k('8', text('8'), 'number'), k('9', text('9'), 'number'), k('×', text('×'), 'operator', 'Multiply')],
  [k('4', text('4'), 'number'), k('5', text('5'), 'number'), k('6', text('6'), 'number'), k('−', text('−'), 'operator', 'Subtract')],
  [k('1', text('1'), 'number'), k('2', text('2'), 'number'), k('3', text('3'), 'number'), k('+', text('+'), 'operator', 'Add')],
  [k('0', text('0'), 'number'), k('.', text('.'), 'number', 'Decimal point'), k('×10ⁿ', text('×10^('), 'function', 'Times ten to the power'), k('=', { type: 'equals' }, 'equals', 'Equals')],
];

/**
 * The scientific keys. "2nd" swaps a second layer in: the inverse trig functions, the hyperbolic ones, and base-2 / any-base
 * logarithms. Those keys drop back to the first layer once used.
 */
function scientific(second: boolean): KeyDef[][] {
  const two = (label: string, token: string, a11y: string): KeyDef => ({ ...k(label, text(token), 'function', a11y), second: true });
  const trig = (name: 'sin' | 'cos' | 'tan') => (second ? two(`${name}⁻¹`, `${name}⁻¹(`, `Inverse ${name}`) : k(name, text(`${name}(`), 'function', name));
  return [
    [k('2nd', { type: 'text', text: '' }, 'action', 'Second function'), trig('sin'), trig('cos'), trig('tan'), k('π', text('π'), 'function', 'Pi')],
    [
      second ? two('sinh', 'sinh(', 'Hyperbolic sine') : k('x²', text('²'), 'function', 'Squared'),
      second ? two('cosh', 'cosh(', 'Hyperbolic cosine') : k('x³', text('³'), 'function', 'Cubed'),
      second ? two('tanh', 'tanh(', 'Hyperbolic tangent') : k('xʸ', text('^'), 'function', 'Power'),
      k('√', text('√('), 'function', 'Square root'),
      k('ⁿ√', text('root('), 'function', 'Nth root'),
    ],
    [
      second ? two('log₂', 'log2(', 'Logarithm base 2') : k('log', text('log('), 'function', 'Logarithm base 10'),
      second ? two('logₐ', 'logb(', 'Logarithm to any base: logₐ(x, base)') : k('ln', text('ln('), 'function', 'Natural logarithm'),
      k('e', text('e'), 'function', 'Euler number'),
      k('n!', text('!'), 'function', 'Factorial'),
      k('|x|', text('abs('), 'function', 'Absolute value'),
    ],
    [k('1/x', text('^(−1)'), 'function', 'Reciprocal'), k('10ˣ', text('10^('), 'function', 'Ten to the power'), k('eˣ', text('e^('), 'function', 'E to the power'), k(',', text(','), 'function', 'Comma, for functions with two values'), k('mod', text('mod('), 'function', 'Remainder')],
  ];
}

function KeyButton({ def, height, onPress, onLong, active, dim }: { def: KeyDef; height: number; onPress: () => void; onLong?: () => void; active?: boolean; dim?: boolean }) {
  const { pressed, handlers } = usePressed();
  const dark = isDark();
  const palette: Record<KeyStyle, { bg: string; fg: string }> = {
    // Number keys must read as keys on the dark canvas too, where the lowest surface is the canvas colour itself.
    number: { bg: dark ? colors['surface-container-highest'] : colors['surface-container-lowest'], fg: colors['on-surface'] },
    operator: { bg: colors['primary-fixed'], fg: colors.primary },
    function: { bg: dark ? colors['surface-container-high'] : colors['surface-container'], fg: colors['on-surface'] },
    action: { bg: active ? colors['primary-container'] : colors['secondary-fixed'], fg: active ? colors['on-primary'] : colors.secondary },
    equals: { bg: colors['primary-container'], fg: colors['on-primary'] },
  };
  const { bg, fg } = palette[def.style];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={def.a11y ?? def.label}
      accessibilityHint={onLong ? 'Press and hold to clear everything' : undefined}
      accessibilityState={active !== undefined ? { selected: active } : undefined}
      onPress={onPress}
      onLongPress={onLong}
      delayLongPress={350}
      {...handlers}
      // A plain object, never a function: see `usePressed`.
      style={{
        flex: 1,
        height,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        backgroundColor: bg,
        opacity: pressed ? 0.65 : dim ? 0.5 : 1,
        transform: [{ scale: pressed ? 0.96 : 1 }],
        boxShadow: pressed ? undefined : `0 2px 0 0 ${colors['outline-variant']}`,
      }}
    >
      {def.icon ? (
        <Icon name={def.icon} size={26} color={fg} />
      ) : (
        // A fixed size by label length, not adjustsFontSizeToFit: on iOS that shrinks labels in a flex row to a speck.
        <Text variant="headline-sm" weight="800" numberOfLines={1} style={{ color: fg, fontSize: def.label.length > 3 ? 15 : def.style === 'equals' ? 26 : 21 }}>
          {def.label}
        </Text>
      )}
    </Pressable>
  );
}

/** A small round control in the display's toolbar (DEG, a/b). */
function Pill({ label, a11y, selected, onPress, switchRole }: { label: string; a11y: string; selected?: boolean; onPress: () => void; switchRole?: boolean }) {
  return (
    <Pressable
      accessibilityRole={switchRole ? 'switch' : 'button'}
      accessibilityLabel={a11y}
      accessibilityState={switchRole ? { checked: !!selected } : undefined}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={4}
      style={{
        minHeight: 38,
        paddingHorizontal: 14,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected ? colors['primary-container'] : colors['primary-fixed'],
      }}
    >
      <Text variant="label-md" weight="900" style={{ color: selected ? colors['on-primary'] : colors.primary }}>
        {label}
      </Text>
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
  const expressionScroll = useRef<ScrollView>(null);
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
  const copyText = shown?.text ?? '';

  const sciKeys = useMemo(() => scientific(inverse), [inverse]);
  const recent = history.slice(0, 6);

  // Keys grow with the phone, so a tall screen is used instead of left empty. In scientific mode the five-across rows are wide, so
  // they can be shorter (40 pt high, 80 pt wide); the basic pad takes what is left but never less than 44 pt. On a shorter phone the
  // page scrolls rather than squeezing the keys further.
  const compact = mode === 'scientific';
  const SCI_KEY = 40;
  const sciRows = compact ? sciKeys.length : 0;
  const fixed = compact ? 123 + 160 + 40 + 46 + 34 + 56 + 24 + 40 + sciRows * SCI_KEY : 123 + 200 + 44 + 48 + 38 + 48 + 40;
  const keyHeight = Math.max(compact ? 44 : 50, Math.min(68, Math.floor((windowHeight - fixed) / BASIC.length)));

  const confirmClear = () =>
    Alert.alert('Clear history?', 'Your saved calculations will be deleted from this phone.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: clearHistory },
    ]);

  return (
    <ToolScreen
      tool="calculator"
      title="Scientific Calculator"
      right={<IconButton icon="history" label={showHistory ? 'Hide history' : 'Show history'} active={showHistory} onPress={() => setShowHistory((v) => !v)} />}
    >
      <View className="gap-space-sm px-gutter">
        {/* Display: the sum, the answer, and the controls that change how the answer is read */}
        <View className="rounded-2xl bg-surface-container-lowest" style={{ padding: compact ? 12 : 16, boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <View className="flex-row items-center gap-1">
            <IconButton icon="chevron_left" label="Move the cursor left" size={36} disabled={state.expression === '' || (state.cursor === 0 && !state.justEvaluated)} onPress={() => press({ type: 'move', direction: -1 })} />
            <IconButton icon="chevron_right" label="Move the cursor right" size={36} disabled={state.expression === '' || state.justEvaluated || state.cursor >= state.expression.length} onPress={() => press({ type: 'move', direction: 1 })} />
            <ScrollView
              ref={expressionScroll}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center' }}
              onContentSizeChange={() => state.cursor >= state.expression.length && expressionScroll.current?.scrollToEnd({ animated: false })}
              accessibilityLabel={`Expression: ${state.expression || 'empty'}`}
              style={{ flex: 1, minHeight: compact ? 36 : 44 }}
            >
              {state.expression === '' ? (
                <Text variant="body-md" weight="600" style={{ color: colors.outline }}>
                  Type a calculation
                </Text>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text variant="headline-md" weight="700" numberOfLines={1} style={{ fontSize: 26, lineHeight: 36, color: colors['on-surface-variant'] }}>
                    {state.expression.slice(0, state.cursor)}
                  </Text>
                  {/* The caret: where the next key goes. Hidden while an answer is showing. */}
                  {state.justEvaluated ? null : <View style={{ width: 2.5, height: 28, borderRadius: 2, backgroundColor: colors.primary, marginHorizontal: 1 }} />}
                  <Text variant="headline-md" weight="700" numberOfLines={1} style={{ fontSize: 26, lineHeight: 36, color: colors['on-surface-variant'] }}>
                    {state.expression.slice(state.cursor)}
                  </Text>
                  {/* Brackets still open, drawn faintly: "=" closes them. */}
                  {!state.justEvaluated && missingClosers(state.expression) > 0 ? (
                    <Text variant="headline-md" weight="700" numberOfLines={1} style={{ fontSize: 26, lineHeight: 36, color: colors.outline, opacity: 0.6 }}>
                      {')'.repeat(missingClosers(state.expression))}
                    </Text>
                  ) : null}
                </View>
              )}
            </ScrollView>
          </View>

          {/* An error takes the answer's place instead of a box that pushes the keys down. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={state.error ? `Error: ${state.error}` : shown ? `Result: ${resultText}. Tap to copy.` : resultText ? `Result so far: ${resultText}` : 'No result yet'}
            accessibilityLiveRegion="polite"
            disabled={!shown}
            onPress={() => copy(shown?.text ?? '')}
            style={{ minHeight: compact ? 50 : 64, justifyContent: 'center' }}
          >
            {state.error ? (
              <View className="flex-row items-center justify-end gap-2">
                <Icon name="error" size={22} color={colors.error} />
                <Text variant="headline-sm" weight="800" numberOfLines={2} className="min-w-0 flex-shrink text-right" style={{ color: colors.error }}>
                  {state.error}
                </Text>
              </View>
            ) : (
              <Text
                variant="display-hero"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.4}
                className="text-right"
                style={{ fontSize: compact ? 38 : 46, lineHeight: compact ? 46 : 56, color: shown ? colors['on-surface'] : colors['on-surface-variant'], opacity: shown ? 1 : 0.7 }}
              >
                {groupDigits(resultText) || '0'}
              </Text>
            )}
          </Pressable>
          {/* A line for the fraction form, or the hint that the answer can be tapped. Not in scientific mode, where height is scarce. */}
          {fractionText || (shown && !state.error && !compact) ? (
            <View style={{ minHeight: 22 }}>
              {fractionText ? (
                <Text variant="label-md" weight="800" className="text-right text-primary">
                  = {fractionText}
                </Text>
              ) : (
                <Text variant="label-sm" weight="700" className="text-right text-on-surface-variant" accessibilityElementsHidden importantForAccessibility="no">
                  {copied ? 'Copied' : 'Tap the answer to copy it'}
                </Text>
              )}
            </View>
          ) : null}

          <View className="mt-1 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Pill
                label={angle === 'deg' ? 'DEG' : 'RAD'}
                a11y={`Angle mode: ${angle === 'deg' ? 'degrees' : 'radians'}. Tap to change.`}
                onPress={() => setAngle(angle === 'deg' ? 'rad' : 'deg')}
              />
              <Pill label="a/b" a11y="Show answers as fractions" switchRole selected={showFraction} onPress={() => setShowFraction((v) => !v)} />
              {memory !== 0 ? (
                <View accessible accessibilityLabel={`Memory holds ${formatNumber(memory)}`} style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors['tertiary-fixed'] }}>
                  <Text variant="label-md" weight="900" style={{ color: colors.tertiary }}>
                    M
                  </Text>
                </View>
              ) : null}
            </View>
            <CopyButton text={copyText} label="Copy result" disabled={!shown} />
          </View>
        </View>

        {/* The latest answers, one tap to use again, without opening the history. The row is always there (empty it says what it is
            for), so the keys never move when the first answer arrives and a quick second tap cannot land on the wrong one. */}
        {!showHistory ? (
          recent.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 2, alignItems: 'center' }} style={{ marginHorizontal: -16, height: compact ? 40 : 44, flexGrow: 0 }} accessibilityLabel="Recent answers">
              {recent.map((h) => (
                <Pressable
                  key={h.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Recent answer ${formatNumber(h.result)}, from ${h.expression}. Tap to use it.`}
                  onPress={() => {
                    haptic.tap();
                    setState((st) => insertValue(st, expressionText(h.result)));
                  }}
                  style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 20, justifyContent: 'center', backgroundColor: colors['surface-container-lowest'], borderWidth: 1, borderColor: colors['outline-variant'] }}
                >
                  <Text variant="label-md" weight="800" numberOfLines={1} style={{ maxWidth: 150 }}>
                    {groupDigits(formatNumber(h.result))}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <View style={{ height: compact ? 40 : 44, justifyContent: 'center' }}>
              <Text variant="label-sm" weight="700" className="text-on-surface-variant">
                Your recent answers appear here, one tap to use again.
              </Text>
            </View>
          )
        ) : null}

        {showHistory ? (
          <View className="gap-space-xs rounded-xl bg-surface-container-lowest p-space-sm">
            <View className="flex-row items-center justify-between">
              <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
                History
              </Text>
              {history.length > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear history" onPress={confirmClear} hitSlop={8}>
                  <Text variant="label-md" weight="800" className="text-error">
                    Clear
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {history.length === 0 ? (
              <EmptyState icon="history" title="No calculations yet" body="Press = and your calculations are kept here, so you can use an answer again." />
            ) : (
              history.slice(0, 20).map((h) => (
                <View key={h.id} className="flex-row items-center gap-2 rounded-lg bg-surface-container-low p-2">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Use expression ${h.expression}`}
                    onPress={() => {
                      haptic.tap();
                      setState((s) => insertValue(s, h.expression));
                      setShowHistory(false);
                    }}
                    className="min-w-0 flex-1"
                  >
                    <Text variant="body-sm" numberOfLines={1} className="text-on-surface-variant">
                      {h.expression}
                    </Text>
                    <Text variant="label-md" weight="800" numberOfLines={1}>
                      = {formatNumber(h.result)}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Use result ${formatNumber(h.result)}`}
                    onPress={() => {
                      haptic.tap();
                      setState((s) => insertValue(s, expressionText(h.result)));
                      setShowHistory(false);
                    }}
                    className="min-h-[40px] flex-row items-center gap-1 rounded-full bg-primary-fixed px-3"
                  >
                    <Icon name="input" size={16} color={colors.primary} />
                    <Text variant="label-md" weight="800" className="text-primary">
                      Use
                    </Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>
        ) : null}

        <Segmented
          label="Calculator keys"
          value={mode}
          onChange={setMode}
          options={[
            { id: 'basic', label: 'Basic' },
            { id: 'scientific', label: 'Scientific' },
          ]}
        />

        <View className="flex-row gap-2">
          {(
            [
              ['MC', 'clear', 'Clear the memory'],
              ['MR', 'recall', 'Recall the memory'],
              ['M+', 'add', 'Add the number on screen to the memory'],
              ['M−', 'subtract', 'Take the number on screen from the memory'],
            ] as const
          ).map(([label, op, a11y]) => (
            <KeyButton key={label} def={{ label, key: { type: 'clear' }, style: 'function', a11y }} height={compact ? 34 : 38} dim={op !== 'add' && op !== 'subtract' && memory === 0} onPress={() => memoryKey(op)} />
          ))}
        </View>

        {mode === 'scientific' ? (
          <View className="gap-2">
            {sciKeys.map((row, i) => (
              <View key={i} className="flex-row gap-2">
                {row.map((def) => (
                  <KeyButton key={def.label} def={def} height={SCI_KEY} active={def.label === '2nd' ? inverse : undefined} onPress={() => press(def.key, def.second)} />
                ))}
              </View>
            ))}
          </View>
        ) : null}

        <View className="gap-2">
          {BASIC.map((row, i) => (
            <View key={i} className="flex-row gap-2">
              {row.map((def) => (
                <KeyButton
                  key={def.label}
                  def={def}
                  height={keyHeight}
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
            </View>
          ))}
        </View>
      </View>
    </ToolScreen>
  );
}
