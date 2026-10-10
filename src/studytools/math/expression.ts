/**
 * A small, safe expression engine for the calculator and the graph plotter.
 *
 * Nothing here evaluates user text as JavaScript: the text is split into tokens, parsed by a recursive-descent parser into a
 * tree of known operations, and compiled to closures. Only the functions and constants listed below can ever run.
 *
 * Grammar (loosest to tightest):
 *   sum     = product (("+" | "-") product)*
 *   product = unary (("×" | "÷" | implicit) unary)*       implicit: 2π, 3(4+5), 2sin(x), (a)(b)
 *   unary   = ("-" | "+") unary | power
 *   power   = postfix ("^" unary)?                         right associative: 2^3^2 = 2^9
 *   postfix = atom ("!" | "%" | "°" | "²" | "³")*
 *   atom    = number | "(" sum ")" | name "(" args ")" | "√" atom | constant | "x" | "Ans"
 */

export type AngleMode = 'deg' | 'rad';

export type ExpressionErrorCode = 'syntax' | 'divzero' | 'domain' | 'overflow' | 'unknown';

/** A problem with the expression, in words a student can act on. */
export class ExpressionError extends Error {
  constructor(
    readonly code: ExpressionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ExpressionError';
  }
}

/* ------------------------------------------------------------------ tokens */

type Token =
  | { t: 'num'; v: number }
  | { t: 'name'; v: string }
  | { t: 'op'; v: '+' | '-' | '*' | '/' | '^' }
  | { t: 'post'; v: '!' | '%' | '°' | '²' | '³' }
  | { t: 'sqrt' }
  | { t: '(' }
  | { t: ')' }
  | { t: ',' };

