import { balanceEquation } from '../chemistry/balance';
import { ELEMENTS, type ChemicalElement } from '../chemistry/elements';
import { molarMass, parseFormula } from '../chemistry/formula';
import { prettyEquation, prettyFormula } from '../chemistry/pretty';
import { FORMULAS } from '../formulas/data';
import { toPlainText } from '../formulas/markup';
import { formatNumber } from '../math/format';
import { convert, findQuantity, formulaLine, getCategory, getUnit } from '../units/convert';

import { TRIAL_LENGTH } from './lab';
import { pickOne, seeded, shuffled, type Random } from './random';

/**
 * The Daily Trial: five questions made from the tools' own data, so every answer is computed, never typed in by hand. The
 * element, formula and balancing answers come from the same engines the tools use, and a test checks every generator across many
 * seeds. The same seed gives the same questions: that is what makes it "today's" trial.
 */

export type TrialKind = 'symbol' | 'element-number' | 'atomic-number' | 'molar-mass' | 'units' | 'formula' | 'balance';

export interface TrialQuestion {
  id: string;
  kind: TrialKind;
  /** A short label for the card ("Element", "Formula"). */
  topic: string;
  icon: string;
  prompt: string;
  /** Markup, shown as maths under the prompt (formula questions). */
  equation?: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  /** Shown after answering, right or wrong. */
  explain: string;
}

/** Well-known elements only: a first-year student should have met these. */
const FAMILIAR_Z = new Set([74, 78, 79, 80, 82, 92]);
const FAMILIAR: readonly ChemicalElement[] = ELEMENTS.filter((e) => e.number <= 54 || FAMILIAR_Z.has(e.number));

/** Places the right answer among the wrong ones at a random position. */
function arrange(correct: string, wrong: string[], rng: Random): { options: string[]; answer: number } {
  const options = shuffled([correct, ...wrong], rng);
  return { options, answer: options.indexOf(correct) };
}

/** Wrong element names, preferring ones from the same family, which are the plausible mix-ups. */
function otherElements(target: ChemicalElement, rng: Random, count = 3): ChemicalElement[] {
  const pool = shuffled(FAMILIAR.filter((e) => e.number !== target.number), rng);
  const same = pool.filter((e) => e.category === target.category);
  const rest = pool.filter((e) => e.category !== target.category);
  return [...same.slice(0, 2), ...rest].slice(0, count);
}

function symbolQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const el = pickOne(FAMILIAR, rng);
  const { options, answer } = arrange(el.name, otherElements(el, rng).map((e) => e.name), rng);
  return {
    kind: 'symbol',
    topic: 'Element',
    icon: 'grid_view',
    prompt: `Which element has the symbol ${el.symbol}?`,
    options,
    answer,
    explain: `${el.symbol} is ${el.name}, atomic number ${el.number}.`,
  };
}

function elementNumberQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const el = pickOne(FAMILIAR, rng);
  const { options, answer } = arrange(el.name, otherElements(el, rng).map((e) => e.name), rng);
  return {
    kind: 'element-number',
    topic: 'Element',
    icon: 'grid_view',
    prompt: `Which element has atomic number ${el.number}?`,
    options,
    answer,
    explain: `Atomic number ${el.number} is ${el.name} (${el.symbol}).`,
  };
}

function atomicNumberQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const el = pickOne(FAMILIAR, rng);
  const nearby = shuffled([-10, -5, -3, -2, -1, 1, 2, 3, 5, 10], rng)
    .map((d) => el.number + d)
    .filter((n) => n >= 1 && n <= ELEMENTS.length)
    .slice(0, 3);
  const { options, answer } = arrange(String(el.number), nearby.map(String), rng);
  return {
    kind: 'atomic-number',
    topic: 'Element',
    icon: 'grid_view',
    prompt: `What is the atomic number of ${el.name}?`,
    options,
    answer,
    explain: `${el.name} (${el.symbol}) has ${el.number} protons, so its atomic number is ${el.number}.`,
  };
}

export const MOLAR_POOL = ['H2O', 'CO2', 'NaCl', 'CH4', 'NH3', 'HCl', 'NaOH', 'CaCO3', 'H2SO4', 'C6H12O6', 'Ca(OH)2', 'MgO', 'KCl', 'O2', 'CaCl2', 'Al2O3'] as const;

