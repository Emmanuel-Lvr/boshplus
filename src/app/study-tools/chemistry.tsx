import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Platform, ScrollView, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Chip, Col, Field, Hero, IconBtn, Ico, K, KCard, KPill, List, Ms, Note, Row, RowI, Sect, Seg, T, kp, tint } from '@/components/kit';
import { ELEMENT_TONE } from '@/components/studytools/elementColors';
import { CopyButton, ToolScreen, useCopy, useToolUsed } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { openTutorWith } from '@/lib/tutor-handoff';
import { balanceEquation } from '@/studytools/chemistry/balance';
import { getElementBySymbol } from '@/studytools/chemistry/elements';
import { safeMolarMass } from '@/studytools/chemistry/formula';
import { AVOGADRO, RELATIONS, solveMole, VARIABLE_INFO, type MoleInput, type MoleRelation, type MoleVariable } from '@/studytools/chemistry/moles';
import { prettyEquation, prettyFormula as pretty } from '@/studytools/chemistry/pretty';
import { recordLab } from '@/studytools/game/store';
import { formatNumber } from '@/studytools/math/format';

type Tab = 'mass' | 'balance' | 'moles';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const mono = (size = 15) => ({ fontFamily: MONO, fontWeight: '800' as const, fontSize: size });

/** A message under a calculator: what to type, or what went wrong. */
function Problem({ children }: { children: string }) {
  const p = kp();
  return (
    <View accessibilityRole="alert" style={{ borderRadius: 16, padding: 12, backgroundColor: p.roseBg, flexDirection: 'row', gap: 8 }}>
      <Ms name="error" fill size={20} color={p.roseInk} />
      <T k="sm" w="700" color={p.roseInk} style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  );
}

function Examples({ items, onPick, format }: { items: string[]; onPick: (x: string) => void; format: (x: string) => string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }} accessibilityRole="toolbar" accessibilityLabel="Try one">
      {items.map((x) => (
        <Chip key={x} label={format(x)} onPress={() => onPick(x)} accessibilityLabel={`Use ${x}`} />
      ))}
    </ScrollView>
  );
}

const SHARE_COLOURS = [K.gold, '#EC4899', K.mint, K.blue, K.violet, K.orange];

/* ------------------------------------------------------------------ molar mass */

