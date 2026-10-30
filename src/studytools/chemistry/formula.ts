import { getElementBySymbol } from './elements';

/**
 * Chemical formulae: counting atoms and adding up molar mass, from the bundled periodic table (no network, no AI).
 *
 * Supported: element symbols with counts (H2O), brackets (Ca(OH)2, Al2(SO4)3, [Cu(NH3)4]SO4) nested to any depth, a leading
 * multiplier or a hydrate dot (CuSO4·5H2O, CuSO4.5H2O), and subscript digits (H₂O). Charges are not supported.
 */

export class FormulaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormulaError';
  }
}

export type AtomCounts = Record<string, number>;

const SUBSCRIPTS: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };

/** Largest count accepted, so a typo like "H99999999" is reported instead of silently computed. */
const MAX_COUNT = 10_000;

function normalise(text: string): string {
  return text
    .replace(/[₀-₉]/g, (c) => SUBSCRIPTS[c])
    .replace(/[·•⋅]/g, '·')
    .replace(/\s+/g, '')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')');
}

const add = (into: AtomCounts, from: AtomCounts, times: number) => {
  for (const [symbol, n] of Object.entries(from)) into[symbol] = (into[symbol] ?? 0) + n * times;
};

function parseGroup(text: string, start: number, close: string | null): { counts: AtomCounts; end: number } {
  const counts: AtomCounts = {};
  let i = start;
  while (i < text.length) {
    const c = text[i];
    if (c === '(' || c === '[') {
      const closing = c === '(' ? ')' : ']';
      const inner = parseGroup(text, i + 1, closing);
      i = inner.end;
      const num = /^\d+/.exec(text.slice(i));
      const times = num ? Number(num[0]) : 1;
      if (num) i += num[0].length;
      if (times < 1) throw new FormulaError('A count after a bracket must be 1 or more.');
      add(counts, inner.counts, times);
    } else if (c === ')' || c === ']') {
      if (close === null) throw new FormulaError(`There is a "${c}" without a matching opening bracket.`);
      if (c !== close) throw new FormulaError(`The bracket "${c}" does not match the one that was opened (expected "${close}").`);
      return { counts, end: i + 1 };
    } else if (/[A-Z]/.test(c)) {
      const m = /^[A-Z][a-z]?/.exec(text.slice(i))!;
      let symbol = m[0];
      // "Co" is cobalt, "CO" is carbon monoxide: a lower-case letter only continues a symbol when that symbol exists.
      if (symbol.length === 2 && !getElementBySymbol(symbol)) symbol = symbol[0];
      if (!getElementBySymbol(symbol)) throw new FormulaError(`"${symbol}" is not an element symbol. Symbols start with a capital letter (for example Na, not NA).`);
      i += symbol.length;
      const num = /^\d+/.exec(text.slice(i));
      const n = num ? Number(num[0]) : 1;
      if (num) i += num[0].length;
      if (n < 1) throw new FormulaError(`The count after ${symbol} must be 1 or more.`);
      if (n > MAX_COUNT) throw new FormulaError(`${n} atoms of ${symbol} is larger than this tool accepts.`);
      counts[symbol] = (counts[symbol] ?? 0) + n;
    } else if (/[a-z]/.test(c)) {
      throw new FormulaError(`"${c}" is a lower-case letter on its own. Element symbols start with a capital letter (for example Na, Cl).`);
    } else if (/\d/.test(c)) {
      throw new FormulaError(i === 0 ? 'A formula cannot start with a number here.' : `The number ${c} is not after an element or a bracket.`);
    } else if (c === '+' || c === '-' || c === '^' || c === '−') {
      throw new FormulaError('Charges (ions) are not supported. Enter the neutral formula.');
    } else {
      throw new FormulaError(`"${c}" is not allowed in a chemical formula.`);
    }
  }
  if (close !== null) throw new FormulaError(`A "${close === ')' ? '(' : '['}" is not closed.`);
  return { counts, end: i };
}

/** Counts the atoms in a formula: "Ca(OH)2" → { Ca: 1, O: 2, H: 2 }. Throws a FormulaError that says what is wrong. */
export function parseFormula(input: string): AtomCounts {
  const text = normalise(input);
  if (text === '') throw new FormulaError('Enter a chemical formula, for example H2O.');
  // A hydrate such as CuSO4·5H2O: each part after a dot has its own multiplier.
  const parts = text.split(/[·.]/);
  const total: AtomCounts = {};
  for (const part of parts) {
    if (part === '') throw new FormulaError('There is nothing before or after the dot.');
    const lead = /^(\d+)(.*)$/.exec(part);
    const multiplier = lead ? Number(lead[1]) : 1;
    const body = lead ? lead[2] : part;
    if (body === '') throw new FormulaError('A number needs a formula after it.');
    if (multiplier < 1) throw new FormulaError('A multiplier must be 1 or more.');
    if (parts.length === 1 && lead) throw new FormulaError('A formula cannot start with a number here. Leave the coefficient out.');
    add(total, parseGroup(body, 0, null).counts, multiplier);
  }
  return total;
}

export interface MolarMassLine {
  symbol: string;
  name: string;
  count: number;
  /** Atomic mass used for the element, g/mol. */
  atomicMass: number;
  /** count × atomicMass. */
  subtotal: number;
  /** True when the element has no standard atomic weight and the mass number of its longest-lived isotope was used. */
  approximate: boolean;
}

export interface MolarMass {
  formula: string;
  total: number;
  lines: MolarMassLine[];
  /** True if any element used a mass number rather than a standard atomic weight. */
  approximate: boolean;
}

/** Elements in the order a formula is conventionally written: C first, then H, then the rest alphabetically (Hill order). */
export function hillOrder(symbols: string[]): string[] {
  const rest = [...symbols].sort();
  const hasC = symbols.includes('C');
  if (!hasC) return rest;
  return ['C', ...(symbols.includes('H') ? ['H'] : []), ...rest.filter((s) => s !== 'C' && s !== 'H')];
}

/** Molar mass in g/mol with the contribution of each element. */
export function molarMass(input: string): MolarMass {
  const counts = parseFormula(input);
  const lines: MolarMassLine[] = Object.entries(counts).map(([symbol, count]) => {
    const e = getElementBySymbol(symbol)!;
    return { symbol, name: e.name, count, atomicMass: e.mass, subtotal: count * e.mass, approximate: e.massKind === 'mass-number' };
  });
  const order = hillOrder(lines.map((l) => l.symbol));
  lines.sort((a, b) => order.indexOf(a.symbol) - order.indexOf(b.symbol));
  const total = lines.reduce((sum, l) => sum + l.subtotal, 0);
  return { formula: input.trim(), total, lines, approximate: lines.some((l) => l.approximate) };
}

export type MolarMassResult = { ok: true; value: MolarMass } | { ok: false; error: string };

/** The same, but never throws (for the screen). */
export function safeMolarMass(input: string): MolarMassResult {
  try {
    return { ok: true, value: molarMass(input) };
  } catch (error) {
    return { ok: false, error: error instanceof FormulaError ? error.message : 'That formula could not be read.' };
  }
}