const SUPERSCRIPT_INVERSE = /^(sin|cos|tan)⁻¹/;

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const s = source;
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    // Numbers: 12, 3.5, .5, 1.5e3, 2E-4 ("2e" on its own is 2 × e).
    const num = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (num) {
      tokens.push({ t: 'num', v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const inv = SUPERSCRIPT_INVERSE.exec(s.slice(i));
    if (inv) {
      tokens.push({ t: 'name', v: `a${inv[1]}` });
      i += inv[0].length;
      continue;
    }
    if (c === 'π') {
      tokens.push({ t: 'name', v: 'pi' });
      i += 1;
      continue;
    }
    const word = /^[A-Za-z]+/.exec(s.slice(i));
    if (word) {
      let name = word[0];
      // "log10(" and "log2(" keep their digits, but "log100" is log(100): the digits only join the name before a bracket.
      if (name.toLowerCase() === 'log') {
        const digits = /^(10|2)(?=\s*\()/.exec(s.slice(i + name.length));
        if (digits) name += digits[0];
      }
      tokens.push({ t: 'name', v: name });
      i += name.length;
      continue;
    }
    switch (c) {
      case '+':
        tokens.push({ t: 'op', v: '+' });
        break;
      case '-':
      case '−':
      case '–':
        tokens.push({ t: 'op', v: '-' });
        break;
      case '*':
      case '×':
      case '·':
      case '⋅':
        tokens.push({ t: 'op', v: '*' });
        break;
      case '/':
      case '÷':
      case '⁄':
        tokens.push({ t: 'op', v: '/' });
        break;
      case '^':
        tokens.push({ t: 'op', v: '^' });
        break;
      case '!':
      case '%':
      case '°':
      case '²':
      case '³':
        tokens.push({ t: 'post', v: c });
        break;
      case '√':
        tokens.push({ t: 'sqrt' });
        break;
      case '(':
      case '[':
        tokens.push({ t: '(' });
        break;
      case ')':
      case ']':
        tokens.push({ t: ')' });
        break;
      case ',':
      case ';':
        tokens.push({ t: ',' });
        break;
      default:
        throw new ExpressionError('syntax', `Unexpected "${c}".`);
    }
    i += 1;
  }
  return tokens;
}

/* ------------------------------------------------------------------ tree */

type Node =
  | { k: 'num'; v: number }
  | { k: 'var' }
  | { k: 'ans' }
  | { k: 'const'; v: number }
  | { k: 'neg'; a: Node }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { k: 'post'; op: '!' | '%' | '°' | '²' | '³'; a: Node }
  | { k: 'fn'; name: string; args: Node[] };

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };

/** Function name → how many arguments it takes. */
const FUNCTIONS: Record<string, number> = {
  sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1,
  sinh: 1, cosh: 1, tanh: 1,
  log: 1, log10: 1, log2: 1, ln: 1, exp: 1,
  sqrt: 1, cbrt: 1, abs: 1, floor: 1, ceil: 1, round: 1, sign: 1, fact: 1,
  root: 2, logb: 2, pow: 2, mod: 2, min: 2, max: 2,
};

const ALIASES: Record<string, string> = {
  arcsin: 'asin', arccos: 'acos', arctan: 'atan', sqr: 'sqrt', lg: 'log10', nroot: 'root', factorial: 'fact',
};

const canonicalName = (raw: string) => {
  const n = raw.toLowerCase();
  return ALIASES[n] ?? n;
};

class Parser {
  private pos = 0;
  constructor(
    private readonly tokens: Token[],
    private readonly allowX: boolean,
  ) {}

  parse(): Node {
    if (this.tokens.length === 0) throw new ExpressionError('syntax', 'Type an expression first.');
    const node = this.sum();
    if (this.pos < this.tokens.length) {
      const t = this.tokens[this.pos];
      throw new ExpressionError('syntax', t.t === ')' ? 'There is a ")" without a matching "(".' : `Unexpected ${describe(t)}.`);
    }
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private sum(): Node {
    let left = this.product();
    for (;;) {
      const t = this.peek();
      if (t?.t === 'op' && (t.v === '+' || t.v === '-')) {
        this.pos += 1;
        left = { k: 'bin', op: t.v, a: left, b: this.product() };
      } else return left;
    }
  }

  private startsAtom(t: Token | undefined): boolean {
    return !!t && (t.t === 'num' || t.t === 'name' || t.t === '(' || t.t === 'sqrt');
  }

  private product(): Node {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (t?.t === 'op' && (t.v === '*' || t.v === '/')) {
        this.pos += 1;
        left = { k: 'bin', op: t.v, a: left, b: this.unary() };
      } else if (this.startsAtom(t)) {
        // Implicit multiplication: 2π, 3(4+5), (1+2)(3+4), 2sin(x). Two bare numbers side by side are a typing slip, not a product.
        if (t!.t === 'num' && this.tokens[this.pos - 1]?.t === 'num') throw new ExpressionError('syntax', 'Two numbers need an operator between them.');
        left = { k: 'bin', op: '*', a: left, b: this.unary() };
      } else return left;
    }
  }

  private unary(): Node {
    const t = this.peek();
    if (t?.t === 'op' && (t.v === '-' || t.v === '+')) {
      this.pos += 1;
      const inner = this.unary();
      return t.v === '-' ? { k: 'neg', a: inner } : inner;
    }
    return this.power();
  }

  private power(): Node {
    const base = this.postfix();
    const t = this.peek();
    if (t?.t === 'op' && t.v === '^') {
      this.pos += 1;
      return { k: 'bin', op: '^', a: base, b: this.unary() };
    }
    return base;
  }

  private postfix(): Node {
    let node = this.atom();
    for (;;) {
      const t = this.peek();
      if (t?.t === 'post') {
        this.pos += 1;
        node = { k: 'post', op: t.v, a: node };
      } else return node;
    }
  }

  private atom(): Node {
    const t = this.peek();
    if (!t) throw new ExpressionError('syntax', 'The expression ends too soon.');
    this.pos += 1;
    switch (t.t) {
      case 'num':
        return { k: 'num', v: t.v };
      case '(': {
        const inner = this.sum();
        if (this.peek()?.t !== ')') throw new ExpressionError('syntax', 'A "(" is not closed.');
        this.pos += 1;
        return inner;
      }
      case 'sqrt': {
        // "√144", "√(2+2)", and "√√16": the root of the next atom.
        const operand = this.postfixNoPower();
        return { k: 'fn', name: 'sqrt', args: [operand] };
      }
      case 'name':
        return this.named(t.v);
      case 'op':
        throw new ExpressionError('syntax', `"${t.v === '*' ? '×' : t.v === '/' ? '÷' : t.v}" needs a number before it.`);
      case ')':
        throw new ExpressionError('syntax', 'There is a ")" without a matching "(".');
      case ',':
        throw new ExpressionError('syntax', 'A "," only belongs inside a function such as root(27, 3).');
      case 'post':
        throw new ExpressionError('syntax', `"${t.v}" needs a number before it.`);
    }
  }

  /** The operand of √: an atom with its own factorial/percent/degree marks, but not a power ("√9^2" is (√9)^2). */
  private postfixNoPower(): Node {
    return this.postfix();
  }

  private named(raw: string): Node {
    const lower = raw.toLowerCase();
    if (lower === 'x') {
      if (!this.allowX) throw new ExpressionError('syntax', 'The calculator has no variable x here. Use the Graph Plotter for functions of x.');
      return { k: 'var' };
    }
    if (lower === 'ans') return { k: 'ans' };
    const name = canonicalName(raw);
    if (name in CONSTANTS && this.peek()?.t !== '(') return { k: 'const', v: CONSTANTS[name] };
    if (name in FUNCTIONS) {
      if (this.peek()?.t !== '(') {
        // "sin30" or "ln2": a function followed straight by its single argument.
        if (FUNCTIONS[name] === 1) return { k: 'fn', name, args: [this.postfix()] };
        throw new ExpressionError('syntax', `${raw} needs brackets: ${raw}(…).`);
      }
      this.pos += 1;
      const args: Node[] = [this.sum()];
      while (this.peek()?.t === ',') {
        this.pos += 1;
        args.push(this.sum());
      }
      if (this.peek()?.t !== ')') throw new ExpressionError('syntax', `The bracket after ${raw} is not closed.`);
      this.pos += 1;
      if (args.length !== FUNCTIONS[name]) throw new ExpressionError('syntax', `${raw} needs ${FUNCTIONS[name]} value${FUNCTIONS[name] === 1 ? '' : 's'}, not ${args.length}.`);
      return { k: 'fn', name, args };
    }
    // "xy" or "2xy": a run of single letters is read as a product of variables, which only x can be.
    if (this.allowX && /^[xX]+$/.test(raw)) throw new ExpressionError('syntax', 'Put a "×" between variables.');
    throw new ExpressionError('syntax', `"${raw}" is not a known function or constant.`);
  }
}

function describe(t: Token): string {
  switch (t.t) {
    case 'num':
      return `number ${t.v}`;
    case 'name':
      return `"${t.v}"`;
    case 'op':
      return `"${t.v === '*' ? '×' : t.v === '/' ? '÷' : t.v}"`;
    case 'post':
      return `"${t.v}"`;
    case 'sqrt':
      return '"√"';
    case '(':
      return '"("';
    case ')':
      return '")"';
    case ',':
      return '","';
  }
}

/* ------------------------------------------------------------------ evaluation */

interface Env {
  x: number;
  ans: number;
}

interface Options {
  angle: AngleMode;
  /** Throw on a division by zero, a number outside a function's domain, or an overflow. When false, they give ±Infinity / NaN (for plotting). */
  strict: boolean;
}

type Compiled = (env: Env) => number;

const toRad = (a: number, angle: AngleMode) => (angle === 'deg' ? (a * Math.PI) / 180 : a);
const fromRad = (r: number, angle: AngleMode) => (angle === 'deg' ? (r * 180) / Math.PI : r);
/** Removes the 1e-16 noise that makes sin(180°) not exactly 0. */
const snap = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v);

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) return NaN;
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i += 1) r *= i;
  return r;
}

