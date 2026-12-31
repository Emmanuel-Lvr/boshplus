import { FormulaError, hillOrder, parseFormula, type AtomCounts } from './formula';

/**
 * Balances a chemical equation by solving the atom-conservation equations exactly.
 *
 * Each element gives one linear equation: atoms on the left = atoms on the right. The unknowns are the coefficients. The
 * system is reduced with Gauss-Jordan elimination in exact fractions (no floating point, so no rounding guesses). A
 * reaction that has one independent solution is balanced by scaling it to the smallest whole numbers. Anything else
 * (no solution, or several independent ways to balance, i.e. two reactions written as one) is reported, never guessed.
 */

export interface Species {
  formula: string;
  /** Coefficient the student typed, if any (ignored: the balancer finds its own). */
  typedCoefficient: number | null;
  atoms: AtomCounts;
}

export interface AtomCheck {
  element: string;
  left: number;
  right: number;
}

export interface BalanceSuccess {
  ok: true;
  /** "2H2 + O2 → 2H2O" */
  balanced: string;
  coefficients: number[];
  reactants: Species[];
  products: Species[];
  checks: AtomCheck[];
  steps: string[];
}

export interface BalanceFailure {
  ok: false;
  error: string;
}

export type BalanceResult = BalanceSuccess | BalanceFailure;

/* ------------------------------------------------------------------ exact fractions */

type Frac = { n: number; d: number };
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const frac = (n: number, d = 1): Frac => {
  if (d === 0) throw new Error('division by zero');
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return { n: (s * n) / g, d: (s * d) / g };
};
const sub = (a: Frac, b: Frac) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);
const div = (a: Frac, b: Frac) => frac(a.n * b.d, a.d * b.n);
const isZero = (a: Frac) => a.n === 0;
/** Fractions grow only with the size of the equation; anything this large means the input is not a school-level equation. */
const SAFE = 2 ** 40;
const tooBig = (a: Frac) => Math.abs(a.n) > SAFE || a.d > SAFE;
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/* ------------------------------------------------------------------ parsing */

const ARROW = /<=>|<->|⇌|⇄|->|-->|=>|→|⟶|⇒|=/;

function parseSide(side: string, label: string): Species[] {
  const parts = side.split('+').map((p) => p.trim());
  if (parts.some((p) => p === '')) throw new FormulaError(`There is a "+" with nothing after or before it on the ${label} side.`);
  return parts.map((raw) => {
    const m = /^(\d+)\s*(.+)$/.exec(raw);
    // "2H2O" has a coefficient; "CuSO4.5H2O" has none (its 5 is inside the formula, after the first dot).
    const typedCoefficient = m ? Number(m[1]) : null;
    const formula = (m ? m[2] : raw).replace(/\s+/g, '');
    if (typedCoefficient !== null && typedCoefficient < 1) throw new FormulaError(`The coefficient in "${raw}" must be 1 or more.`);
    return { formula, typedCoefficient, atoms: parseFormula(formula) };
  });
}

function format(species: Species[], coefficients: number[], offset: number): string {
  return species.map((s, i) => `${coefficients[offset + i] === 1 ? '' : coefficients[offset + i]}${s.formula}`).join(' + ');
}

/** The substances on each side as they are written, or null when the text cannot be read as an equation. */
export function readEquation(input: string): { reactants: Species[]; products: Species[] } | null {
  const sides = input.trim().split(ARROW);
  if (sides.length !== 2) return null;
  try {
    return { reactants: parseSide(sides[0], 'left'), products: parseSide(sides[1], 'right') };
  } catch {
    return null;
  }
}

/** Atoms of each element on both sides, for the numbers given (one for each substance, left side first). */
export function countAtoms(reactants: readonly Species[], products: readonly Species[], numbers: readonly number[]): AtomCheck[] {
  const all = [...reactants, ...products];
  return hillOrder([...new Set(all.flatMap((x) => Object.keys(x.atoms)))]).map((element) => ({
    element,
    left: reactants.reduce((sum, x, i) => sum + (x.atoms[element] ?? 0) * numbers[i], 0),
    right: products.reduce((sum, x, i) => sum + (x.atoms[element] ?? 0) * numbers[reactants.length + i], 0),
  }));
}

const VARIABLES = 'abcdefghijklmnop';

export function balanceEquation(input: string): BalanceResult {
  try {
    return solve(input);
  } catch (error) {
    if (error instanceof FormulaError) return { ok: false, error: error.message };
    return { ok: false, error: 'That equation could not be balanced.' };
  }
}

