import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { pathInfo } from '@/academic';
import { images } from '@/assets';
import { IconButton, ToolScreen, useCopy, usePressed, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { dayKey } from '@/lib/progress';
import { openTutorWith } from '@/lib/tutor-handoff';
import { useAcademicProfile } from '@/store/academic';
import { currentValue, initialCalcState, insertValue, missingClosers, pressKey, preview, shownResult, type CalcKey, type CalcState } from '@/studytools/calculator/engine';
import { ACTION_XP, DAILY_ACTION_XP_CAP, dayFor } from '@/studytools/game/lab';
import { labStateOf, recordLab, useLabStore } from '@/studytools/game/store';
import { expressionText, formatNumber, groupDigits } from '@/studytools/math/format';
import { useStudyToolsStore } from '@/studytools/store';
import { colors } from '@/theme';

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
  const palette: Record<KeyStyle, { bg: string; fg: string; edge: string }> = {
    number: { bg: colors['surface-container-lowest'], fg: colors['on-surface'], edge: colors['surface-container-highest'] },
    operator: { bg: colors['primary-container'], fg: colors['on-primary-container'], edge: colors.primary },
    function: { bg: colors['tertiary-fixed'], fg: colors['on-tertiary-fixed'], edge: colors['tertiary-fixed-dim'] },
    action: { bg: active ? colors['primary-container'] : colors['tertiary-fixed'], fg: active ? colors['on-primary'] : colors['on-tertiary-fixed'], edge: active ? colors.primary : colors['tertiary-fixed-dim'] },
    equals: { bg: colors['secondary-container'], fg: colors['on-secondary-container'], edge: '#d9a712' },
    memory: { bg: colors['surface-container'], fg: colors['on-surface-variant'], edge: '#d9d7f7' },
    ans: { bg: colors['secondary-fixed'], fg: colors['on-secondary-fixed'], edge: colors['secondary-fixed-dim'] },
    clear: { bg: colors['error-container'], fg: colors['on-error-container'], edge: colors['error-container'] },
    utility: { bg: colors['surface-container-high'], fg: colors['on-surface'], edge: '#d9d7f7' },
  };
  const { bg, fg, edge } = palette[def.style];
  const lip = height >= 48 ? 4 : 3;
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
        opacity: dim ? 0.5 : 1,
        transform: [{ translateY: pressed ? lip - 1 : 0 }],
        boxShadow: pressed ? undefined : `0 ${lip}px 0 0 ${edge}`,
      }}
    >
      {def.icon ? (
        <Icon name={def.icon} size={22} color={fg} />
      ) : (
        // A fixed size by label length, not adjustsFontSizeToFit: on iOS that shrinks labels in a flex row to a speck.
        <Text variant="headline-sm" weight={def.style === 'number' ? '700' : '800'} numberOfLines={1} style={{ color: fg, fontSize: def.style === 'equals' ? 26 : def.style === 'number' || def.style === 'operator' ? 22 : label.length > 3 ? 14 : 16 }}>
          {label}
        </Text>
      )}
      {def.badge ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: -4, right: -3, borderRadius: 9, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: colors['secondary-fixed'] }}>
          <Text weight="900" allowFontScaling={false} style={{ fontSize: 9, lineHeight: 12, color: colors['on-secondary-fixed'] }}>
            {def.badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** A two-way switch in a tinted tray: the chosen side sits up in a tile with a lip. */
function Switch<T extends string>({ options, value, onChange, label, activeTone }: { options: { id: T; label: string; icon?: string; a11y?: string }[]; value: T; onChange: (id: T) => void; label: string; activeTone: 'blue' | 'white' }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row gap-1 rounded-xl p-1" style={{ backgroundColor: colors['surface-container'] }}>
      {options.map((o) => {
        const selected = o.id === value;
        const fg = selected ? (activeTone === 'blue' ? colors['on-primary-container'] : colors.primary) : colors['on-surface-variant'];
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.a11y}
            onPress={() => {
              haptic.select();
              onChange(o.id);
            }}
            className="min-h-[32px] flex-row items-center justify-center gap-1 rounded-lg px-3"
            style={{
              backgroundColor: selected ? (activeTone === 'blue' ? colors['primary-container'] : colors['surface-container-lowest']) : 'transparent',
              boxShadow: selected ? `0 2px 0 0 ${activeTone === 'blue' ? colors.primary : colors['outline-variant']}` : undefined,
              opacity: selected ? 1 : 0.75,
            }}
          >
            {o.icon ? <Icon name={o.icon} size={14} color={fg} /> : null}
            <Text variant="label-md" weight="800" style={{ color: fg }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A small square control with a lip (the speaker, the star, clear history). */
function SquareButton({ icon, label, onPress, color, size = 32 }: { icon: string; label: string; onPress: () => void; color?: string; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={6}
      className="items-center justify-center rounded-lg"
      style={{ width: size, height: size, backgroundColor: colors['surface-container'], boxShadow: '0 2px 0 0 #d9d7f7' }}
    >
      <Icon name={icon} size={18} color={color ?? colors['on-surface-variant']} />
    </Pressable>
  );
}

export default function CalculatorScreen() {
  useToolUsed('calculator');
  const router = useRouter();
  const profile = useAcademicProfile();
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
  const calcsToday = day.counts.calc ?? 0;
  const info = pathInfo(profile.path);
  const quote = calcsToday === 0 ? 'Let’s crunch some numbers!' : `${calcsToday} ${calcsToday === 1 ? 'calculation' : 'calculations'} today. Keep rocking!`;

  // Keys grow with the phone, so a tall screen is used instead of left empty; on a shorter phone the page scrolls rather than
  // squeezing the keys further.
  const compact = mode === 'scientific';
  const SCI_KEY = 42;
  const fixed = compact ? 690 : 560;
  // The design's keys are 48 to 52 pt tall; a tall phone gets the top of that range, a short one scrolls.
  const keyHeight = Math.max(46, Math.min(52, Math.floor((windowHeight - fixed) / MAIN.length)));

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

  return (
    <ToolScreen
      arcade
      title="Scientific Calculator"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => router.dismissTo('/(tabs)/profile')} hitSlop={6}>
          <View className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: colors.primary }}>
            <Icon name="person" size={18} color={colors['on-primary']} />
          </View>
        </Pressable>
      }
    >
      <View className="gap-2.5 px-gutter">
        {/* Ollie's strip: who is watching, what they say, and the two small switches */}
        <View className="flex-row items-center justify-between rounded-xl p-2" style={{ backgroundColor: colors['surface-container-low'] }}>
          <View className="min-w-0 flex-1 flex-row items-center gap-2">
            <View className="h-8 w-8 items-center justify-center overflow-hidden rounded-full" style={{ backgroundColor: colors['secondary-fixed'], boxShadow: '0 2px 0 0 #d9a712' }}>
              <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 28, height: 28 }} accessibilityLabel="Ollie" />
            </View>
            <View className="min-w-0 flex-1">
              <View className="flex-row items-center gap-1">
                <Text variant="label-sm" weight="800">
                  Ollie&apos;s Lab
                </Text>
                <View className="rounded-full px-1.5 py-0.5" style={{ backgroundColor: colors['primary-fixed'] }}>
                  <Text variant="label-sm" weight="800" className="uppercase" style={{ fontSize: 10, color: colors['on-primary-fixed'] }}>
                    {info.short} ready
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-1">
                <Text variant="body-sm" numberOfLines={1} className="shrink" style={{ fontSize: 11, color: colors['on-surface-variant'] }}>
                  “{quote}”
                </Text>
                <Icon name="auto_awesome" size={12} color={colors.secondary} />
              </View>
            </View>
          </View>
        </View>

        {/* Mode and angle */}
        <View className="flex-row items-center justify-between gap-2">
          <Switch
            label="Calculator keys"
            activeTone="blue"
            value={mode}
            onChange={setMode}
            options={[
              { id: 'basic', label: 'Basic' },
              { id: 'scientific', label: 'Scientific', icon: 'functions' },
            ]}
          />
          <View className="flex-row items-center gap-1.5">
            <Switch
              label="Angle mode"
              activeTone="white"
              value={angle}
              // Pressing the side that is already chosen flips it, so a single tap anywhere on the switch always changes the angle.
              onChange={(id) => setAngle(id === angle ? (angle === 'deg' ? 'rad' : 'deg') : id)}
              options={[
                { id: 'deg', label: 'DEG', a11y: angle === 'deg' ? 'Angle mode: degrees. Tap to change.' : 'Degrees' },
                { id: 'rad', label: 'RAD', a11y: angle === 'rad' ? 'Angle mode: radians. Tap to change.' : 'Radians' },
              ]}
            />
            <SquareButton icon="delete_sweep" label="Clear history" onPress={confirmClear} size={36} />
          </View>
        </View>

        {/* The display card */}
        <View className="overflow-hidden rounded-2xl bg-surface-container-lowest p-4" style={{ boxShadow: `0 4px 0 0 ${colors['surface-container-highest']}` }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -28, top: -28, width: 112, height: 112, borderRadius: 56, backgroundColor: colors['primary-fixed'], opacity: 0.3 }} />
          <View className="mb-2 flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full" style={{ backgroundColor: '#10b981' }} />
              <Text variant="label-sm" weight="800" className="uppercase tracking-wider" style={{ fontSize: 10, color: colors.outline }}>
                BoshPlus Math
              </Text>
              {memory !== 0 ? (
                <View accessible accessibilityLabel={`Memory holds ${formatNumber(memory)}`} className="rounded-full px-2 py-0.5" style={{ backgroundColor: colors['tertiary-fixed'] }}>
                  <Text variant="label-sm" weight="900" style={{ color: colors.tertiary, fontSize: 10 }}>
                    M
                  </Text>
                </View>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Copy result"
              disabled={!shown}
              onPress={() => copy(shown?.text ?? '')}
              className="flex-row items-center gap-1 rounded-full px-2 py-0.5"
              style={{ backgroundColor: 'rgba(222,224,255,0.5)', opacity: shown ? 1 : 0.5 }}
            >
              <Icon name={copied ? 'check' : 'content_copy'} size={13} color={colors.primary} />
              <Text variant="label-md" weight="700" style={{ fontSize: 11, color: colors.primary }}>
                {copied ? 'Copied' : 'Tap to copy'}
              </Text>
            </Pressable>
          </View>

          <View className="flex-row items-center gap-1">
            <IconButton icon="chevron_left" label="Move the cursor left" size={30} disabled={state.expression === '' || (state.cursor === 0 && !state.justEvaluated)} onPress={() => press({ type: 'move', direction: -1 })} />
            <IconButton icon="chevron_right" label="Move the cursor right" size={30} disabled={state.expression === '' || state.justEvaluated || state.cursor >= state.expression.length} onPress={() => press({ type: 'move', direction: 1 })} />
            <ScrollView
              ref={expressionScroll}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center' }}
              onContentSizeChange={() => state.cursor >= state.expression.length && expressionScroll.current?.scrollToEnd({ animated: false })}
              accessibilityLabel={`Expression: ${state.expression || 'empty'}`}
              style={{ flex: 1, minHeight: 34 }}
            >
              {state.expression === '' ? (
                <Text variant="body-md" weight="600" style={{ color: colors.outline }}>
                  Type a calculation
                </Text>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text variant="body-lg" numberOfLines={1} style={{ fontSize: 22, lineHeight: 30, color: colors['on-surface-variant'] }}>
                    {state.expression.slice(0, state.cursor)}
                  </Text>
                  {/* The caret: where the next key goes. Hidden while an answer is showing. */}
                  {state.justEvaluated ? null : <View style={{ width: 2.5, height: 22, borderRadius: 2, backgroundColor: colors.primary, marginHorizontal: 1 }} />}
                  <Text variant="body-lg" numberOfLines={1} style={{ fontSize: 22, lineHeight: 30, color: colors['on-surface-variant'] }}>
                    {state.expression.slice(state.cursor)}
                  </Text>
                  {/* Brackets still open, drawn faintly: "=" closes them. */}
                  {!state.justEvaluated && missingClosers(state.expression) > 0 ? (
                    <Text variant="body-lg" numberOfLines={1} style={{ fontSize: 22, lineHeight: 30, color: colors['outline-variant'] }}>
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
            style={{ minHeight: 50, justifyContent: 'center', marginTop: 2 }}
          >
            {state.error ? (
              <View className="flex-row items-center justify-end gap-2">
                <Icon name="error" size={22} color={colors.error} />
                <Text variant="headline-sm" weight="800" numberOfLines={2} className="min-w-0 flex-shrink text-right" style={{ color: colors.error }}>
                  {state.error}
                </Text>
              </View>
            ) : (
              <View className="flex-row items-baseline justify-end gap-2">
                {shown ? (
                  <View className="rounded-lg px-1.5 py-0.5" style={{ backgroundColor: 'rgba(16,185,129,0.14)' }}>
                    <Text variant="headline-sm" weight="800" style={{ color: '#059669' }}>
                      {approximate ? '≈' : '='}
                    </Text>
                  </View>
                ) : null}
                <Text
                  variant="display-hero"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.4}
                  className="min-w-0 flex-shrink text-right"
                  style={{ fontSize: 38, lineHeight: 46, color: shown ? colors['on-surface'] : colors['on-surface-variant'], opacity: shown ? 1 : 0.7 }}
                >
                  {groupDigits(resultText) || '0'}
                </Text>
              </View>
            )}
          </Pressable>
          {fractionText ? (
            <Text variant="label-md" weight="800" className="text-right text-primary">
              = {fractionText}
            </Text>
          ) : null}

          {/* Quick answers: ANS and PREV put the number back in the sum; a/b shows a fraction */}
          <View className="mt-2 flex-row items-center gap-1.5 pt-2" style={{ borderTopWidth: 1, borderTopColor: colors['surface-container'] }}>
            {[lastAnswer, previousAnswer].map((h, i) =>
              h ? (
                <Pressable
                  key={h.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Recent answer ${formatNumber(h.result)}, from ${h.expression}. Tap to use it.`}
                  onPress={() => {
                    haptic.tap();
                    setState((st) => insertValue(st, expressionText(h.result)));
                  }}
                  className="rounded-lg px-2 py-1"
                  style={{ backgroundColor: colors['surface-container'], boxShadow: '0 2px 0 0 #d9d7f7' }}
                >
                  <Text variant="label-sm" weight="700" numberOfLines={1} style={{ fontSize: 11, maxWidth: 140 }}>
                    {i === 0 ? 'ANS' : 'PREV'} <Text variant="label-sm" weight="900" style={{ fontSize: 11, color: colors.primary }}>= {groupDigits(formatNumber(h.result))}</Text>
                  </Text>
                </Pressable>
              ) : null,
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use pi over four"
              onPress={() => {
                haptic.tap();
                setState((st) => insertValue(st, expressionText(Math.PI / 4)));
              }}
              className="rounded-lg px-2 py-1"
              style={{ backgroundColor: colors['surface-container'], boxShadow: '0 2px 0 0 #d9d7f7' }}
            >
              <Text variant="label-sm" weight="700" style={{ fontSize: 11 }}>
                π/4 <Text variant="label-sm" weight="900" style={{ fontSize: 11, color: colors.tertiary }}>= 0.785</Text>
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: showFraction }}
              accessibilityLabel="Show answers as fractions"
              onPress={() => {
                haptic.select();
                setShowFraction((v) => !v);
              }}
              className="rounded-lg px-2 py-1"
              style={{ backgroundColor: showFraction ? colors['primary-container'] : colors['surface-container'], boxShadow: '0 2px 0 0 #d9d7f7' }}
            >
              <Text variant="label-sm" weight="800" style={{ fontSize: 11, color: showFraction ? colors['on-primary'] : colors['on-surface'] }}>
                a/b
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Memory registers, and ANS */}
        <View className="flex-row gap-1.5">
          {memoryRow.map(({ key, def, op }) => (
            <KeyButton key={key} def={def} height={36} dim={op === 'clear' || op === 'recall' ? memory === 0 : false} onPress={() => (op ? memoryKey(op) : press(def.key))} />
          ))}
        </View>

        {/* Scientific rows, or the brackets row in Basic mode */}
        {mode === 'scientific' ? (
          <View className="gap-1.5">
            {sciKeys.map((row, i) => (
              <View key={i} className="flex-row gap-1.5">
                {row.map((def) => (
                  <KeyButton key={def.label} def={def} height={SCI_KEY} active={def.label === '2nd' ? inverse : undefined} onPress={() => press(def.key, def.second)} />
                ))}
              </View>
            ))}
          </View>
        ) : (
          <View className="flex-row gap-1.5">
            {BASIC_EXTRA.map((def) => (
              <KeyButton key={def.label} def={def} height={44} onPress={() => press(def.key)} />
            ))}
          </View>
        )}

        {/* The main pad */}
        <View className="gap-1.5 pt-1">
          {MAIN.map((row, i) => (
            <View key={i} className="flex-row gap-1.5">
              {row.map((def) => {
                const withBadge = def.style === 'equals' && xpLeft ? { ...def, badge: `+${ACTION_XP.calc} XP` } : def;
                return (
                  <KeyButton
                    key={def.label}
                    def={withBadge}
                    height={i === 0 ? Math.min(keyHeight, 48) : keyHeight}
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
            </View>
          ))}
        </View>

        {/* Recent calculations */}
        <View className="mt-1 gap-2 rounded-2xl p-3" style={{ backgroundColor: colors['surface-container-low'] }}>
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <Icon name="history" size={16} color={colors.primary} />
              <Text variant="label-md" weight="800">
                Recent Calculations
              </Text>
            </View>
            {history.length > 3 || showHistory ? (
              <Pressable accessibilityRole="button" accessibilityLabel={showHistory ? 'Hide history' : 'Show history'} onPress={() => setShowHistory((v) => !v)} hitSlop={8}>
                <Text variant="label-sm" weight="700" style={{ fontSize: 11, color: colors.outline }}>
                  {showHistory ? 'Show less' : 'Slide for more'}
                </Text>
              </Pressable>
            ) : null}
          </View>
          {visibleHistory.length === 0 ? (
            <Text variant="body-sm" className="text-on-surface-variant">
              Press = and your calculations are kept here, so you can use an answer again.
            </Text>
          ) : (
            visibleHistory.map((h) => (
              <View key={h.id} className="flex-row items-center justify-between gap-2 rounded-xl p-2" style={{ backgroundColor: colors['surface-container-lowest'], boxShadow: '0 2px 0 0 #efecff' }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Use expression ${h.expression}`}
                  onPress={() => {
                    haptic.tap();
                    setState((s) => insertValue(s, h.expression));
                  }}
                  className="min-w-0 flex-1"
                >
                  <Text variant="body-sm" weight="500" numberOfLines={1} style={{ fontSize: 12, color: colors['on-surface-variant'] }}>
                    {h.expression}
                  </Text>
                  <Text variant="headline-sm" weight="800" numberOfLines={1}>
                    = {groupDigits(formatNumber(h.result))}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Use result ${formatNumber(h.result)}`}
                  onPress={() => {
                    haptic.tap();
                    setState((s) => insertValue(s, expressionText(h.result)));
                  }}
                  className="rounded-lg px-2.5 py-1"
                  style={{ backgroundColor: colors['primary-fixed'], boxShadow: `0 2px 0 0 ${colors['primary-fixed-dim']}` }}
                >
                  <Text variant="label-sm" weight="800" style={{ color: colors['on-primary-fixed'] }}>
                    Reuse
                  </Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        {/* The tutor, for a step-by-step breakdown */}
        <View className="flex-row items-center justify-between gap-3 rounded-2xl p-3.5" style={{ backgroundColor: 'rgba(119,72,250,0.1)' }}>
          <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
            <View className="h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: colors.tertiary, boxShadow: '0 3px 0 0 #4f00d0' }}>
              <Icon name="psychology" size={20} color={colors['on-tertiary']} />
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="label-md" weight="800" style={{ color: colors.tertiary }}>
                Need step-by-step breakdown?
              </Text>
              <Text variant="body-sm" className="text-on-surface-variant">
                Ask AI Tutor to resolve this formula
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ask the tutor to explain this calculation"
            onPress={() => {
              haptic.tap();
              const sum = state.expression || lastAnswer?.expression;
              openTutorWith(sum ? `Explain, step by step, how to work out ${sum}${state.answer !== null && state.justEvaluated ? ` (the calculator says ${formatNumber(state.answer)})` : ''}. Show each step in the right order.` : 'Show me, step by step, how to work out a scientific calculator sum such as sin(30) + 2 × 4².');
            }}
            className="rounded-xl px-3 py-1.5"
            style={{ backgroundColor: colors.tertiary, boxShadow: '0 3px 0 0 #4f00d0' }}
          >
            <Text variant="label-sm" weight="800" style={{ color: colors['on-tertiary'] }}>
              Explain
            </Text>
          </Pressable>
        </View>
      </View>
    </ToolScreen>
  );
}