function realRoot(x: number, n: number): number {
  if (n === 0) return NaN;
  if (x < 0) {
    // An odd integer root of a negative number is real; anything else is not.
    return Number.isInteger(n) && Math.abs(n) % 2 === 1 ? -Math.pow(-x, 1 / n) : NaN;
  }
  return Math.pow(x, 1 / n);
}

function applyFunction(name: string, a: number[], o: Options): number {
  const [x, y] = a;
  switch (name) {
    case 'sin':
      return snap(Math.sin(toRad(x, o.angle)));
    case 'cos':
      return snap(Math.cos(toRad(x, o.angle)));
    case 'tan': {
      if (o.angle === 'deg' && Math.abs(((x % 180) + 180) % 180) === 90) return NaN;
      const r = Math.tan(toRad(x, o.angle));
      return Math.abs(r) > 1e15 ? NaN : snap(r);
    }
    case 'asin':
      return Math.abs(x) <= 1 + 1e-12 ? snap(fromRad(Math.asin(Math.max(-1, Math.min(1, x))), o.angle)) : NaN;
    case 'acos':
      return Math.abs(x) <= 1 + 1e-12 ? snap(fromRad(Math.acos(Math.max(-1, Math.min(1, x))), o.angle)) : NaN;
    case 'atan':
      return snap(fromRad(Math.atan(x), o.angle));
    case 'sinh':
      return Math.sinh(x);
    case 'cosh':
      return Math.cosh(x);
    case 'tanh':
      return Math.tanh(x);
    case 'log':
    case 'log10':
      return x > 0 ? Math.log10(x) : NaN;
    case 'log2':
      return x > 0 ? Math.log2(x) : NaN;
    case 'ln':
      return x > 0 ? Math.log(x) : NaN;
    case 'exp':
      return Math.exp(x);
    case 'sqrt':
      return x >= 0 ? Math.sqrt(x) : NaN;
    case 'cbrt':
      return Math.cbrt(x);
    case 'abs':
      return Math.abs(x);
    case 'floor':
      return Math.floor(x);
    case 'ceil':
      return Math.ceil(x);
    case 'round':
      return Math.round(x);
    case 'sign':
      return Math.sign(x);
    case 'fact':
      return factorial(x);
    case 'root':
      return realRoot(x, y);
    case 'logb':
      return x > 0 && y > 0 && y !== 1 ? Math.log(x) / Math.log(y) : NaN;
    case 'pow':
      return Math.pow(x, y);
    case 'mod':
      return y === 0 ? NaN : x - y * Math.floor(x / y);
    case 'min':
      return Math.min(x, y);
    case 'max':
      return Math.max(x, y);
    default:
      return NaN;
  }
}

