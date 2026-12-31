import { translate, type StringKey } from '@/i18n';
import type { Language } from '@/store/settings';

import { balanceEquation } from '../chemistry/balance';
import { ELEMENTS, LATIN_NAME, type ChemicalElement } from '../chemistry/elements';
import { molarMass, parseFormula } from '../chemistry/formula';
import { prettyEquation, prettyFormula } from '../chemistry/pretty';
import { FORMULAS } from '../formulas/data';
import { formatNumber } from '../math/format';
import { localNumber } from '../math/local';
import { convert, findQuantity, getCategory, getUnit } from '../units/convert';
import { howTo } from '../units/howto';
import { elementName, familyOne, formulaIn, ofElement, theElement } from '../words';

import { TRIAL_LENGTH } from './lab';
import { pickOne, seeded, shuffled, type Random } from './random';

/**
 * The Daily Trial: five questions made from the tools' own data, so every answer is computed, never typed in by hand. The
 * element, formula and balancing answers come from the same engines the tools use, and a test checks every generator across many
 * seeds. The same seed gives the same questions: that is what makes it "today’s" trial. The language changes the words only.
 */

export type TrialKind = 'symbol' | 'element-number' | 'atomic-number' | 'molar-mass' | 'units' | 'formula' | 'balance';

export interface TrialQuestion {
  id: string;
  kind: TrialKind;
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

type Made = Omit<TrialQuestion, 'id'>;
const say = (lang: Language, key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
/** An element as it stands in a sentence: "Sodium", "du sodium". */
const names = (el: ChemicalElement, lang: Language) => {
  const name = elementName(el, lang);
  return { name, symbol: el.symbol, n: el.number, of: lang === 'fr' ? ofElement(name) : name, the: lang === 'fr' ? theElement(name) : name };
};
/** Where a symbol comes from, when it is not from the English or French name: "Na" is "Natrium". */
const symbolStory = (el: ChemicalElement, lang: Language) => (LATIN_NAME[el.number] ? say(lang, 'tl.q.latin', { symbol: el.symbol, latin: LATIN_NAME[el.number] }) : say(lang, 'tl.q.symbolIs', names(el, lang)));

function symbolQuestion(rng: Random, lang: Language): Made {
  const el = pickOne(FAMILIAR, rng);
  const { options, answer } = arrange(elementName(el, lang), otherElements(el, rng).map((e) => elementName(e, lang)), rng);
  return { kind: 'symbol', prompt: say(lang, 'tl.q.symbol', { symbol: el.symbol }), options, answer, explain: symbolStory(el, lang) };
}

function elementNumberQuestion(rng: Random, lang: Language): Made {
  const el = pickOne(FAMILIAR, rng);
  const { options, answer } = arrange(elementName(el, lang), otherElements(el, rng).map((e) => elementName(e, lang)), rng);
  return { kind: 'element-number', prompt: say(lang, 'tl.q.number', { n: el.number }), options, answer, explain: say(lang, 'tl.q.protons', names(el, lang)) };
}

function atomicNumberQuestion(rng: Random, lang: Language): Made {
  const el = pickOne(FAMILIAR, rng);
  const nearby = shuffled([-10, -5, -3, -2, -1, 1, 2, 3, 5, 10], rng)
    .map((d) => el.number + d)
    .filter((n) => n >= 1 && n <= ELEMENTS.length)
    .slice(0, 3);
  const { options, answer } = arrange(String(el.number), nearby.map(String), rng);
  return { kind: 'atomic-number', prompt: say(lang, 'tl.q.atomic', names(el, lang)), options, answer, explain: say(lang, 'tl.q.protons', names(el, lang)) };
}

export const MOLAR_POOL = ['H2O', 'CO2', 'NaCl', 'CH4', 'NH3', 'HCl', 'NaOH', 'CaCO3', 'H2SO4', 'C6H12O6', 'Ca(OH)2', 'MgO', 'KCl', 'O2', 'CaCl2', 'Al2O3'] as const;

function massOf(counts: Record<string, number>): number {
  return Object.entries(counts).reduce((sum, [symbol, n]) => sum + n * (ELEMENTS.find((e) => e.symbol === symbol)?.mass ?? 0), 0);
}

function molarMassQuestion(rng: Random, lang: Language): Made {
  const formula = pickOne(MOLAR_POOL, rng);
  const total = molarMass(formula).total;
  const text = (v: number) => localNumber(`${v.toFixed(1)} g/mol`, lang);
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
    prompt: say(lang, 'tl.q.molar', { f: prettyFormula(formula) }),
    options,
    answer,
    explain: say(lang, 'tl.q.molarWhy', {
      sum: Object.entries(counts)
        .map(([symbol, n]) => (n === 1 ? symbol : `${n} × ${symbol}`))
        .join(' + '),
      m: correct,
    }),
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

/** "1 km = 1000 m, so multiply by 1000." */
function unitRule(quantity: Parameters<typeof howTo>[0], spec: UnitSpec, lang: Language): string {
  const how = howTo(quantity, spec.from, spec.to);
  const num = (n: number) => localNumber(formatNumber(n, 10), lang);
  const a = getUnit(quantity, spec.from)!.symbol;
  const b = getUnit(quantity, spec.to)!.symbol;
  if (how.kind === 'steps') return how.steps.map((s) => say(lang, `tl.conv.step.${s.do}`, { n: num(s.n) })).join(`, ${say(lang, 'tl.conv.then')} `);
  if (how.kind === 'same') return say(lang, 'tl.conv.same', { a, b });
  return say(lang, `tl.conv.${how.kind}`, { a, b, n: num(how.n) });
}

function unitQuestionFor(spec: UnitSpec, rng: Random, lang: Language): Made {
  const quantity = findQuantity(getCategory(spec.category)!);
  const from = getUnit(quantity, spec.from)!;
  const to = getUnit(quantity, spec.to)!;
  const result = convert(quantity, spec.from, spec.to, spec.value);
  const value = result.ok ? result.value : 0;
  const text = (v: number) => localNumber(`${formatNumber(v, 6)} ${to.symbol}`, lang);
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
    prompt: say(lang, 'tl.q.convert', { a: localNumber(`${formatNumber(spec.value, 6)} ${from.symbol}`, lang), b: to.symbol }),
    options,
    answer,
    explain: say(lang, 'tl.q.convertWhy', { rule: unitRule(quantity, spec, lang) }),
  };
}

function unitQuestion(rng: Random, lang: Language): Made {
  return unitQuestionFor(pickOne(UNIT_POOL, rng), rng, lang);
}

/** Five different unit conversions, for the "practice" button on the converter. The seed decides which and in what order. */
export function buildUnitQuiz(seed: string = 'units', length: number = TRIAL_LENGTH, lang: Language = 'en'): TrialQuestion[] {
  const rng = seeded(`unit-quiz:${seed}`);
  return shuffled(UNIT_POOL, rng)
    .slice(0, length)
    .map((spec, i) => ({ ...unitQuestionFor(spec, rng, lang), id: `units:${seed}:${i}` }));
}

function formulaQuestion(rng: Random, lang: Language): Made {
  const formula = pickOne(FORMULAS, rng);
  const same = shuffled(FORMULAS.filter((f) => f.id !== formula.id && f.subject === formula.subject && f.name !== formula.name && f.equation !== formula.equation), rng);
  const other = shuffled(FORMULAS.filter((f) => f.id !== formula.id && f.subject !== formula.subject && f.name !== formula.name && f.equation !== formula.equation), rng);
  const shown = formulaIn(formula, lang);
  const wrong: string[] = [];
  [...same, ...other].forEach((f) => {
    const name = formulaIn(f, lang).name;
    if (name !== shown.name && !wrong.includes(name) && wrong.length < 3) wrong.push(name);
  });
  const { options, answer } = arrange(shown.name, wrong, rng);
  return { kind: 'formula', prompt: say(lang, 'tl.q.formula'), equation: shown.equation, options, answer, explain: shown.explanation };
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

function balanceQuestion(rng: Random, lang: Language): Made {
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
    prompt: say(lang, 'tl.q.balance', { f: prettyFormula(species[index].formula) }),
    equation: prettyEquation(equation.replace('->', '→')),
    options,
    answer,
    explain: say(lang, 'tl.q.balanceWhy', { eq: prettyEquation(result.balanced) }),
  };
}

const GENERATORS: Record<TrialKind, (rng: Random, lang: Language) => Made> = {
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
export function buildTrial(seed: string, length: number = TRIAL_LENGTH, lang: Language = 'en'): TrialQuestion[] {
  const rng = seeded(`trial:${seed}`);
  const topics = shuffled(TOPIC_GROUPS, rng);
  return Array.from({ length }, (_, i) => {
    const kind = pickOne(topics[i % topics.length], rng);
    return { ...GENERATORS[kind](rng, lang), id: `${seed}:${i}` };
  });
}

/** The seed of today's trial. A replay uses its own seed (see the trial screen), so it does not repeat the daily questions. */
export const dailySeed = (today: string): string => `daily:${today}`;

/**
 * Five questions about one element, all read from its own data: symbol, atomic number, period, block and category. For the
 * "Practice" button on an element's page. The seed only decides the order and the wrong answers.
 */
export function buildElementQuiz(number: number, seed: string = 'element', lang: Language = 'en'): TrialQuestion[] {
  const el = ELEMENTS.find((e) => e.number === number);
  if (!el) return [];
  const rng = seeded(`element-quiz:${number}:${seed}`);
  const about = names(el, lang);
  const make = (kind: TrialKind, prompt: string, correct: string, wrong: string[], explain: string): Made => {
    const { options, answer } = arrange(correct, wrong.filter((w) => w !== correct), rng);
    return { kind, prompt, options, answer, explain };
  };

  const symbols = shuffled(FAMILIAR.filter((e) => e.number !== el.number && e.symbol !== el.symbol), rng).slice(0, 3).map((e) => e.symbol);
  const nearby = shuffled([-3, -2, -1, 1, 2, 3, 5, 10], rng).map((d) => el.number + d).filter((n) => n >= 1 && n <= ELEMENTS.length).slice(0, 3);
  const periods = shuffled([1, 2, 3, 4, 5, 6, 7].filter((p) => p !== el.period), rng).slice(0, 3);
  const blocks = ['s', 'p', 'd', 'f'].filter((b) => b !== el.block);
  const categories = shuffled([...new Set(ELEMENTS.map((e) => e.category))].filter((c) => c !== el.category), rng).slice(0, 3);
  const period = (p: number) => say(lang, 'tl.q.periodName', { p });
  const block = (b: string) => say(lang, 'tl.q.blockName', { b });

  const questions = [
    make('symbol', say(lang, 'tl.q.itsSymbol', about), el.symbol, symbols, symbolStory(el, lang)),
    make('atomic-number', say(lang, 'tl.q.atomic', about), String(el.number), nearby.map(String), say(lang, 'tl.q.protons', about)),
    make('element-number', say(lang, 'tl.q.period', about), period(el.period), periods.map(period), say(lang, el.period === 1 ? 'tl.q.periodWhy1' : 'tl.q.periodWhy', { ...about, p: el.period })),
    make('element-number', say(lang, 'tl.q.block', about), block(el.block), blocks.map(block), say(lang, 'tl.q.blockWhy', { ...about, b: el.block })),
    make('element-number', say(lang, 'tl.q.kind', about), familyOne(el.category, lang), categories.map((c) => familyOne(c, lang)), say(lang, 'tl.q.kindWhy', { ...about, kind: familyOne(el.category, lang).toLowerCase() })),
  ];
  return shuffled(questions, rng).map((q, i) => ({ ...q, id: `element:${number}:${seed}:${i}` }));
}