function MolarMassTab({ initial }: { initial: string }) {
  const p = kp();
  const [text, setText] = useState(initial);
  const result = useMemo(() => (text.trim() === '' ? null : safeMolarMass(text)), [text]);
  const { copied, copy } = useCopy();
  // Counted once the student stops typing, so "C", "C6", "C6H" on the way to C6H12O6 are not three molar masses.
  const settled = result?.ok ? result.value.formula : null;
  useEffect(() => {
    if (!settled) return;
    const id = setTimeout(() => recordLab('molar', settled), 1200);
    return () => clearTimeout(id);
  }, [settled]);
  const total = result?.ok ? result.value.total : 0;
  const shares = result?.ok ? result.value.lines.map((l, i) => ({ symbol: l.symbol, pct: total > 0 ? (l.subtotal / total) * 100 : 0, colour: SHARE_COLOURS[i % SHARE_COLOURS.length] })) : [];
  const totalText = result?.ok ? formatNumber(Number(total.toFixed(3)), 8) : '';
  return (
    <Col gap={16}>
      <Col gap={8}>
        <T k="lbl">Chemical formula</T>
        <Field value={text} onChangeText={setText} placeholder="e.g. Ca(OH)2" maxLength={60} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Chemical formula" style={[mono(16), { borderColor: result !== null && !result.ok ? K.rose : p.field }]} />
        <Examples items={['H2O', 'CO2', 'NaCl', 'H2SO4', 'CaCO3', 'C6H12O6', 'CuSO4.5H2O']} onPick={setText} format={pretty} />
      </Col>
      {result === null ? <Note icon="info">Type a formula. Use capital letters for each element (Na, Cl), numbers for counts, and brackets for groups.</Note> : null}
      {result && !result.ok ? <Problem>{result.error}</Problem> : null}
      {result?.ok ? (
        <>
          <Hero style={{ gap: 10 }}>
            <Row between>
              <T k="tag" color={K.gold}>
                Molar mass of {pretty(result.value.formula)}
              </T>
              <IconBtn icon={copied ? 'check' : 'content_copy'} size={20} color="#fff" label="Copy the answer" onPress={() => copy(`${result.value.formula}: ${totalText} g/mol`)} />
            </Row>
            <Row gap={8} style={{ alignItems: 'baseline' }}>
              <T k="hero" color="#fff" accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ flexShrink: 1 }}>
                {totalText}
              </T>
              <T k="h3" color="#fff">
                g/mol
              </T>
            </Row>
            <View accessible accessibilityRole="image" accessibilityLabel={`Share of the mass: ${shares.map((x) => `${x.symbol} ${Math.round(x.pct)}%`).join(', ')}`} style={{ flexDirection: 'row', height: 16, borderRadius: 999, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.18)' }}>
              {shares.map((x) => (
                <View key={x.symbol} style={{ width: `${x.pct}%`, height: '100%', backgroundColor: x.colour }} />
              ))}
            </View>
            <Row gap={12} wrap>
              {shares.map((x) => (
                <Row key={x.symbol} gap={6}>
                  <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: x.colour }} />
                  <T k="sm" color="#c9ceff">
                    {x.symbol} {x.pct < 1 ? '<1' : Math.round(x.pct)}%
                  </T>
                </Row>
              ))}
            </Row>
          </Hero>

          <Col gap={8}>
            <Sect
              title="Breakdown"
              right={
                <T k="tag" color={p.sub}>
                  Atoms × mass
                </T>
              }
            />
            <List>
              {result.value.lines.map((l) => {
                const el = getElementBySymbol(l.symbol);
                const c = tint(el ? ELEMENT_TONE[el.category] : 'grey');
                return (
                  <RowI key={l.symbol} accessibilityLabel={`${l.name}: ${l.count} times ${l.atomicMass}, ${formatNumber(Number(l.subtotal.toFixed(3)), 8)}`}>
                    <Ico size="sm" bg={c.bg}>
                      <T k="lbl" color={c.fg}>
                        {l.symbol}
                      </T>
                    </Ico>
                    <Col f1>
                      <T k="b" w="800">
                        {l.name}
                      </T>
                      <T k="sm" color={p.sub} style={{ fontFamily: MONO }}>
                        {l.count} × {l.atomicMass}
                        {l.approximate ? '*' : ''}
                      </T>
                    </Col>
                    <T k="lbl" style={{ fontFamily: MONO }}>
                      {formatNumber(Number(l.subtotal.toFixed(3)), 8)}
                    </T>
                  </RowI>
                );
              })}
              <RowI last bg={p.halo}>
                <T k="b" w="900" style={{ flex: 1 }}>
                  Total
                </T>
                <T k="b" w="900" style={{ fontFamily: MONO }}>
                  {totalText} g/mol
                </T>
              </RowI>
            </List>
            {result.value.approximate ? <Note icon="info">* This element has no standard atomic weight, so the mass number of its longest-lived isotope was used. The result is approximate.</Note> : null}
            {/\(/.test(result.value.formula) ? <Note icon="lightbulb">A number after a bracket multiplies everything inside it.</Note> : null}
          </Col>
        </>
      ) : null}
    </Col>
  );
}

/* ------------------------------------------------------------------ balancer */

