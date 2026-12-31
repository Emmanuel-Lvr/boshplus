import { useEffect, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { useCopy } from '@/components/studytools/parts';
import { useT, type StringKey } from '@/i18n';
import { useSettingsStore } from '@/store/settings';
import { getElementBySymbol } from '@/studytools/chemistry/elements';
import { safeMolarMass } from '@/studytools/chemistry/formula';
import { prettyFormula } from '@/studytools/chemistry/pretty';
import { chemProblem } from '@/studytools/chemistry/problem';
import { recordLab } from '@/studytools/game/store';
import { elementName } from '@/studytools/words';
import { FONT_SCALE_CAP } from '@/theme';

import { LETTER_COLOURS } from './MathInk';
import { Quiet, Stage, toolInk, useNum } from './ToolKit';

export const SUBSTANCES = ['CaCO3', 'H2O', 'CO2', 'NaCl', 'NaOH', 'H2SO4', 'C6H12O6', 'CuSO4.5H2O'];
const DROP_MS = 620;

/** One element's share of the mass, as a block that falls onto the pile. */
function Block({ text, height, colour, index }: { text: string; height: number; colour: string; index: number }) {
  const calm = useReducedMotion();
  const v = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) v.value = withDelay(250 + index * DROP_MS, withTiming(1, { duration: 420, easing: Easing.in(Easing.quad) }));
  }, [calm, index, v]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, v.value * 8), transform: [{ translateY: (v.value - 1) * 260 }] }));
  return (
    <Animated.View style={[{ width: 140, height, borderRadius: 12, backgroundColor: colour, alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0 -5px 0 0 rgba(0,0,0,.22)' }, anim]}>
      <T size={height < 34 ? 16 : 22} lh={height < 34 ? 20 : 29} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
        {text}
      </T>
    </Animated.View>
  );
}

/** A formula typed large, with its small numbers written small once the student stops typing. */
export function FormulaInput({ value, onChange, label, size = 28 }: { value: string; onChange: (v: string) => void; label: string; size?: number }) {
  const [on, setOn] = useState(false);
  return (
    <TextInput
      value={on ? value : prettyFormula(value)}
      onChangeText={onChange}
      onFocus={() => setOn(true)}
      onBlur={() => setOn(false)}
      placeholder="H2O"
      placeholderTextColor={kp().sub}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      returnKeyType="done"
      maxLength={60}
      accessibilityLabel={label}
      maxFontSizeMultiplier={FONT_SCALE_CAP.input}
      style={{ flex: 1, minWidth: 90, minHeight: 52, padding: 0, fontFamily: 'NunitoSans_900Black', fontSize: value.length > 12 ? size * 0.68 : value.length > 8 ? size * 0.82 : size, color: kp().text }}
    />
  );
}

/** The formula itself when the student typed a known one: "H₂O" is water. */
export function substanceName(formula: string, t: ReturnType<typeof useT>): string | null {
  const plain = formula.replace(/[₀-₉]/g, (d) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d))).replace(/\s/g, '').replace('·', '.');
  return SUBSTANCES.includes(plain) ? t(`tl.chem.n.${plain}` as StringKey) : null;
}

