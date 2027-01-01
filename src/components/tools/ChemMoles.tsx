import { useEffect, useState } from 'react';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';

import { Col, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { openTutorWith } from '@/lib/tutor-handoff';
import { safeMolarMass } from '@/studytools/chemistry/formula';
import { AVOGADRO, RELATIONS, solveMole, VARIABLE_INFO, type MoleInput, type MoleRelation, type MoleVariable } from '@/studytools/chemistry/moles';
import { prettyFormula } from '@/studytools/chemistry/pretty';
import { chemProblem } from '@/studytools/chemistry/problem';
import { formatNumber } from '@/studytools/math/format';

import { FormulaInput } from './ChemMolar';
import { ChipRow, Quiet, Stage, toolInk, useNum } from './ToolKit';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const FLASK = 'M152 98v52L84 236q-6 16 12 16h166q18 0 12-16l-68-86V98z';
const GRAINS = [[170, 30], [182, 44], [174, 60], [186, 74], [178, 90], [168, 48], [184, 58], [172, 78]];
const DW = 358;

/** 1.504 × 10²³ for the numbers nobody can count, plain digits for the rest. */
export function bigNumber(v: number, digits = 4): string {
  if (v !== 0 && (Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3)) {
    const [m, e] = v.toExponential(digits - 1).split('e');
    const power = [...String(Number(e))].map((ch) => (ch === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(ch)])).join('');
    return `${m.replace(/\.?0+$/, '')} × 10${power}`;
  }
  return formatNumber(Number(v.toPrecision(digits + 1)), digits + 1);
}

function Grain({ x, y, index, play }: { x: number; y: number; index: number; play: string }) {
  const calm = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (calm || !play) return;
    v.value = 0;
    v.value = withDelay(500 + index * 90, withSequence(...[0, 1, 2].flatMap(() => [withTiming(0, { duration: 0 }), withTiming(1, { duration: 560, easing: Easing.in(Easing.quad) })])));
  }, [calm, index, play, v]);
  const anim = useAnimatedStyle(() => ({ opacity: v.value > 0.02 && v.value < 0.96 ? 1 : 0, transform: [{ translateY: v.value * 120 }] }));
  return <Animated.View style={[{ position: 'absolute', left: x - 5, top: y - 5, width: 10, height: 10, borderRadius: 5, backgroundColor: '#ffffff', borderWidth: 2, borderColor: '#8e7bd6' }, anim]} />;
}

/** A spoon of powder tipped into a flask, each time there is a new answer. */
function Flask({ play, wet, label }: { play: string; wet: boolean; label: string }) {
  const c = toolInk();
  const calm = useReducedMotion();
  const { width } = useWindowDimensions();
  const scale = Math.min(1.15, (Math.min(width, 640) - 32) / DW);
  const fill = useSharedValue(calm && play ? 1 : 0);
  const spoon = useSharedValue(0);
  useEffect(() => {
    if (calm || !play) {
      fill.value = play ? 1 : 0;
      return;
    }
    fill.value = 0;
    fill.value = withDelay(700, withTiming(1, { duration: 1700, easing: Easing.linear }));
    spoon.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 350 }), withDelay(1900, withTiming(2, { duration: 350 })));
  }, [calm, fill, play, spoon]);
  const level = useAnimatedProps(() => ({ d: `M60 ${262 - 52 * fill.value}q60 -22 119 -22t119 22V260H60z` }));
  const tip = useAnimatedStyle(() => ({ opacity: spoon.value > 1 ? 2 - spoon.value : 1, transform: [{ translateX: Math.max(0, spoon.value - 1) * 60 }, { translateY: Math.max(0, spoon.value - 1) * -30 }, { rotate: `${-9 * Math.min(1, spoon.value)}deg` }] }));
  return (
    <Stage height={258}>
      <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ position: 'absolute', left: '50%', bottom: 0, width: DW, height: 258, marginLeft: -DW / 2, transform: [{ scale }], transformOrigin: 'bottom' }}>
        <Svg width={DW} height={258}>
          <Defs>
            <ClipPath id="flask">
              <Path d={FLASK} />
            </ClipPath>
          </Defs>
          <Path d={FLASK} fill={c.glassFill} />
          <G clipPath="url(#flask)">
            <AnimatedPath animatedProps={level} fill={wet ? '#8fd0ff' : '#cbbdf6'} />
          </G>
          <Path d="M152 98v52L84 236q-6 16 12 16h166q18 0 12-16l-68-86V98M142 98h74" fill="none" stroke={c.glass} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        {GRAINS.map(([x, y], i) => (
          <Grain key={i} x={x} y={y} index={i} play={play} />
        ))}
        {calm ? null : (
          <Animated.View style={[{ position: 'absolute', left: 150, top: 0, width: 130, height: 46, transformOrigin: '120px 4px' }, tip]}>
            <Svg width={130} height={46} viewBox="150 0 130 46">
              <Path d="M196 18l74-14" stroke="#8e7bd6" strokeWidth={8} strokeLinecap="round" />
              <Path d="M160 14q20-14 40 0 2 20-18 22-20-2-22-22z" fill="#d9d5ea" stroke="#8e7bd6" strokeWidth={4} />
              <Circle cx={180} cy={14} r={6} fill="#ffffff" />
            </Svg>
          </Animated.View>
        )}
      </View>
    </Stage>
  );
}

