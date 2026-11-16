import { all, create, type MathJsInstance } from 'mathjs';
import nerdamer from 'nerdamer';

/**
 * The Mathematics Lab's engine: Math.js works out numbers (fractions, percentages, powers, roots, trigonometry, logs) and
 * Nerdamer does the algebra (solve, expand, factorise, simplify). Both run on the phone; nothing is sent anywhere.
 *
 * Safety: nothing here uses `eval` or `new Function`. What a student types is checked first (allowed characters, known
 * words only, a length limit), Math.js has the functions that could load code or parse text switched off, and Nerdamer's
 * `buildFunction` (its one use of `new Function`) is never called.
 */

export type Angle = 'deg' | 'rad';
export type CalcResult = { ok: true; value: string; fraction: string | null; mixed: string | null } | { ok: false; message: string };
export type AlgebraTask = 'solve' | 'expand' | 'factor' | 'simplify';
export type AlgebraResult = { ok: true; lines: string[]; note: string | null } | { ok: false; message: string };

const MAX_LENGTH = 160;
const CALC_WORDS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'cbrt', 'root', 'log', 'ln', 'log2', 'exp', 'abs', 'round', 'floor', 'ceil', 'mod', 'gcd', 'lcm', 'min', 'max', 'pi', 'e']);
const ALGEBRA_WORDS = new Set(['sin', 'cos', 'tan', 'sqrt', 'abs', 'log', 'exp', 'pi']);

/** The signs a phone keyboard or a textbook uses, turned into the plain ones the engines read. */
function tidy(input: string): string {
  return input
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)')
    .replace(/√/g, 'sqrt')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\s+/g, ' ')
    .trim();
}

const words = (text: string): string[] => text.replace(/\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi, ' ').match(/[A-Za-z]+/g) ?? [];

function tooBig(text: string): string | null {
  if (text.length > MAX_LENGTH) return 'That is too long. Try a shorter one.';
  if (/\d{16,}/.test(text)) return 'One of those numbers is too long for this tool.';
  if (/\^\s*\(?\s*-?\d{3,}/.test(text)) return 'That power is too big for this tool.';
  if (/\^[^+\-*/=,]*\^/.test(text)) return 'Write powers of powers with brackets, for example (x^2)^3.';
  return null;
}

/* ------------------------------------------------------------------ numbers (Math.js) */

interface Engines {
  exact: MathJsInstance;
  exactEvaluate: MathJsInstance['evaluate'];
  plain: MathJsInstance;
  plainEvaluate: MathJsInstance['evaluate'];
}
let engines: Engines | null = null;

function locked(config: Parameters<typeof create>[1]): [MathJsInstance, MathJsInstance['evaluate']] {
  const math = create(all, config);
  const evaluate = math.evaluate.bind(math);
  const off = () => {
    throw new Error('This is switched off.');
  };
  // Math.js's own advice for running text people typed: remove everything that can load code or parse more text.
  math.import({ import: off, createUnit: off, reviver: off, evaluate: off, parse: off, simplify: off, derivative: off, resolve: off, compile: off, parser: off }, { override: true });
  return [math, evaluate];
}

function load(): Engines {
  if (!engines) {
    const [exact, exactEvaluate] = locked({ number: 'Fraction', predictable: true });
    const [plain, plainEvaluate] = locked({ number: 'number', predictable: true });
    engines = { exact, exactEvaluate, plain, plainEvaluate };
  }
  return engines;
}

const real = (x: unknown): number => Number(x);

/** What `sin`, `log`… mean in the calculator: degrees or radians as chosen, `log` is base 10 and `ln` is the natural log. */
function scope(angle: Angle): Record<string, unknown> {
  const toRad = angle === 'deg' ? Math.PI / 180 : 1;
  const snap = (x: number) => (Math.abs(x) < 1e-15 ? 0 : x);
  return {
    sin: (x: unknown) => snap(Math.sin(real(x) * toRad)),
    cos: (x: unknown) => snap(Math.cos(real(x) * toRad)),
    tan: (x: unknown) => {
      const turns = (real(x) * toRad) / Math.PI - 0.5;
      if (Math.abs(turns - Math.round(turns)) < 1e-12) return NaN;
      return snap(Math.tan(real(x) * toRad));
    },
    asin: (x: unknown) => Math.asin(real(x)) / toRad,
    acos: (x: unknown) => Math.acos(real(x)) / toRad,
    atan: (x: unknown) => Math.atan(real(x)) / toRad,
    ln: (x: unknown) => Math.log(real(x)),
    log: (x: unknown, base?: unknown) => (base === undefined ? Math.log10(real(x)) : Math.log(real(x)) / Math.log(real(base))),
    log2: (x: unknown) => Math.log2(real(x)),
    exp: (x: unknown) => Math.exp(real(x)),
    root: (x: unknown, n?: unknown) => {
      const degree = n === undefined ? 2 : real(n);
      const value = real(x);
      return value < 0 && degree % 2 === 1 ? -Math.pow(-value, 1 / degree) : Math.pow(value, 1 / degree);
    },
  };
}

interface FractionLike {
  s: bigint | number;
  n: bigint | number;
  d: bigint | number;
}
const isFraction = (value: unknown): value is FractionLike => !!value && typeof value === 'object' && 'n' in value && 'd' in value && 's' in value;

function showNumber(value: number): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  const text = load().plain.format(value, { precision: 10 });
  return text.replace(/e\+?(-?\d+)$/, ' × 10^$1');
}