const FRIENDLY: Record<string, string> = {
  sqrt: '√', ln: 'ln', log: 'log', log10: 'log', log2: 'log₂', asin: 'sin⁻¹', acos: 'cos⁻¹', atan: 'tan⁻¹', fact: 'n!', tan: 'tan', root: 'ⁿ√', logb: 'logₐ', mod: 'mod',
};

function domainMessage(name: string, args: number[]): string {
  const label = FRIENDLY[name] ?? name;
  switch (name) {
    case 'sqrt':
      return 'The square root of a negative number is not a real number.';
    case 'log':
    case 'log10':
    case 'log2':
    case 'ln':
    case 'logb':
      return `${label} is only defined for numbers greater than 0.`;
    case 'asin':
    case 'acos':
      return `${label} is only defined for values from −1 to 1.`;
    case 'tan':
      return 'tan is undefined at this angle.';
    case 'fact':
      return 'A factorial needs a whole number from 0 to 170.';
    case 'root':
      return 'That root is not a real number.';
    case 'mod':
      return 'The remainder is undefined when dividing by 0.';
    default:
      return `${label}(${args.join(', ')}) is not defined.`;
  }
}

function compileNode(node: Node, o: Options): Compiled {
  const strict = o.strict;
  const check = (v: number, what: () => ExpressionError): number => {
    if (strict && !Number.isFinite(v)) throw what();
    return v;
  };
  switch (node.k) {
    case 'num':
      return () => node.v;
    case 'const':
      return () => node.v;
    case 'var':
      return (env) => env.x;
    case 'ans':
      return (env) => env.ans;
    case 'neg': {
      const a = compileNode(node.a, o);
      return (env) => -a(env);
    }
    case 'post': {
      const a = compileNode(node.a, o);
      switch (node.op) {
        case '!':
          return (env) => {
            const v = a(env);
            const r = factorial(v);
            if (strict && Number.isNaN(r)) throw new ExpressionError('domain', domainMessage('fact', [v]));
            if (strict && r === Infinity) throw new ExpressionError('overflow', 'That factorial is too large to calculate.');
            return r;
          };
        case '%':
          return (env) => a(env) / 100;
        case '°':
          // A number of degrees, in whatever unit the calculator is working in (so sin(30°) is 0.5 in both modes).
          return (env) => (o.angle === 'deg' ? a(env) : (a(env) * Math.PI) / 180);
        case '²':
          return (env) => Math.pow(a(env), 2);
        case '³':
          return (env) => Math.pow(a(env), 3);
      }
      break;
    }
    case 'bin': {
      const a = compileNode(node.a, o);
      // "200 + 10%" means 200 + 10% of 200, as on a handheld calculator.
      const percentOnRight = (node.op === '+' || node.op === '-') && node.b.k === 'post' && node.b.op === '%';
      const b = percentOnRight ? compileNode((node.b as Extract<Node, { k: 'post' }>).a, o) : compileNode(node.b, o);
      switch (node.op) {
        case '+':
          return percentOnRight ? (env) => { const l = a(env); return l + (l * b(env)) / 100; } : (env) => a(env) + b(env);
        case '-':
          return percentOnRight ? (env) => { const l = a(env); return l - (l * b(env)) / 100; } : (env) => a(env) - b(env);
        case '*':
          return (env) => check(a(env) * b(env), () => new ExpressionError('overflow', 'The result is too large to show.'));
        case '/':
          return (env) => {
            const l = a(env);
            const r = b(env);
            if (strict && r === 0) throw new ExpressionError('divzero', 'Cannot divide by zero.');
            return l / r;
          };
        case '^':
          return (env) => {
            const l = a(env);
            const r = b(env);
            const v = Math.pow(l, r);
            if (strict && l === 0 && r < 0) throw new ExpressionError('divzero', 'Cannot divide by zero (0 to a negative power).');
            if (strict && Number.isNaN(v) && !Number.isNaN(l) && !Number.isNaN(r)) {
              throw new ExpressionError('domain', 'A negative number cannot be raised to a fractional power in real numbers.');
            }
            return check(v, () => new ExpressionError('overflow', 'The result is too large to show.'));
          };
      }
      break;
    }
    case 'fn': {
      const args = node.args.map((n) => compileNode(n, o));
      const { name } = node;
      return (env) => {
        const values = args.map((f) => f(env));
        const r = applyFunction(name, values, o);
        if (strict) {
          if (Number.isNaN(r) && !values.some(Number.isNaN)) throw new ExpressionError('domain', domainMessage(name, values));
          if (!Number.isFinite(r) && Number.isFinite(values[0])) throw new ExpressionError('overflow', 'The result is too large to show.');
        }
        return r;
      };
    }
  }
  return () => NaN;
}