/** How the answer is worked out, left to right. "NA" stands for the Avogadro constant. */
const SUMS: Record<MoleRelation, Partial<Record<MoleVariable, [MoleVariable, '÷' | '×', MoleVariable | 'NA']>>> = {
  mass: { n: ['m', '÷', 'M'], m: ['n', '×', 'M'], M: ['m', '÷', 'n'] },
  particles: { n: ['N', '÷', 'NA'], N: ['n', '×', 'NA'] },
  concentration: { c: ['n', '÷', 'V'], n: ['c', '×', 'V'], V: ['n', '÷', 'c'] },
};
const COLOURS: Record<MoleVariable, string> = { m: '#c2183f', M: '#1f5fd0', n: '#0c6b35', N: '#a34a00', c: '#6a2fd0', V: '#0b6b7a' };
const START: Partial<Record<MoleVariable, string>> = { m: '25', n: '0.5', N: '3.011e23', c: '2', V: '250' };

export function ChemMoles({ formula, onFormula }: { formula: string; onFormula: (f: string) => void }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const num = useNum();
  const [relation, setRelation] = useState<MoleRelation>('mass');
  const [target, setTarget] = useState<MoleVariable>('n');
  const [texts, setTexts] = useState<Partial<Record<MoleVariable, string>>>(() => Object.fromEntries(Object.entries(START).map(([k, v]) => [k, num(v)])));
  const [units, setUnits] = useState<Partial<Record<MoleVariable, string>>>({ V: 'mL' });
  /** The molar mass comes from the formula until the student types one. */
  const [ownMass, setOwnMass] = useState<string | null>(null);

  const mass = formula.trim() === '' ? null : safeMolarMass(formula);
  const textOf = (v: MoleVariable) => (v === 'M' ? (ownMass ?? (mass?.ok ? num(String(Number(mass.value.total.toFixed(3)))) : '')) : (texts[v] ?? ''));
  const unitOf = (v: MoleVariable) => units[v] ?? VARIABLE_INFO[v].units[0].id;
  const unitText = (v: MoleVariable) => (v === 'N' ? '' : unitOf(v).replace('m3', 'm³'));
  const inputs: Partial<Record<MoleVariable, MoleInput>> = {};
  for (const v of RELATIONS[relation].variables) {
    if (v === target) continue;
    const raw = textOf(v).replace(',', '.').trim();
    if (raw !== '' && Number.isFinite(Number(raw))) inputs[v] = { value: Number(raw), unit: unitOf(v) };
  }
  const result = solveMole(relation, target, inputs, unitOf(target));
  const [first, sign, second] = SUMS[relation][target]!;
  const missing = [first, second].some((v) => v !== 'NA' && inputs[v] === undefined);
  const answer = result.ok ? num(bigNumber(result.value)) : '';

  // How many moles there are, whatever was asked, to say how many particles that is.
  const inBase = (v: MoleVariable) => (inputs[v] ? inputs[v]!.value * (VARIABLE_INFO[v].units.find((u) => u.id === inputs[v]!.unit)?.factor ?? 1) : undefined);
  const moles = result.ok ? (target === 'n' ? result.value * (VARIABLE_INFO.n.units.find((u) => u.id === unitOf('n'))?.factor ?? 1) : inBase('n')) : undefined;

  const cycle = (v: MoleVariable) => {
    const all = VARIABLE_INFO[v].units;
    haptic.select();
    setUnits((u) => ({ ...u, [v]: all[(all.findIndex((x) => x.id === unitOf(v)) + 1) % all.length].id }));
  };
  const unitButton = (v: MoleVariable, own: boolean) =>
    VARIABLE_INFO[v].units.length > 1 ? (
      <Pressable accessibilityRole="button" accessibilityLabel={t('tl.chem.unit', { name: t(`tl.chem.v.${v}`), unit: unitText(v) })} onPress={() => cycle(v)} hitSlop={6} style={{ minHeight: 34, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center', backgroundColor: own ? 'rgba(255,255,255,.55)' : s.track }}>
        <T size={14} lh={19} w="900" color={own ? '#0c5f2c' : s.ink} maxFontSizeMultiplier={1.1}>
          {unitText(v)}
        </T>
      </Pressable>
    ) : (
      <T size={14} lh={34} w="800" color={p.sub}>
        {unitText(v)}
      </T>
    );
  const box = (v: MoleVariable | 'NA') => {
    if (v === 'NA')
      return (
        <View accessible accessibilityLabel={t('tl.chem.oneMole', { n: num(bigNumber(AVOGADRO)) })} style={{ flex: 1, minHeight: 112, borderRadius: 18, padding: 6, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: s.track }}>
          <T size={17} lh={23} w="900" center>
            {num(bigNumber(AVOGADRO))}
          </T>
        </View>
      );
    const label = t(`tl.chem.v.${v}`);
    const text = textOf(v);
    return (
      <View style={{ flex: 1, minHeight: 112, borderRadius: 18, paddingHorizontal: 4, paddingVertical: 8, alignItems: 'center', justifyContent: 'space-between', backgroundColor: p.card, boxShadow: `0 4px 0 0 ${s.lip}`, marginBottom: 4 }}>
        <T size={14} lh={18} w="700" center color={p.sub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {label}
        </T>
        <TextInput
          value={text}
          onChangeText={(x) => {
            const clean = x.replace(/[^0-9eE.,+\-]/g, '');
            if (v === 'M') setOwnMass(clean);
            else setTexts((all) => ({ ...all, [v]: clean }));
          }}
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
          maxLength={14}
          placeholder="?"
          placeholderTextColor={p.sub}
          accessibilityLabel={`${label}, ${unitText(v)}`}
          maxFontSizeMultiplier={1.1}
          style={{ alignSelf: 'stretch', minHeight: 40, padding: 0, textAlign: 'center', fontFamily: 'NunitoSans_900Black', fontSize: text.length > 7 ? 16 : text.length > 5 ? 19 : 23, color: p.card === '#ffffff' ? COLOURS[v] : p.text }}
        />
        {unitButton(v, false)}
      </View>
    );
  };
  const op = (x: string) => (
    <T size={24} lh={30} w="900">
      {x}
    </T>
  );
  const f = mass?.ok ? prettyFormula(formula.trim()) : '';

  return (
    <Col gap={16}>
      <ChipRow
        label={t('tl.chem.from')}
        value={relation}
        onChange={(r) => {
          setRelation(r);
          setTarget(r === 'concentration' ? 'c' : 'n');
        }}
        items={[
          { key: 'mass', label: t('tl.chem.fromMass') },
          { key: 'particles', label: t('tl.chem.fromParticles') },
          { key: 'concentration', label: t('tl.chem.inSolution') },
        ]}
      />
      <Flask play={result.ok ? `${relation}${target}${answer}` : ''} wet={relation === 'concentration'} label={result.ok ? t('tl.chem.flask', { n: `${moles === undefined ? answer : num(bigNumber(moles))} mol` }) : t('tl.chem.flaskEmpty')} />
      <Row gap={6}>
        {box(first)}
        {op(sign)}
        {box(second)}
        {op('=')}
        <View accessible={false} style={{ flex: 1, minHeight: 112, borderRadius: 18, paddingHorizontal: 4, paddingVertical: 8, alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.okBg, boxShadow: `0 4px 0 0 ${c.okLip}`, marginBottom: 4 }}>
          <T size={14} lh={18} w="700" center color={c.ok} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {t(`tl.chem.v.${target}`)}
          </T>
          <T size={answer.length > 8 ? 15 : answer.length > 5 ? 19 : 23} lh={30} w="900" center color={c.ok} accessibilityLiveRegion="polite" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>
            {answer || '?'}
          </T>
          {unitButton(target, true)}
        </View>
      </Row>
      {!result.ok ? (
        <T size={15} lh={21} w="800" color={missing ? p.sub : c.no} accessibilityRole="alert">
          {t(missing ? 'tl.chem.fill' : 'tl.chem.positive')}
        </T>
      ) : null}
      <Col gap={6}>
        <T size={16} lh={22} w="900">
          {t('tl.chem.find')}
        </T>
        <ChipRow label={t('tl.chem.find')} value={target} onChange={setTarget} items={RELATIONS[relation].variables.map((v) => ({ key: v, label: t(`tl.chem.v.${v}`) }))} />
      </Col>
      {relation === 'mass' ? (
        <SoftCard style={{ paddingVertical: 6, gap: 0 }}>
          <T size={14} lh={19} w="700" color={p.sub}>
            {t('tl.chem.substance')}
          </T>
          <FormulaInput
            value={formula}
            onChange={(x) => {
              onFormula(x);
              setOwnMass(null);
            }}
            label={t('tl.chem.formula')}
            size={24}
          />
          {mass && !mass.ok ? (
            <T size={15} lh={21} w="800" color={c.no} style={{ paddingBottom: 8 }}>
              {chemProblem(mass.error, t)}
            </T>
          ) : null}
        </SoftCard>
      ) : null}
      {moles !== undefined && target !== 'N' && relation !== 'particles' ? (
        <SoftCard style={{ paddingVertical: 8 }}>
          <Row gap={12} style={{ minHeight: 50 }}>
            <ArtIcon name="chemistry" size={44} />
            <T size={16} lh={22} w="800" style={{ flex: 1 }}>
              {relation === 'mass' && f && ownMass === null ? t('tl.chem.particlesOf', { n: num(bigNumber(moles * AVOGADRO)), f }) : t('tl.chem.particles', { n: num(bigNumber(moles * AVOGADRO)) })}
            </T>
          </Row>
        </SoftCard>
      ) : null}
      <Quiet label={t('tl.chem.why')} onPress={() => openTutorWith(t('tl.chem.askWhy'))} />
    </Col>
  );
}