/**
 * Work out a sum. "15% of 200", "3/4 + 5/6", "2^10", "sqrt(144)", "sin(30)", "log(1000)", "ln(e^2)", "5!".
 * Sums of whole numbers and fractions also give the exact fraction.
 */
export function calculate(input: string, angle: Angle = 'deg'): CalcResult {
  const text = tidy(input).replace(/\bof\b/gi, '*');
  if (!text) return { ok: false, message: 'Type a sum first.' };
  if (!/^[0-9A-Za-z+\-*/^().,%! ]+$/.test(text)) return { ok: false, message: 'Use numbers, + − × ÷ ^ ( ) % ! and names like sqrt, sin, log.' };
  const big = tooBig(text);
  if (big) return { ok: false, message: big };
  const unknown = words(text).find((word) => !CALC_WORDS.has(word.toLowerCase()));
  if (unknown) return { ok: false, message: `"${unknown}" is not something this calculator knows. For letters like x, use the Algebra tab.` };
  if (/\d\s*!\s*!/.test(text) || /(\d{3,})\s*!/.test(text)) return { ok: false, message: 'That factorial is too big for this tool.' };

  const lower = text.replace(/[A-Za-z]+/g, (word) => word.toLowerCase());
  const engine = load();
  const names = scope(angle);
  let exact: unknown;
  try {
    exact = engine.exactEvaluate(lower, { ...names });
  } catch {
    exact = undefined;
  }
  if (isFraction(exact)) {
    const n = Number(exact.n) * (Number(exact.s) < 0 ? -1 : 1);
    const d = Number(exact.d);
    if (Number.isFinite(n) && Number.isFinite(d) && d !== 0) {
      const whole = d === 1;
      const tidyFraction = !whole && Math.abs(n) < 1e9 && d < 1e6;
      const mixed = tidyFraction && Math.abs(n) > d ? `${n < 0 ? '−' : ''}${Math.floor(Math.abs(n) / d)} ${Math.abs(n) % d}/${d}` : null;
      return { ok: true, value: showNumber(n / d), fraction: tidyFraction ? `${n}/${d}`.replace('-', '−') : null, mixed };
    }
  }
  let value: unknown;
  try {
    value = engine.plainEvaluate(lower, { ...names });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/parenthesis|bracket/i.test(message)) return { ok: false, message: 'Check the brackets: one is missing.' };
    return { ok: false, message: 'That could not be worked out. Check how it is written.' };
  }
  const number = isFraction(value) ? Number(value) : value;
  if (typeof number !== 'number') return { ok: false, message: 'That does not give one number.' };
  if (Number.isNaN(number)) return { ok: false, message: 'That has no real-number answer.' };
  if (!Number.isFinite(number)) return { ok: false, message: 'That is too big, or it divides by zero.' };
  return { ok: true, value: showNumber(number), fraction: null, mixed: null };
}

