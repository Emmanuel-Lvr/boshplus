import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { NewBadge } from '@/components/studytools/lab';
import { Card, Chips, CopyButton, ErrorNote, Field, Note, Segmented, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { Icon } from '@/components/ui/Icon';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { balanceEquation } from '@/studytools/chemistry/balance';
import { safeMolarMass } from '@/studytools/chemistry/formula';
import { AVOGADRO, RELATIONS, solveMole, VARIABLE_INFO, type MoleInput, type MoleRelation, type MoleVariable } from '@/studytools/chemistry/moles';
import { prettyEquation, prettyFormula as pretty } from '@/studytools/chemistry/pretty';
import { recordLab } from '@/studytools/game/store';
import { formatNumber } from '@/studytools/math/format';
import { colors } from '@/theme';

type Tab = 'mass' | 'balance' | 'moles';

/* ------------------------------------------------------------------ molar mass */

function MolarMassTab({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const result = useMemo(() => (text.trim() === '' ? null : safeMolarMass(text)), [text]);
  // Counted once the student stops typing, so "C", "C6", "C6H" on the way to C6H12O6 are not three molar masses.
  const settled = result?.ok ? result.value.formula : null;
  useEffect(() => {
    if (!settled) return;
    const id = setTimeout(() => recordLab('molar', settled), 1200);
    return () => clearTimeout(id);
  }, [settled]);
  return (
    <View className="gap-space-md">
      <Field label="Chemical formula" value={text} onChangeText={setText} placeholder="e.g. Ca(OH)2" maxLength={60} error={result !== null && !result.ok} fontSize={20} />
      <View className="flex-row flex-wrap gap-2">
        {['H2O', 'CO2', 'NaCl', 'Ca(OH)2', 'C6H12O6', 'Al2(SO4)3', 'CuSO4.5H2O'].map((ex) => (
          <Pressable key={ex} accessibilityRole="button" accessibilityLabel={`Use ${ex}`} onPress={() => setText(ex)} className="min-h-[36px] justify-center rounded-full bg-surface-container px-3">
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              {pretty(ex)}
            </Text>
          </Pressable>
        ))}
      </View>
      {result === null ? <Note>Type a formula. Use capital letters for each element (Na, Cl), numbers for counts, and brackets for groups.</Note> : null}
      {result && !result.ok ? <ErrorNote>{result.error}</ErrorNote> : null}
      {result?.ok ? (
        <Card className="gap-space-sm">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Molar mass of {pretty(result.value.formula)}
          </Text>
          <Text variant="display-hero" weight="900" accessibilityLiveRegion="polite" className="text-primary" style={{ fontSize: 36, lineHeight: 44 }}>
            {formatNumber(Number(result.value.total.toFixed(3)), 8)} g/mol
          </Text>
          <View>
            {result.value.lines.map((l) => (
              <View key={l.symbol} className="flex-row items-center justify-between gap-2 border-b border-outline-variant py-2">
                <Text variant="body-md" weight="800" className="w-[34%]">
                  {l.name} ({l.symbol})
                </Text>
                <Text variant="body-sm" className="min-w-0 flex-1 text-right text-on-surface-variant">
                  {l.count} × {l.atomicMass}{l.approximate ? '*' : ''}
                </Text>
                <Text variant="body-md" weight="800" className="w-[24%] text-right">
                  {formatNumber(Number(l.subtotal.toFixed(3)), 8)}
                </Text>
              </View>
            ))}
            <View className="flex-row justify-between pt-2">
              <Text variant="body-md" weight="900">
                Total
              </Text>
              <Text variant="body-md" weight="900">
                {formatNumber(Number(result.value.total.toFixed(3)), 8)} g/mol
              </Text>
            </View>
          </View>
          {result.value.approximate ? <Note>* This element has no standard atomic weight, so the mass number of its longest-lived isotope was used. The result is approximate.</Note> : null}
          <CopyButton text={`${result.value.formula}: ${formatNumber(Number(result.value.total.toFixed(3)), 8)} g/mol`} label="Copy" />
        </Card>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ balancer */

function BalanceTab() {
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const result = useMemo(() => (submitted.trim() === '' ? null : balanceEquation(submitted)), [submitted]);
  const balancedText = result?.ok ? result.balanced : null;
  useEffect(() => {
    if (balancedText) recordLab('balance', balancedText);
  }, [balancedText]);
  const run = () => setSubmitted(text);
  return (
    <View className="gap-space-md">
      <Field label="Chemical equation" value={text} onChangeText={(v) => { setText(v); }} onSubmit={run} placeholder="H2 + O2 -> H2O" maxLength={160} fontSize={18} />
      <View className="flex-row flex-wrap gap-2">
        {['H2 + O2 -> H2O', 'N2 + H2 -> NH3', 'C3H8 + O2 -> CO2 + H2O', 'Fe + O2 -> Fe2O3', 'Al + HCl -> AlCl3 + H2'].map((ex) => (
          <Pressable
            key={ex}
            accessibilityRole="button"
            accessibilityLabel={`Use ${ex}`}
            onPress={() => {
              setText(ex);
              setSubmitted(ex);
            }}
            className="min-h-[36px] justify-center rounded-full bg-surface-container px-3"
          >
            <Text variant="label-md" weight="800" className="text-on-surface-variant">
              {prettyEquation(ex.replace('->', '→'))}
            </Text>
          </Pressable>
        ))}
      </View>
      <TactileButton label="Balance equation" size="md" trailingIcon="balance" onPress={run} disabled={text.trim() === ''} />
      <Text variant="label-sm" className="text-on-surface-variant">
        Write the arrow as -&gt; or =. Use + between substances. Charges (ions) are not supported.
      </Text>
      {result && !result.ok ? <ErrorNote>{result.error}</ErrorNote> : null}
      {result?.ok ? (
        <Card className="gap-space-sm">
          <NewBadge label="Balanced!" />
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Balanced equation
          </Text>
          <Text variant="headline-md" weight="900" accessibilityLiveRegion="polite" className="text-primary" accessibilityLabel={`Balanced equation: ${result.balanced}`}>
            {prettyEquation(result.balanced)}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {result.checks.map((c) => (
              <View key={c.element} className="flex-row items-center gap-1 rounded-full bg-surface-container px-2.5 py-1">
                <Icon name="check_circle" size={14} color={colors.secondary} />
                <Text variant="label-sm" weight="800">
                  {c.element}: {c.left} = {c.right}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="label-md" weight="800" className="pt-1">
            How it was balanced
          </Text>
          {result.steps.map((s, i) => (
            <Text key={i} variant="body-sm" className="text-on-surface-variant">
              {s}
            </Text>
          ))}
          <CopyButton text={result.balanced} label="Copy equation" />
        </Card>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ moles */

const RELATION_CHIPS: { id: MoleRelation; label: string }[] = [
  { id: 'mass', label: 'Mass & moles' },
  { id: 'particles', label: 'Particles & moles' },
  { id: 'concentration', label: 'Concentration' },
];

function UnitChips({ variable, value, onChange }: { variable: MoleVariable; value: string; onChange: (id: string) => void }) {
  const units = VARIABLE_INFO[variable].units;
  if (units.length === 1) return <Text variant="label-md" weight="800" className="text-on-surface-variant">{units[0].label}</Text>;
  return (
    <View className="flex-row flex-wrap gap-1.5">
      {units.map((u) => {
        const selected = u.id === value;
        return (
          <Pressable
            key={u.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Unit ${u.label}`}
            onPress={() => onChange(u.id)}
            className="min-h-[36px] justify-center rounded-full px-3"
            style={{ backgroundColor: selected ? colors['primary-container'] : colors['surface-container'] }}
          >
            <Text variant="label-md" weight="800" style={{ color: selected ? colors['on-primary'] : colors['on-surface'] }}>
              {u.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MolesTab() {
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
    <View className="gap-space-md">
      <Chips label="What to calculate" value={relation} onChange={chooseRelation} options={RELATION_CHIPS} />
      <Card className="gap-1">
        <Text variant="headline-sm">{def.title}</Text>
        <Text variant="headline-md" weight="900" className="text-primary">
          {def.equation}
        </Text>
        <Text variant="label-sm" className="text-on-surface-variant">
          N_A = {AVOGADRO.toExponential(8).replace('e+', ' × 10^')} mol⁻¹ (Avogadro constant)
        </Text>
      </Card>

      <View className="gap-1.5">
        <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
          Find
        </Text>
        <View className="flex-row flex-wrap gap-2">
          {def.variables.map((v) => {
            const selected = v === target;
            return (
              <Pressable
                key={v}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Find ${VARIABLE_INFO[v].name}`}
                onPress={() => chooseTarget(v)}
                className="min-h-[40px] justify-center rounded-full px-4"
                style={{ backgroundColor: selected ? colors['primary-container'] : colors['surface-container-lowest'], boxShadow: selected ? undefined : `0 2px 0 0 ${colors['outline-variant']}` }}
              >
                <Text variant="label-md" weight="800" style={{ color: selected ? colors['on-primary'] : colors['on-surface'] }}>
                  {v} · {VARIABLE_INFO[v].name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {needed.map((v) => (
        <View key={v} className="gap-1.5">
          <Field
            label={`${VARIABLE_INFO[v].name} (${v})`}
            value={values[v]?.text ?? ''}
            onChangeText={(t) => set(v, { text: t.replace(/[^0-9eE.,+\-]/g, '') })}
            keyboardType="decimal-pad"
            placeholder={`${VARIABLE_INFO[v].name} (${v})`}
            maxLength={20}
          />
          <UnitChips variable={v} value={values[v]?.unit ?? VARIABLE_INFO[v].units[0].id} onChange={(u) => set(v, { unit: u })} />
          {v === 'M' ? (
            <View className="gap-1.5 rounded-xl bg-surface-container-low p-2">
              <Field label="Formula to get the molar mass from" value={formula} onChangeText={setFormula} placeholder="or type a formula, e.g. H2O" maxLength={40} autoCapitalize="none" />
              {fromFormula && !fromFormula.ok ? <ErrorNote>{fromFormula.error}</ErrorNote> : null}
              {fromFormula?.ok ? (
                <TactileButton
                  label={`Use M = ${formatNumber(Number(fromFormula.value.total.toFixed(3)), 8)} g/mol`}
                  tone="soft"
                  size="sm"
                  onPress={() => set('M', { text: String(Number(fromFormula.value.total.toFixed(3))), unit: 'g/mol' })}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      ))}

      {VARIABLE_INFO[target].units.length > 1 ? (
        <View className="gap-1.5">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Answer in
          </Text>
          <UnitChips variable={target} value={outUnit || VARIABLE_INFO[target].units[0].id} onChange={(u) => { setOutUnit(u); setCalculated(false); }} />
        </View>
      ) : null}

      <TactileButton label="Calculate" size="md" trailingIcon="calculate" onPress={() => setCalculated(true)} disabled={!ready} />
      {!ready ? (
        <Text variant="label-sm" className="text-on-surface-variant">
          Enter {needed.map((v) => VARIABLE_INFO[v].name.toLowerCase()).join(' and ')} to calculate the {VARIABLE_INFO[target].name.toLowerCase()}.
        </Text>
      ) : null}

      {result && !result.ok ? <ErrorNote>{result.error}</ErrorNote> : null}
      {result?.ok ? (
        <Card className="gap-space-xs">
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Working
          </Text>
          <Text variant="body-md" weight="700">
            {result.formula}
          </Text>
          <Text variant="body-sm" className="text-on-surface-variant">
            Given: {result.substitution}
          </Text>
          <View className="mt-1 rounded-xl bg-primary-fixed p-space-sm">
            <Text variant="headline-md" weight="900" accessibilityLiveRegion="polite" className="text-primary">
              {result.text}
            </Text>
          </View>
          <CopyButton text={result.text} label="Copy answer" />
        </Card>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ screen */

export default function ChemistryScreen() {
  useToolUsed('chemistry');
  const router = useRouter();
  const params = useLocalSearchParams<{ formula?: string; tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'balance' || params.tab === 'moles' ? params.tab : 'mass');

  return (
    <ToolScreen tool="chemistry" title="Chemistry Toolkit" subtitle="Molar mass, equations and moles">
      <View className="gap-space-md px-gutter">
        <Segmented
          label="Chemistry calculators"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'mass', label: 'Molar mass' },
            { id: 'balance', label: 'Balance' },
            { id: 'moles', label: 'Moles' },
          ]}
        />

        {tab === 'mass' ? <MolarMassTab initial={params.formula ?? ''} /> : null}
        {tab === 'balance' ? <BalanceTab /> : null}
        {tab === 'moles' ? <MolesTab /> : null}

        <View className="gap-space-xs pt-space-sm">
          <Text variant="label-md" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Related tools
          </Text>
          {[
            { icon: 'grid_view', title: 'Periodic Table', body: 'Look up atomic masses and properties', go: () => router.push('/study-tools/periodic-table') },
            { icon: 'functions', title: 'Chemistry formulas', body: 'Moles, concentration, gas laws, pH', go: () => router.push({ pathname: '/study-tools/formulas', params: { subject: 'chemistry' } }) },
            { icon: 'swap_horiz', title: 'Mass and volume conversions', body: 'g, kg, mg and L, mL, dm³', go: () => router.push({ pathname: '/study-tools/unit-converter', params: { category: 'mass' } }) },
          ].map((l) => (
            <Pressable key={l.title} accessibilityRole="button" accessibilityLabel={`${l.title}. ${l.body}`} onPress={l.go} className="min-h-[56px] flex-row items-center gap-3 rounded-xl bg-surface-container-lowest p-2.5">
              <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary-fixed">
                <Icon name={l.icon} size={22} color={colors.primary} />
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="label-md" weight="800">
                  {l.title}
                </Text>
                <Text variant="body-sm" className="text-on-surface-variant">
                  {l.body}
                </Text>
              </View>
              <Icon name="chevron_right" size={22} color={colors['on-surface-variant']} />
            </Pressable>
          ))}
        </View>
      </View>
    </ToolScreen>
  );
}