function BalanceTab() {
  const p = kp();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const result = useMemo(() => (submitted.trim() === '' ? null : balanceEquation(submitted)), [submitted]);
  const balancedText = result?.ok ? result.balanced : null;
  useEffect(() => {
    if (balancedText) recordLab('balance', balancedText);
  }, [balancedText]);
  const run = () => setSubmitted(text);
  return (
    <Col gap={16}>
      <Col gap={8}>
        <T k="lbl">Chemical equation</T>
        <Field value={text} onChangeText={setText} onSubmitEditing={run} placeholder="H2 + O2 -> H2O" maxLength={160} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Chemical equation" style={mono(15)} />
        <Examples
          items={['H2 + O2 -> H2O', 'N2 + H2 -> NH3', 'C3H8 + O2 -> CO2 + H2O', 'Fe + O2 -> Fe2O3', 'Al + HCl -> AlCl3 + H2']}
          onPick={(ex) => {
            setText(ex);
            setSubmitted(ex);
          }}
          format={(ex) => prettyEquation(ex.replace('->', '→'))}
        />
        <T k="sm" color={p.sub}>
          Write the arrow as -&gt; or =. Use + between substances. Charges (ions) are not supported.
        </T>
      </Col>
      <Btn icon="balance" label="Balance equation" tone={text.trim() === '' ? 'off' : 'primary'} disabled={text.trim() === ''} onPress={run} />
      {result && !result.ok ? <Problem>{result.error}</Problem> : null}
      {result?.ok ? (
        <KCard style={{ gap: 10 }}>
          <Row between>
            <Row gap={8}>
              <Ico size="sm" icon="balance" tone="violet" iconFill={false} />
              <T k="b" w="800">
                Balanced equation
              </T>
            </Row>
            <KPill upper tone="mint" icon="check_circle" label="Balanced!" />
          </Row>
          <T k="sm" color={p.sub} style={{ fontFamily: MONO }}>
            {submitted}
          </T>
          <T k="h3" color={p.primary} accessibilityLiveRegion="polite" accessibilityLabel={`Balanced equation: ${result.balanced}`}>
            {prettyEquation(result.balanced)}
          </T>
          <Row gap={6} wrap>
            {result.checks.map((c) => (
              <KPill key={c.element} tone="grey" icon="check_circle" label={`${c.element}: ${c.left} = ${c.right}`} />
            ))}
          </Row>
          <T k="lbl">How it was balanced</T>
          {result.steps.map((st, i) => (
            <Row key={i} gap={10} top>
              <Ico size="sm" round fill="violet">
                <T k="lbl" color="#fff">
                  {i + 1}
                </T>
              </Ico>
              <T k="sm" style={{ flex: 1 }}>
                {st}
              </T>
            </Row>
          ))}
          <CopyButton text={result.balanced} label="Copy equation" />
        </KCard>
      ) : null}
    </Col>
  );
}

/* ------------------------------------------------------------------ moles */

const RELATION_ITEMS: { key: MoleRelation; label: string }[] = [
  { key: 'mass', label: 'Mass' },
  { key: 'particles', label: 'Particles' },
  { key: 'concentration', label: 'Concentration' },
];

function UnitChips({ variable, value, onChange }: { variable: MoleVariable; value: string; onChange: (id: string) => void }) {
  const units = VARIABLE_INFO[variable].units;
  if (units.length === 1)
    return (
      <T k="sm" w="800" color={kp().sub}>
        {units[0].label}
      </T>
    );
  return (
    <Row gap={8} wrap>
      {units.map((u) => (
        <Chip key={u.id} label={u.label} on={u.id === value} onPress={() => onChange(u.id)} accessibilityLabel={`Unit ${u.label}`} />
      ))}
    </Row>
  );
}