/* ------------------------------------------------------------------ algebra (Nerdamer) */

const SUPER: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** Highest power first inside one bracket-free sum: `-3+x` becomes `x-3`, `1+3*x+x^2` becomes `x^2+3*x+1`. */
function highestFirst(sum: string): string {
  if (/[a-z]{2,}|\^-|[=,>]/i.test(sum)) return sum;
  const terms = sum.match(/[+-]?[^+-]+/g);
  if (!terms || terms.length < 2 || terms.join('') !== sum) return sum;
  const degree = (term: string) => [...term.matchAll(/[a-z](?:\^(\d+))?/gi)].reduce((total, m) => total + (m[1] ? Number(m[1]) : 1), 0);
  const sorted = terms.map((term, index) => ({ term, index, degree: degree(term) })).sort((a, b) => b.degree - a.degree || a.index - b.index);
  return sorted.map(({ term }, index) => (/^[+-]/.test(term) ? (index === 0 && term[0] === '+' ? term.slice(1) : term) : index === 0 ? term : `+${term}`)).join('');
}

/** Nerdamer writes `1+3*x+3*x^2`; a student reads `x² + 3x + 1` more easily. Only the look changes, never the value. */
export function pretty(text: string): string {
  const ordered = /[()]/.test(text) ? text.replace(/\(([^()]*)\)/g, (_, inner: string) => `(${highestFirst(inner)})`) : highestFirst(text);
  return ordered
    .replace(/\b_n\b/g, 'n')
    .replace(/(\d+|[a-z])\^\(1\/2\)/g, '√$1')
    .replace(/\^\((-?\d+)\)/g, (_, digits: string) => [...digits].map((c) => SUPER[c]).join(''))
    .replace(/\^(\d+)/g, (_, digits: string) => [...digits].map((c) => SUPER[c]).join(''))
    .replace(/(\d|\))\*(?=[A-Za-z(√])/g, '$1')
    .replace(/(?<![a-z])([a-z][⁰¹²³⁴⁵⁶⁷⁸⁹]*)\*(?=[a-z](?![a-z]))/g, '$1')
    .replace(/\*/g, '·')
    .replace(/(?<=[^(+\-·/^,= ])([+-])(?=[^ ])/g, ' $1 ')
    .replace(/-/g, '−')
    .replace(/\bsqrt\b/g, '√')
    .replace(/\bpi\b/g, 'π');
}

/** Splits `{3, 2}` or `[a, b]` at the commas that are not inside brackets. */
function members(text: string): string[] {
  const inner = text.trim().replace(/^[{[]/, '').replace(/[}\]]$/, '');
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < inner.length; i += 1) {
    const c = inner[i];
    if (c === '(' || c === '[' || c === '{') depth += 1;
    else if (c === ')' || c === ']' || c === '}') depth -= 1;
    else if (c === ',' && depth === 0) {
      out.push(inner.slice(from, i).trim());
      from = i + 1;
    }
  }
  const last = inner.slice(from).trim();
  if (last) out.push(last);
  return out;
}

/** `2xy` means 2·x·y at school; Nerdamer would read `xy` as one name. Known words (sin, sqrt…) are left whole. */
function prepare(input: string): { text: string; letters: string[] } | { problem: string } {
  const text = tidy(input);
  if (!text) return { problem: 'Type the algebra first.' };
  if (!/^[0-9A-Za-z+\-*/^().= ]+$/.test(text)) return { problem: 'Use numbers, letters, + − × ÷ ^ ( ) and =.' };
  const big = tooBig(text);
  if (big) return { problem: big };
  const letters = new Set<string>();
  const spelled = text.replace(/[A-Za-z]+/g, (word) => {
    const lower = word.toLowerCase();
    if (ALGEBRA_WORDS.has(lower)) return lower;
    for (const letter of word) letters.add(letter);
    return word.split('').join('*');
  });
  if (letters.size > 4) return { problem: 'Use at most four different letters.' };
  return { text: spelled, letters: [...letters].sort() };
}