function massOf(counts: Record<string, number>): number {
  return Object.entries(counts).reduce((sum, [symbol, n]) => sum + n * (ELEMENTS.find((e) => e.symbol === symbol)?.mass ?? 0), 0);
}

function molarMassQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const formula = pickOne(MOLAR_POOL, rng);
  const total = molarMass(formula).total;
  const text = (v: number) => `${v.toFixed(1)} g/mol`;
  const correct = text(total);
  const counts = parseFormula(formula);

  // The wrong answers are the ones a slip would give: one atom too many or too few of an element.
  const slips: number[] = [];
  Object.keys(counts).forEach((symbol) => {
    slips.push(massOf({ ...counts, [symbol]: counts[symbol] + 1 }));
    if (counts[symbol] > 1) slips.push(massOf({ ...counts, [symbol]: counts[symbol] - 1 }));
  });
  slips.push(total * 2, total / 2, total + 10, Math.max(1, total - 10));
  const wrong: string[] = [];
  shuffled(slips, rng).forEach((v) => {
    const t = text(v);
    if (v > 0 && t !== correct && !wrong.includes(t) && wrong.length < 3) wrong.push(t);
  });
  const { options, answer } = arrange(correct, wrong, rng);
  return {
    kind: 'molar-mass',
    topic: 'Chemistry',
    icon: 'biotech',
    prompt: `What is the molar mass of ${prettyFormula(formula)}?`,
    options,
    answer,
    explain: `${prettyFormula(formula)}: add up the atomic masses of every atom, which gives ${correct}.`,
  };
}

interface UnitSpec {
  category: string;
  value: number;
  from: string;
  to: string;
}

export const UNIT_POOL: readonly UnitSpec[] = [
  { category: 'length', value: 2.5, from: 'km', to: 'm' },
  { category: 'length', value: 150, from: 'cm', to: 'm' },
  { category: 'length', value: 10, from: 'in', to: 'cm' },
  { category: 'mass', value: 3.2, from: 'kg', to: 'g' },
  { category: 'mass', value: 500, from: 'g', to: 'kg' },
  { category: 'temperature', value: 100, from: 'c', to: 'f' },
  { category: 'temperature', value: 0, from: 'c', to: 'k' },
  { category: 'temperature', value: 77, from: 'f', to: 'c' },
  { category: 'time', value: 2, from: 'h', to: 's' },
  { category: 'time', value: 90, from: 'min', to: 'h' },
  { category: 'volume', value: 2.5, from: 'l', to: 'ml' },
  { category: 'speed', value: 72, from: 'kmh', to: 'ms' },
  { category: 'pressure', value: 2, from: 'atm', to: 'kpa' },
  { category: 'energy', value: 2.5, from: 'kj', to: 'j' },
];

function unitQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const spec = pickOne(UNIT_POOL, rng);
  const quantity = findQuantity(getCategory(spec.category)!);
  const from = getUnit(quantity, spec.from)!;
  const to = getUnit(quantity, spec.to)!;
  const result = convert(quantity, spec.from, spec.to, spec.value);
  const value = result.ok ? result.value : 0;
  const text = (v: number) => `${formatNumber(v, 6)} ${to.symbol}`;
  const correct = text(value);

  // The slips: a wrong power of ten, or (for temperatures) a forgotten offset.
  const slips = spec.category === 'temperature' ? [value + 32, value - 32, value * 2, value + 273, value - 10, value + 10] : [value * 10, value / 10, value * 100, value / 100, value * 1000, value / 1000, value * 2];
  const wrong: string[] = [];
  shuffled(slips, rng).forEach((v) => {
    const t = text(v);
    if (t !== correct && !wrong.includes(t) && wrong.length < 3) wrong.push(t);
  });
  const { options, answer } = arrange(correct, wrong, rng);
  return {
    kind: 'units',
    topic: 'Units',
    icon: 'swap_horiz',
    prompt: `Convert ${formatNumber(spec.value, 6)} ${from.symbol} to ${to.symbol}.`,
    options,
    answer,
    explain: `${formatNumber(spec.value, 6)} ${from.symbol} = ${correct}. The rule: ${formulaLine(quantity, spec.from, spec.to)}.`,
  };
}

function formulaQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const formula = pickOne(FORMULAS, rng);
  const same = shuffled(FORMULAS.filter((f) => f.id !== formula.id && f.subject === formula.subject && f.name !== formula.name && f.equation !== formula.equation), rng);
  const other = shuffled(FORMULAS.filter((f) => f.id !== formula.id && f.subject !== formula.subject && f.name !== formula.name && f.equation !== formula.equation), rng);
  const names: string[] = [];
  [...same, ...other].forEach((f) => {
    if (!names.includes(f.name) && names.length < 3) names.push(f.name);
  });
  const { options, answer } = arrange(formula.name, names, rng);
  return {
    kind: 'formula',
    topic: 'Formula',
    icon: 'functions',
    prompt: 'Which formula is this?',
    equation: formula.equation,
    options,
    answer,
    explain: `${formula.name}: ${toPlainText(formula.equation)}. ${formula.explanation}`,
  };
}

export const BALANCE_POOL = [
  'H2 + O2 -> H2O',
  'N2 + H2 -> NH3',
  'C3H8 + O2 -> CO2 + H2O',
  'Fe + O2 -> Fe2O3',
  'Al + HCl -> AlCl3 + H2',
  'CH4 + O2 -> CO2 + H2O',
  'Na + Cl2 -> NaCl',
  'Mg + O2 -> MgO',
  'KClO3 -> KCl + O2',
] as const;

function balanceQuestion(rng: Random): Omit<TrialQuestion, 'id'> {
  const equation = pickOne(BALANCE_POOL, rng);
  const result = balanceEquation(equation);
  if (!result.ok) throw new Error(`Trial equation does not balance: ${equation}`);
  const species = [...result.reactants, ...result.products];
  const index = Math.floor(rng() * species.length);
  const answerValue = result.coefficients[index];
  // Wrong answers close to the right one, so the choices are never absurd.
  const near = [-3, -2, -1, 1, 2, 3].map((d) => answerValue + d).filter((n) => n >= 1);
  const wrong = shuffled(near, rng).slice(0, 3);
  const { options, answer } = arrange(String(answerValue), wrong.map(String), rng);
  return {
    kind: 'balance',
    topic: 'Chemistry',
    icon: 'balance',
    prompt: `Balance ${prettyEquation(equation.replace('->', '→'))}. What is the coefficient of ${prettyFormula(species[index].formula)}?`,
    options,
    answer,
    explain: `Balanced: ${prettyEquation(result.balanced)}. Every atom now appears the same number of times on both sides.`,
  };
}

const GENERATORS: Record<TrialKind, (rng: Random) => Omit<TrialQuestion, 'id'>> = {
  symbol: symbolQuestion,
  'element-number': elementNumberQuestion,
  'atomic-number': atomicNumberQuestion,
  'molar-mass': molarMassQuestion,
  units: unitQuestion,
  formula: formulaQuestion,
  balance: balanceQuestion,
};

export const TRIAL_KINDS = Object.keys(GENERATORS) as TrialKind[];

/**
 * The topics a trial draws from, one question each: elements (three ways of asking), molar mass, units, formulas and balancing.
 * A trial therefore never has three element questions and no chemistry sums.
 */
const TOPIC_GROUPS: TrialKind[][] = [['symbol', 'element-number', 'atomic-number'], ['molar-mass'], ['units'], ['formula'], ['balance']];

/** A trial: `length` questions on different topics, fully decided by the seed. */
export function buildTrial(seed: string, length: number = TRIAL_LENGTH): TrialQuestion[] {
  const rng = seeded(`trial:${seed}`);
  const topics = shuffled(TOPIC_GROUPS, rng);
  return Array.from({ length }, (_, i) => {
    const kind = pickOne(topics[i % topics.length], rng);
    return { ...GENERATORS[kind](rng), id: `${seed}:${i}` };
  });
}

/** The seed of today's trial. A replay uses its own seed (see the trial screen), so it does not repeat the daily questions. */
export const dailySeed = (today: string): string => `daily:${today}`;