function MolesTab() {
  const p = kp();
  const [relation, setRelation] = useState<MoleRelation>('mass');
  const def = RELATIONS[relation];
  const [target, setTarget] = useState<MoleVariable>('n');
  const [values, setValues] = useState<Partial<Record<MoleVariable, { text: string; unit: string }>>>({});
  const [outUnit, setOutUnit] = useState<string>('');
  const [formula, setFormula] = useState('');
  const [calculated, setCalculated] = useState(false);

  const chooseRelation = (r: MoleRelation) => {
    setRelation(r);
    setTarget(RELATIONS[r].variables[0]);
    setOutUnit('');
    setCalculated(false);
  };
  const chooseTarget = (v: MoleVariable) => {
    setTarget(v);
    setOutUnit('');
    setCalculated(false);
  };
  const set = (v: MoleVariable, patch: Partial<{ text: string; unit: string }>) => {
    setCalculated(false);
    setValues((all) => ({ ...all, [v]: { text: all[v]?.text ?? '', unit: all[v]?.unit ?? VARIABLE_INFO[v].units[0].id, ...patch } }));
  };

  const fromFormula = formula.trim() === '' ? null : safeMolarMass(formula);
  const inputs: Partial<Record<MoleVariable, MoleInput>> = {};
  for (const v of def.variables) {
    if (v === target) continue;
    const raw = values[v];
    const n = raw && raw.text.trim() !== '' ? Number(raw.text.replace(',', '.')) : Number.NaN;
    if (raw && Number.isFinite(n)) inputs[v] = { value: n, unit: raw.unit };
  }
  const result = calculated ? solveMole(relation, target, inputs, outUnit || undefined) : null;
  const needed = def.variables.filter((v) => v !== target);
  const ready = needed.every((v) => inputs[v] !== undefined);

  return (
    <Col gap={16}>
      <Seg items={RELATION_ITEMS} value={relation} onChange={chooseRelation} accessibilityLabel="What to calculate" />
      <KCard tight style={{ gap: 4 }}>
        <T k="tag" color={p.sub}>
          {def.title}
        </T>
        <T k="h2" color={p.primary}>
          {def.equation}
        </T>
        {relation === 'particles' ? (
          <T k="sm" color={p.sub}>
            N_A = {AVOGADRO.toExponential(8).replace('e+', ' × 10^')} mol⁻¹ (Avogadro constant)
          </T>
        ) : null}
      </KCard>

      <Col gap={8}>
        <T k="lbl">Find</T>
        <Row gap={8} wrap>
          {def.variables.map((v) => (
            <Chip key={v} label={`${v} · ${VARIABLE_INFO[v].name}`} on={v === target} onPress={() => chooseTarget(v)} accessibilityLabel={`Find ${VARIABLE_INFO[v].name}`} />
          ))}
        </Row>
      </Col>

      {needed.map((v) => (
        <Col key={v} gap={8}>
          <T k="lbl">
            {VARIABLE_INFO[v].name} ({v})
          </T>
          <Field value={values[v]?.text ?? ''} onChangeText={(x) => set(v, { text: x.replace(/[^0-9eE.,+\-]/g, '') })} keyboardType="numbers-and-punctuation" placeholder={`${VARIABLE_INFO[v].name} (${v})`} maxLength={20} accessibilityLabel={`${VARIABLE_INFO[v].name} (${v})`} />
          <UnitChips variable={v} value={values[v]?.unit ?? VARIABLE_INFO[v].units[0].id} onChange={(u) => set(v, { unit: u })} />
          {v === 'M' ? (
            <KCard tight flat style={{ gap: 8 }}>
              <Field value={formula} onChangeText={setFormula} placeholder="or type a formula, e.g. H2O" maxLength={40} autoCapitalize="none" accessibilityLabel="Formula to get the molar mass from" style={mono(15)} />
              {fromFormula && !fromFormula.ok ? <Problem>{fromFormula.error}</Problem> : null}
              {fromFormula?.ok ? <Btn sm tone="soft" label={`Use M = ${formatNumber(Number(fromFormula.value.total.toFixed(3)), 8)} g/mol`} onPress={() => set('M', { text: String(Number(fromFormula.value.total.toFixed(3))), unit: 'g/mol' })} /> : null}
            </KCard>
          ) : null}
        </Col>
      ))}

      {VARIABLE_INFO[target].units.length > 1 ? (
        <Col gap={8}>
          <T k="lbl">Answer in</T>
          <UnitChips
            variable={target}
            value={outUnit || VARIABLE_INFO[target].units[0].id}
            onChange={(u) => {
              setOutUnit(u);
              setCalculated(false);
            }}
          />
        </Col>
      ) : null}

      <Btn icon="calculate" label="Calculate" tone={ready ? 'primary' : 'off'} disabled={!ready} onPress={() => setCalculated(true)} />
      {!ready ? (
        <T k="sm" color={p.sub}>
          Enter {needed.map((v) => VARIABLE_INFO[v].name.toLowerCase()).join(' and ')} to calculate the {VARIABLE_INFO[target].name.toLowerCase()}.
        </T>
      ) : null}

      {result && !result.ok ? <Problem>{result.error}</Problem> : null}
      {result?.ok ? (
        <KCard style={{ gap: 8 }}>
          <Row gap={8}>
            <Ico size="sm" icon="scale" tone="orange" iconFill={false} />
            <T k="b" w="800">
              Working
            </T>
          </Row>
          <T k="b" w="800" style={{ fontFamily: MONO }}>
            {result.formula}
          </T>
          <T k="sm" color={p.sub}>
            Given: {result.substitution}
          </T>
          <View style={{ borderRadius: 16, padding: 12, backgroundColor: p.tint }}>
            <T k="h2" color={p.onTint} accessibilityLiveRegion="polite">
              {result.text}
            </T>
          </View>
          <CopyButton text={result.text} label="Copy answer" />
        </KCard>
      ) : null}
    </Col>
  );
}