/* ------------------------------------------------------------------ public API */

export interface CompileOptions {
  angle?: AngleMode;
  /** Allow the variable x (the graph plotter). */
  allowX?: boolean;
  /** See `Options.strict`. Defaults to true unless x is allowed. */
  strict?: boolean;
}

export interface Compiled1 {
  /** Evaluates at x (and Ans). */
  (x?: number, ans?: number): number;
}

/** Longest expression accepted, so a pasted essay cannot stall the screen. */
export const MAX_EXPRESSION_LENGTH = 300;

/** Parses and compiles an expression. Throws an `ExpressionError` for anything that is not a valid expression. */
export function compileExpression(source: string, options: CompileOptions = {}): Compiled1 {
  if (source.length > MAX_EXPRESSION_LENGTH) throw new ExpressionError('syntax', `That expression is too long (the limit is ${MAX_EXPRESSION_LENGTH} characters).`);
  const allowX = options.allowX ?? false;
  const tokens = tokenize(source);
  // A stray name such as "sinn" fails with a clear message instead of reading as a product of unknown letters.
  const tree = new Parser(tokens, allowX).parse();
  const run = compileNode(tree, { angle: options.angle ?? 'deg', strict: options.strict ?? !allowX });
  return (x = 0, ans = 0) => run({ x, ans });
}

export type EvaluationResult = { ok: true; value: number } | { ok: false; error: ExpressionError };

/** Evaluates a calculator expression (no variable x) to one number, or says what is wrong with it. Never throws. */
export function evaluate(source: string, options: { angle?: AngleMode; ans?: number } = {}): EvaluationResult {
  try {
    const f = compileExpression(source, { angle: options.angle, strict: true });
    const value = f(0, options.ans ?? 0);
    if (Number.isNaN(value)) return { ok: false, error: new ExpressionError('domain', 'That is not a number.') };
    if (!Number.isFinite(value)) return { ok: false, error: new ExpressionError('overflow', 'The result is too large to show.') };
    return { ok: true, value };
  } catch (error) {
    if (error instanceof ExpressionError) return { ok: false, error };
    // A bug in the engine must never take the screen down.
    return { ok: false, error: new ExpressionError('unknown', 'Something went wrong with that expression.') };
  }
}

/** Compiles a function of x for plotting, with divisions and domain errors giving gaps (NaN) instead of exceptions. */
export function compileFunction(source: string, angle: AngleMode = 'rad'): { ok: true; f: (x: number) => number } | { ok: false; error: ExpressionError } {
  try {
    const f = compileExpression(source, { angle, allowX: true, strict: false });
    return { ok: true, f: (x) => f(x) };
  } catch (error) {
    if (error instanceof ExpressionError) return { ok: false, error };
    return { ok: false, error: new ExpressionError('unknown', 'Something went wrong with that expression.') };
  }
}