function solve(input: string): BalanceResult {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Enter an equation, for example H2 + O2 -> H2O.' };
  const arrows = text.split(ARROW);
  if (arrows.length !== 2) return { ok: false, error: arrows.length === 1 ? 'Put an arrow between the reactants and the products, for example H2 + O2 -> H2O.' : 'An equation has only one arrow.' };
  const [left, right] = arrows;
  if (left.trim() === '' || right.trim() === '') return { ok: false, error: 'Both sides of the arrow need at least one substance.' };

  const reactants = parseSide(left, 'left');
  const products = parseSide(right, 'right');
  const species = [...reactants, ...products];
  if (species.length > VARIABLES.length) return { ok: false, error: `That equation has more than ${VARIABLES.length} substances, which is more than this tool handles.` };

  const elements = hillOrder([...new Set(species.flatMap((s) => Object.keys(s.atoms)))]);
  // An element on only one side can never balance.
  for (const el of elements) {
    const inLeft = reactants.some((s) => s.atoms[el]);
    const inRight = products.some((s) => s.atoms[el]);
    if (inLeft !== inRight) return { ok: false, error: `${el} appears only on the ${inLeft ? 'left' : 'right'} side, so the equation cannot be balanced. Check the formulas.` };
  }

  const cols = species.length;
  const matrix: Frac[][] = elements.map((el) => species.map((s, j) => frac((j < reactants.length ? 1 : -1) * (s.atoms[el] ?? 0))));

  // Gauss-Jordan elimination.
  const pivotColumns: number[] = [];
  let row = 0;
  for (let col = 0; col < cols && row < matrix.length; col += 1) {
    let pivot = -1;
    for (let r = row; r < matrix.length; r += 1) {
      if (!isZero(matrix[r][col])) {
        pivot = r;
        break;
      }
    }
    if (pivot === -1) continue;
    [matrix[row], matrix[pivot]] = [matrix[pivot], matrix[row]];
    const lead = matrix[row][col];
    matrix[row] = matrix[row].map((v) => div(v, lead));
    for (let r = 0; r < matrix.length; r += 1) {
      if (r === row || isZero(matrix[r][col])) continue;
      const factor = matrix[r][col];
      matrix[r] = matrix[r].map((v, c) => sub(v, mul(factor, matrix[row][c])));
    }
    if (matrix.some((m) => m.some(tooBig))) return { ok: false, error: 'That equation is too complex for this tool.' };
    pivotColumns.push(col);
    row += 1;
  }

  const free = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivotColumns.includes(c));
  if (free.length === 0) return { ok: false, error: 'This equation cannot be balanced: no set of coefficients keeps every element equal on both sides. Check the formulas of the reactants and products.' };
  if (free.length > 1) {
    return {
      ok: false,
      error: `This equation can be balanced in more than one independent way (it looks like ${free.length} separate reactions written as one), so there is no single answer. Write each reaction on its own line.`,
    };
  }

  const f = free[0];
  const values: Frac[] = Array.from({ length: cols }, () => frac(0));
  values[f] = frac(1);
  pivotColumns.forEach((col, r) => {
    values[col] = frac(-matrix[r][f].n, matrix[r][f].d);
  });

  // Scale to the smallest whole numbers.
  const denominator = values.reduce((acc, v) => lcm(acc, v.d), 1);
  let ints = values.map((v) => (v.n * denominator) / v.d);
  const divisor = ints.reduce((acc, v) => gcd(acc, v), 0) || 1;
  ints = ints.map((v) => v / divisor);
  if (ints.every((v) => v <= 0)) ints = ints.map((v) => -v);
  if (ints.some((v) => v <= 0)) {
    const stray = species[ints.findIndex((v) => v <= 0)].formula;
    return { ok: false, error: `${stray} cannot take part in a balanced equation with the other substances (it would need a zero or negative coefficient). Check that it belongs in this reaction.` };
  }
  if (ints.some((v) => v > 1_000_000)) return { ok: false, error: 'The coefficients are too large to be a sensible equation. Check the formulas.' };

  // Verify, atom by atom, rather than trusting the algebra.
  const checks: AtomCheck[] = elements.map((element) => ({
    element,
    left: reactants.reduce((sum, s, i) => sum + (s.atoms[element] ?? 0) * ints[i], 0),
    right: products.reduce((sum, s, i) => sum + (s.atoms[element] ?? 0) * ints[reactants.length + i], 0),
  }));
  if (checks.some((c) => c.left !== c.right)) return { ok: false, error: 'The balancing check failed, so no answer is shown. Check the formulas.' };

  const names = species.map((_, i) => VARIABLES[i]);
  const steps: string[] = [];
  steps.push(`Give each substance a coefficient: ${species.map((s, i) => `${names[i]} for ${s.formula}`).join(', ')}.`);
  steps.push('Atoms of each element must be equal on both sides:');
  for (const el of elements) {
    const l = reactants.map((s, i) => ((s.atoms[el] ?? 0) ? `${s.atoms[el] === 1 ? '' : s.atoms[el]}${names[i]}` : null)).filter(Boolean).join(' + ');
    const r = products.map((s, i) => ((s.atoms[el] ?? 0) ? `${s.atoms[el] === 1 ? '' : s.atoms[el]}${names[reactants.length + i]}` : null)).filter(Boolean).join(' + ');
    steps.push(`${el}: ${l} = ${r}`);
  }
  steps.push(`Solving these equations exactly gives ${names.map((n, i) => `${n} = ${ints[i]}`).join(', ')} (the smallest whole numbers).`);
  steps.push(`Check: ${checks.map((c) => `${c.element} ${c.left} = ${c.right}`).join(', ')}.`);

  const typed = species.some((s) => s.typedCoefficient !== null);
  if (typed) steps.unshift('The coefficients you typed were ignored; they were worked out again from the atoms.');

  return {
    ok: true,
    balanced: `${format(reactants, ints, 0)} → ${format(products, ints, reactants.length)}`,
    coefficients: ints,
    reactants,
    products,
    checks,
    steps,
  };
}