function approx(exact: string): string | null {
  if (/^-?\d+$/.test(exact) || /[a-zA-Z_]/.test(exact.replace(/sqrt|pi/g, ''))) return null;
  try {
    const value = Number(nerdamer(exact).evaluate().toString());
    if (!Number.isFinite(value)) return null;
    const short = String(Number(value.toPrecision(6)));
    return short === exact ? null : short;
  } catch {
    return null;
  }
}

const FAILED = 'That could not be worked out. Check how it is written.';

/** Solve an equation for one letter, or expand, factorise or simplify an expression. */
export function algebra(task: AlgebraTask, input: string, unknown?: string): AlgebraResult {
  const ready = prepare(input);
  if ('problem' in ready) return { ok: false, message: ready.problem };
  const sides = ready.text.split('=');
  try {
    if (task === 'solve') {
      if (sides.length > 2) return { ok: false, message: 'Use one = sign.' };
      if (sides.some((side) => !side.trim())) return { ok: false, message: 'Write something on both sides of the = sign.' };
      if (ready.letters.length === 0) return { ok: false, message: 'There is no letter to solve for. Try 2x + 3 = 11.' };
      const letter = unknown && ready.letters.includes(unknown) ? unknown : ready.letters.includes('x') ? 'x' : ready.letters[0];
      const equation = sides.length === 2 ? ready.text : `${ready.text}=0`;
      const found = members(nerdamer(`solve(${equation},${letter})`).toString());
      if (found.length === 0) return { ok: true, lines: [], note: 'No solution was found for this equation.' };
      const complex = found.some((value) => /(^|[^a-z])i([^a-z]|$)/.test(value));
      const periodic = found.some((value) => value.includes('_n'));
      const lines = found.map((value) => {
        const near = approx(value);
        return `${letter} = ${pretty(value)}${near ? `  ≈ ${near.replace('-', '−')}` : ''}`;
      });
      const note = periodic ? 'n is any whole number. Angles are in radians.' : complex ? 'Answers with i are not real numbers.' : sides.length === 1 ? 'No = sign was given, so this solves "= 0".' : null;
      return { ok: true, lines, note };
    }
    if (sides.length > 1) return { ok: false, message: 'Leave out the = sign here, or use Solve.' };
    const result = task === 'expand' ? nerdamer(ready.text).expand().toString() : nerdamer(`${task}(${ready.text})`).toString();
    return { ok: true, lines: [pretty(result)], note: null };
  } catch {
    return { ok: false, message: FAILED };
  }
}

/** Two equations, two unknowns (simultaneous equations). */
export function solvePair(first: string, second: string): AlgebraResult {
  const a = prepare(first);
  const b = prepare(second);
  if ('problem' in a) return { ok: false, message: a.problem };
  if ('problem' in b) return { ok: false, message: b.problem };
  if (!a.text.includes('=') || !b.text.includes('=')) return { ok: false, message: 'Each line needs an = sign.' };
  const letters = [...new Set([...a.letters, ...b.letters])].sort();
  if (letters.length !== 2) return { ok: false, message: 'Use exactly two different letters, for example x and y.' };
  try {
    const text = String(nerdamer.solveSystem([a.text, b.text], letters));
    const sets = text.match(/\{[^}]*\}/g) ?? [];
    if (sets.length === 0) return { ok: true, lines: [], note: 'These two equations have no common solution.' };
    const lines: string[] = [];
    let free = false;
    for (const set of sets.slice(0, 4)) {
      for (const part of members(set)) {
        const [name, value] = part.split('=>').map((piece) => piece.trim());
        if (!name || value === undefined) continue;
        if (name === value) {
          free = true;
          continue;
        }
        lines.push(`${name} = ${pretty(value)}`);
      }
    }
    return { ok: true, lines, note: free ? 'The two equations say the same thing, so there are many solutions.' : null };
  } catch {
    return { ok: false, message: FAILED };
  }
}