/* ------------------------------------------------------------------ screen */

export default function ChemistryScreen() {
  useToolUsed('chemistry');
  const router = useRouter();
  const p = kp();
  const params = useLocalSearchParams<{ formula?: string; tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'balance' || params.tab === 'moles' ? params.tab : 'mass');
  const related = [
    { art: 'periodic-table' as const, title: 'Periodic Table', body: 'Look up atomic masses and properties', go: () => router.push('/study-tools/periodic-table') },
    { art: 'formulas' as const, title: 'Chemistry formulas', body: 'Moles, concentration, gas laws, pH', go: () => router.push({ pathname: '/study-tools/formulas', params: { subject: 'chemistry' } }) },
    { art: 'unit-converter' as const, title: 'Mass and volume conversions', body: 'g, kg, mg and L, mL, dm³', go: () => router.push({ pathname: '/study-tools/unit-converter', params: { category: 'mass' } }) },
  ];

  return (
    <ToolScreen tool="chemistry" title="Chemistry Toolkit" subtitle="Molar mass, equations and moles">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <Seg
          items={[
            { key: 'mass' as const, label: 'Molar mass' },
            { key: 'balance' as const, label: 'Balance' },
            { key: 'moles' as const, label: 'Moles' },
          ]}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Tool"
        />

        {tab === 'mass' ? <MolarMassTab initial={params.formula ?? ''} /> : null}
        {tab === 'balance' ? <BalanceTab /> : null}
        {tab === 'moles' ? <MolesTab /> : null}

        <Col gap={8}>
          <Sect title="More In The Toolkit" />
          <List>
            {related.map((l, i) => (
              <RowI key={l.title} last={i === related.length - 1} onPress={l.go} accessibilityRole="button" accessibilityLabel={`${l.title}. ${l.body}`}>
                <ArtIcon name={l.art} size={40} />
                <Col f1>
                  <T k="b" w="800">
                    {l.title}
                  </T>
                  <T k="sm" color={p.sub}>
                    {l.body}
                  </T>
                </Col>
                <Ms name="chevron_right" color={p.mute} />
              </RowI>
            ))}
          </List>
        </Col>

        <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => openTutorWith('Why do chemists count in moles? Explain simply, with one everyday example and one exam-style example.')} accessibilityRole="button" accessibilityLabel="Ask Ollie why chemists count in moles">
          <Row gap={12}>
            <Image source={images.tutorAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
            <T k="b" w="800" color={p.violetInk} style={{ flex: 1 }}>
              Ask Ollie why chemists count in moles
            </T>
            <Ms name="arrow_forward" color={p.violetInk} />
          </Row>
        </KCard>
      </Col>
    </ToolScreen>
  );
}