export function ChemMolar({ formula, onFormula, onMoles }: { formula: string; onFormula: (f: string) => void; onMoles: () => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const num = useNum();
  const lang = useSettingsStore((x) => x.language);
  const calm = useReducedMotion();
  const { copied, copy } = useCopy();
  const result = useMemo(() => (formula.trim() === '' ? null : safeMolarMass(formula)), [formula]);
  // Counted once the student stops typing, so "C", "C6", "C6H" on the way to C6H12O6 are not three molar masses.
  const settled = result?.ok ? result.value.formula : null;
  useEffect(() => {
    if (!settled) return;
    const id = setTimeout(() => recordLab('molar', settled), 1200);
    return () => clearTimeout(id);
  }, [settled]);

  const lines = result?.ok ? result.value.lines : [];
  const total = result?.ok ? result.value.total : 0;
  /** Blocks that have landed; each one moves the number on the scale. */
  const [landed, setLanded] = useState<{ of: string; n: number }>({ of: '', n: 0 });
  const down = calm ? lines.length : landed.of === settled ? landed.n : 0;
  // Every step is timed from the start: when the phone is busy, the number catches up with the blocks instead of trailing them.
  const blocks = lines.length;
  useEffect(() => {
    if (!settled || calm) return;
    const ids = Array.from({ length: blocks }, (_, i) => setTimeout(() => setLanded({ of: settled, n: i + 1 }), 660 + i * DROP_MS));
    return () => ids.forEach(clearTimeout);
  }, [blocks, calm, settled]);
  const reading = num(lines.slice(0, down).reduce((sum, l) => sum + l.subtotal, 0).toFixed(3));
  const exact = num(total.toFixed(3));
  // The pile is as tall as its share of the mass, but every block can be read.
  const room = 168 - lines.length * 2;
  const least = Math.min(26, room / Math.max(1, lines.length));
  const spare = Math.max(0, room - least * lines.length);
  const height = (l: { subtotal: number }) => least + spare * (l.subtotal / Math.max(total, 1)) * (lines.length === 1 ? 0.5 : 1);
  const colour = (i: number) => LETTER_COLOURS[(i + 1) % LETTER_COLOURS.length];
  const count = (l: { symbol: string; count: number }) => (l.count === 1 ? l.symbol : prettyFormula(`${l.symbol}${l.count}`));

  return (
    <Col gap={16}>
      <SoftCard style={{ paddingVertical: 6, gap: 0 }}>
        <Row gap={12}>
          <FormulaInput value={formula} onChange={onFormula} label={t('tl.chem.formula')} />
          <T size={16} lh={21} w="800" color={p.sub} style={{ maxWidth: '50%', textAlign: 'right' }}>
            {substanceName(formula, t) ?? ''}
          </T>
        </Row>
        {!result?.ok ? (
          <T size={15} lh={21} w="800" color={result ? c.no : p.sub} accessibilityLiveRegion="polite" style={{ paddingBottom: 8 }}>
            {result ? chemProblem(result.error, t) : t('tl.chem.typeFormula')}
          </T>
        ) : null}
      </SoftCard>
      <Stage height={300}>
        <View accessible accessibilityRole="image" accessibilityLabel={result?.ok ? t('tl.chem.stack', { f: prettyFormula(formula), m: exact }) : t('tl.chem.typeFormula')} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
          <View key={settled ?? ''} style={{ flexDirection: 'column-reverse', gap: 2, marginBottom: 2 }}>
            {lines.map((l, i) => (
              <Block key={l.symbol} index={i} text={count(l)} height={height(l)} colour={colour(i)} />
            ))}
          </View>
          <View style={{ width: 194, height: 14, borderRadius: 7, backgroundColor: '#FFC93C', boxShadow: '0 4px 0 0 #d9a313' }} />
          <View style={{ width: 258, height: 92, marginTop: 4, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: '#7c4dff', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ minWidth: 212, height: 56, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#14142b', alignItems: 'center', justifyContent: 'center' }}>
              <T size={25} lh={34} w="900" color="#b8ffcf" maxFontSizeMultiplier={1} style={{ fontVariant: ['tabular-nums'] }}>
                {`${reading} g/mol`}
              </T>
            </View>
          </View>
        </View>
      </Stage>
      {lines.length > 0 ? (
        <SoftCard style={{ paddingVertical: 4, gap: 0 }}>
          {lines.map((l, i) => {
            const el = elementName(getElementBySymbol(l.symbol)!, lang);
            const sum = `${l.count} × ${num(String(l.atomicMass))}`;
            return (
              <Row key={l.symbol} gap={10} accessible accessibilityLabel={`${el}: ${sum} = ${num(l.subtotal.toFixed(3))}`} style={{ minHeight: 48, borderBottomWidth: i === lines.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                <View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: colour(i) }} />
                <T size={16} lh={22} w="800" style={{ flex: 1 }}>
                  {el}
                </T>
                <T size={15} lh={20} w="700" color={p.sub}>
                  {sum}
                </T>
                <T size={17} lh={23} w="900" style={{ minWidth: 70, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
                  {num(l.subtotal.toFixed(3))}
                </T>
              </Row>
            );
          })}
        </SoftCard>
      ) : null}
      {result?.ok && (result.value.approximate || /[(\[]/.test(formula)) ? (
        <T size={15} lh={21} w="700" color={p.sub}>
          {t(result.value.approximate ? 'tl.chem.approx' : 'tl.chem.inside')}
        </T>
      ) : null}
      {result?.ok ? (
        <Row gap={18} style={{ justifyContent: 'center' }}>
          <Quiet label={t('tl.chem.toMoles')} onPress={onMoles} />
          <Quiet label={copied ? t('tl.copied') : t('tl.copy')} onPress={() => copy(`${prettyFormula(formula)}: ${exact} g/mol`)} />
        </Row>
      ) : null}
      <Row gap={8} wrap accessibilityLabel={t('tl.chem.examples')}>
        {SUBSTANCES.filter((x) => x !== formula).map((x) => (
          <Pressable key={x} accessibilityRole="button" accessibilityLabel={t('tl.chem.use', { x })} onPress={() => onFormula(x)} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: p.card }}>
            <T size={15} lh={21} w="900" color={s.ink}>
              {prettyFormula(x)}
            </T>
          </Pressable>
        ))}
      </Row>
    </Col>
  );
}
