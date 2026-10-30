import { formatNumber } from '../math/format';

/** Avogadro constant, in mol⁻¹ (exact since the 2019 SI redefinition). */
export const AVOGADRO = 6.02214076e23;

export type MoleRelation = 'mass' | 'particles' | 'concentration';
export type MoleVariable = 'm' | 'n' | 'M' | 'N' | 'c' | 'V';

interface UnitDef {
  id: string;
  label: string;
  /** How many of the base unit this is (grams, moles, g/mol, particles, mol/L, litres). */
  factor: number;
}

export const VARIABLE_INFO: Record<MoleVariable, { name: string; units: UnitDef[]; base: string; mustBePositive: boolean }> = {
  m: { name: 'Mass', base: 'g', mustBePositive: true, units: [{ id: 'g', label: 'g', factor: 1 }, { id: 'kg', label: 'kg', factor: 1000 }, { id: 'mg', label: 'mg', factor: 0.001 }] },
  n: { name: 'Amount of substance', base: 'mol', mustBePositive: false, units: [{ id: 'mol', label: 'mol', factor: 1 }, { id: 'mmol', label: 'mmol', factor: 0.001 }, { id: 'kmol', label: 'kmol', factor: 1000 }] },
  M: { name: 'Molar mass', base: 'g/mol', mustBePositive: true, units: [{ id: 'g/mol', label: 'g/mol', factor: 1 }, { id: 'kg/mol', label: 'kg/mol', factor: 1000 }] },
  N: { name: 'Number of particles', base: 'particles', mustBePositive: false, units: [{ id: 'particles', label: 'particles', factor: 1 }] },
  c: { name: 'Concentration', base: 'mol/L', mustBePositive: false, units: [{ id: 'mol/L', label: 'mol/L (mol/dm³)', factor: 1 }, { id: 'mmol/L', label: 'mmol/L', factor: 0.001 }, { id: 'mol/m3', label: 'mol/m³', factor: 0.001 }] },
  V: { name: 'Volume', base: 'L', mustBePositive: true, units: [{ id: 'L', label: 'L (dm³)', factor: 1 }, { id: 'mL', label: 'mL (cm³)', factor: 0.001 }, { id: 'm3', label: 'm³', factor: 1000 }] },
};

interface RelationDef {
  title: string;
  /** The equation as text. */
  equation: string;
  variables: MoleVariable[];
  /** n = m / M etc.: base-unit solver for each variable. */
  solve: Record<string, (v: Record<string, number>) => number>;
}

export const RELATIONS: Record<MoleRelation, RelationDef> = {
  mass: {
    title: 'Mass, moles and molar mass',
    equation: 'n = m ÷ M',
    variables: ['n', 'm', 'M'],
    solve: { n: (v) => v.m / v.M, m: (v) => v.n * v.M, M: (v) => v.m / v.n },
  },
  particles: {
    title: 'Moles and number of particles',
    equation: 'N = n × N_A',
    variables: ['N', 'n'],
    solve: { N: (v) => v.n * AVOGADRO, n: (v) => v.N / AVOGADRO },
  },
  concentration: {
    title: 'Concentration, moles and volume',
    equation: 'c = n ÷ V',
    variables: ['c', 'n', 'V'],
    solve: { c: (v) => v.n / v.V, n: (v) => v.c * v.V, V: (v) => v.n / v.c },
  },
};

export interface MoleInput {
  value: number;
  unit: string;
}

export interface MoleAnswer {
  ok: true;
  variable: MoleVariable;
  value: number;
  unit: string;
  /** "n = m ÷ M" rearranged for the unknown. */
  formula: string;
  /** The same with the numbers put in. */
  substitution: string;
  /** "n = 0.9992 mol" */
  text: string;
}

export type MoleResult = MoleAnswer | { ok: false; error: string };

const REARRANGED: Record<MoleRelation, Record<string, string>> = {
  mass: { n: 'n = m ÷ M', m: 'm = n × M', M: 'M = m ÷ n' },
  particles: { N: 'N = n × N_A', n: 'n = N ÷ N_A' },
  concentration: { c: 'c = n ÷ V', n: 'n = c × V', V: 'V = n ÷ c' },
};

const unitOf = (variable: MoleVariable, id: string) => VARIABLE_INFO[variable].units.find((u) => u.id === id);

const show = (v: number) => formatNumber(Number(v.toPrecision(10)), 10);

/** Solves for `target` from the other variables of the relation, converting every value to base units first. */
export function solveMole(relation: MoleRelation, target: MoleVariable, inputs: Partial<Record<MoleVariable, MoleInput>>, outputUnit?: string): MoleResult {
  const def = RELATIONS[relation];
  if (!def.variables.includes(target)) return { ok: false, error: 'Choose a quantity that belongs to this calculation.' };
  const known: Record<string, number> = {};
  const lines: string[] = [];
  for (const variable of def.variables) {
    if (variable === target) continue;
    const given = inputs[variable];
    const info = VARIABLE_INFO[variable];
    if (!given || !Number.isFinite(given.value)) return { ok: false, error: `Enter the ${info.name.toLowerCase()} (${variable}).` };
    const unit = unitOf(variable, given.unit);
    if (!unit) return { ok: false, error: `${given.unit} is not a unit of ${info.name.toLowerCase()}.` };
    if (given.value < 0 || (info.mustBePositive && given.value === 0)) {
      return { ok: false, error: `${info.name} must be ${info.mustBePositive ? 'greater than zero' : 'zero or more'}.` };
    }
    known[variable] = given.value * unit.factor;
    lines.push(`${variable} = ${show(given.value)} ${unit.label}`);
  }
  // Dividing by a quantity that is zero is not defined: say which one.
  if (relation === 'mass' && target === 'M' && known.n === 0) return { ok: false, error: 'The amount of substance must be greater than zero to find a molar mass.' };
  if (relation === 'concentration' && target === 'V' && known.c === 0) return { ok: false, error: 'The concentration must be greater than zero to find a volume.' };

  const base = def.solve[target](known);
  if (!Number.isFinite(base)) return { ok: false, error: 'That calculation has no finite answer.' };
  const outUnit = unitOf(target, outputUnit ?? VARIABLE_INFO[target].units[0].id) ?? VARIABLE_INFO[target].units[0];
  const value = base / outUnit.factor;
  return {
    ok: true,
    variable: target,
    value,
    unit: outUnit.label,
    formula: REARRANGED[relation][target],
    substitution: lines.join(', '),
    text: `${target} = ${show(value)} ${outUnit.label}`,
  };
}
