import { evaluate, type AngleMode } from '../math/expression';
import { expressionText, formatNumber, toFraction, fractionText } from '../math/format';

/**
 * What the calculator keys do to the expression, as pure functions so every key can be tested without a screen.
 * The expression is kept as the text the student sees (with × ÷ − √ π), and parsed only when they press "=".
 * A cursor says where typing goes, so a sum can be corrected in the middle instead of rubbed out from the end.
 */

/** What "=" repeats when pressed again: the operator and the number that followed it ("+3" in 5+3). */
export interface LastOperation {
  operator: '+' | '−' | '×' | '÷' | '^';
  operand: string;
}

export interface CalcState {
  expression: string;
  /** Where the next key goes: 0 is before the first character, `expression.length` is the end. */
  cursor: number;
  /** True right after "=": the next digit starts a new calculation, the next operator carries on from the answer. */
  justEvaluated: boolean;
  /** The last answer, kept at full precision. */
  answer: number | null;
  error: string | null;
  /** Set by "=" when the sum ended in "operator number", so a second "=" can do it again on the answer. */
  lastOperation: LastOperation | null;
}

export const initialCalcState: CalcState = { expression: '', cursor: 0, justEvaluated: false, answer: null, error: null, lastOperation: null };

/** A key that adds text. Function keys end with "(" so the next thing typed is inside the brackets. */
export type CalcKey =
  | { type: 'text'; text: string }
  | { type: 'clear' }
  | { type: 'delete' }
  | { type: 'equals' }
  | { type: 'sign' }
  | { type: 'ans' }
  | { type: 'move'; direction: -1 | 1 };

export const FUNCTION_TOKENS = ['sin⁻¹(', 'cos⁻¹(', 'tan⁻¹(', 'sinh(', 'cosh(', 'tanh(', 'sin(', 'cos(', 'tan(', 'log2(', 'logb(', 'log(', 'ln(', 'abs(', 'root(', 'mod(', 'Ans', '√('];

/** Most digits in one number, as on a handheld calculator: past this a double cannot hold them all anyway. */
export const MAX_DIGITS = 15;

const OPERATORS = ['+', '−', '×', '÷', '^'];
const isOperator = (c: string) => OPERATORS.includes(c);
const isDigit = (c: string | undefined) => !!c && c >= '0' && c <= '9';

/** Open brackets minus closed ones. */
export const unclosed = (expr: string) => [...expr].reduce((n, c) => (c === '(' ? n + 1 : c === ')' ? n - 1 : n), 0);

/** How many ")" the sum is missing: shown faintly in the display, and added by "=". */
export const missingClosers = (expr: string) => Math.max(0, unclosed(expr));

/** The number being typed at the end of the expression ("12.5" in "3+12.5"), or ''. */
const trailingNumber = (expr: string) => /(\d*\.?\d*)$/.exec(expr)?.[1] ?? '';

/** Adds the text of a key to the end of `expr`, tidying doubled operators and decimal points. */
function insertText(expr: string, text: string): string {
  const last = expr.slice(-1);
  if (text === '.') {
    if (trailingNumber(expr).includes('.')) return expr;
    return isDigit(last) || expr === '' || isOperator(last) || last === '(' ? (isDigit(last) ? `${expr}.` : `${expr}0.`) : `${expr}×0.`;
  }
  if (isDigit(text)) {
    // A number is at most MAX_DIGITS long.
    if (trailingNumber(expr).replace('.', '').length >= MAX_DIGITS) return expr;
    return `${expr}${text}`;
  }
  if (isOperator(text)) {
    if (expr === '') return text === '−' ? '−' : expr;
    if (isOperator(last)) {
      // "5 × −3" is allowed; otherwise a new operator replaces the one before it.
      if (text === '−' && (last === '×' || last === '÷' || last === '^')) return `${expr}−`;
      const base = expr.slice(0, -1);
      return base === '' || isOperator(base.slice(-1)) ? expr : `${base}${text}`;
    }
    if (last === '(') return text === '−' ? `${expr}−` : expr;
    return `${expr}${text}`;
  }
  if (text === ')') return unclosed(expr) > 0 && last !== '(' && !isOperator(last) ? `${expr})` : expr;
  if (text === '!' || text === '%' || text === '°' || text === '²' || text === '³') {
    return expr === '' || isOperator(last) || last === '(' ? expr : `${expr}${text}`;
  }
  // A function or constant directly after a number or ")" is a product: (2+1)3 and 2π all parse as multiplication.
  return `${expr}${text}`;
}

/** Removes the last key press: a whole "sin(" at once, otherwise one character. */
export function deleteLast(expr: string): string {
  for (const token of FUNCTION_TOKENS) if (expr.endsWith(token)) return expr.slice(0, -token.length);
  return [...expr].slice(0, -1).join('');
}

/** Flips the sign of the number at the end ("5" → "(−5)", "(−5)" → "5"); on an empty line it starts a negative number. */
export function toggleSign(expr: string): string {
  if (expr === '') return '−';
  const negated = /\(−(\d*\.?\d+(?:e[+-]?\d+)?)\)$/.exec(expr);
  if (negated) return expr.slice(0, negated.index) + negated[1];
  const num = /(\d*\.?\d+(?:e[+-]?\d+)?)$/.exec(expr);
  if (num) return `${expr.slice(0, num.index)}(−${num[1]})`;
  const after = /\)$/.exec(expr);
  if (after) return `−(${expr})`;
  return expr;
}

export interface CalcContext {
  angle: AngleMode;
}

/** Puts `text` into the sum at the cursor (the part after the cursor is left as it is). */
function typeAtCursor(state: CalcState, text: string): CalcState {
  const left = state.expression.slice(0, state.cursor);
  const right = state.expression.slice(state.cursor);
  const next = insertText(left, text);
  return { ...state, expression: next + right, cursor: next.length };
}

/** The operator and operand a sum ends with at its top level ("5+3" → +, 3), or null when it does not end that way. */
export function lastOperationOf(expression: string): LastOperation | null {
  const m = /([+−×÷^])(\(−?\d+(?:\.\d+)?\)|\d+(?:\.\d+)?|π|e)$/.exec(expression);
  if (!m || m.index === 0) return null;
  // Only when the operator is not inside brackets: "2×(3+4)" must not repeat "+4".
  if (unclosed(expression.slice(0, m.index)) !== 0) return null;
  return { operator: m[1] as LastOperation['operator'], operand: m[2] };
}

/** One step left or right: over a whole function name ("sin(") at a time, so the cursor never lands inside one. */
export function moveCursor(expression: string, cursor: number, direction: -1 | 1): number {
  if (direction === -1) {
    const left = expression.slice(0, cursor);
    const token = FUNCTION_TOKENS.find((t) => left.endsWith(t));
    return Math.max(0, cursor - (token ? token.length : 1));
  }
  const right = expression.slice(cursor);
  const token = FUNCTION_TOKENS.find((t) => right.startsWith(t));
  return Math.min(expression.length, cursor + (token ? token.length : 1));
}

/** Applies one key. `equals` does not record history: the caller does that from the new state. */
export function pressKey(state: CalcState, key: CalcKey, ctx: CalcContext): CalcState {
  const clean: CalcState = { ...state, error: null };
  switch (key.type) {
    case 'clear':
      return { ...initialCalcState, answer: state.answer };
    case 'move': {
      // After "=" the whole answer is on screen: moving into it lets it be edited.
      const base = state.justEvaluated ? { ...clean, justEvaluated: false, lastOperation: null } : clean;
      return { ...base, cursor: moveCursor(base.expression, base.cursor, key.direction) };
    }
    case 'delete': {
      if (state.justEvaluated) return { ...clean, justEvaluated: false, lastOperation: null, cursor: clean.expression.length };
      const left = state.expression.slice(0, state.cursor);
      const right = state.expression.slice(state.cursor);
      const kept = deleteLast(left);
      return { ...clean, expression: kept + right, cursor: kept.length };
    }
    case 'sign': {
      if (state.justEvaluated && state.answer !== null) {
        const next = toggleSign(expressionText(state.answer));
        return { ...clean, expression: next, cursor: next.length, justEvaluated: false, lastOperation: null };
      }
      // Applies to the number before the cursor.
      const left = state.expression.slice(0, state.cursor);
      const right = state.expression.slice(state.cursor);
      const next = toggleSign(left);
      return { ...clean, expression: next + right, cursor: next.length };
    }
    case 'ans': {
      if (state.justEvaluated) return { ...clean, expression: 'Ans', cursor: 3, justEvaluated: false, lastOperation: null };
      return typeAtCursor(clean, 'Ans');
    }
    case 'text': {
      const { text } = key;
      // After "=": operators and postfix marks carry on from the answer, anything else starts afresh.
      if (state.justEvaluated) {
        const carries = isOperator(text) || ['!', '%', '°', '²', '³'].includes(text);
        const base = carries && state.answer !== null ? expressionText(state.answer) : '';
        const next = insertText(base, text);
        return { ...clean, expression: next, cursor: next.length, justEvaluated: false, lastOperation: null };
      }
      return typeAtCursor(clean, text);
    }
    case 'equals': {
      // A second "=" does the last step again on the answer: 2+3 = 5, = 8, = 11.
      if (state.justEvaluated && state.lastOperation && state.answer !== null) {
        const { operator, operand } = state.lastOperation;
        const sum = `${expressionText(state.answer)}${operator}${operand}`;
        const again = evaluate(sum, { angle: ctx.angle, ans: state.answer });
        if (!again.ok) return { ...state, error: again.error.message };
        return { ...state, expression: sum, cursor: sum.length, justEvaluated: true, answer: again.value, error: null };
      }
      // A dangling operator ("8×") is ignored rather than an error, and open brackets are closed, as a handheld calculator does.
      const trimmed = state.expression.replace(/[+−×÷^]+$/, '');
      if (trimmed.trim() === '') return clean;
      const closed = trimmed + ')'.repeat(missingClosers(trimmed));
      const result = evaluate(closed, { angle: ctx.angle, ans: state.answer ?? 0 });
      if (!result.ok) return { ...state, error: result.error.message };
      return { expression: closed, cursor: closed.length, justEvaluated: true, answer: result.value, error: null, lastOperation: lastOperationOf(closed) };
    }
  }
}

/** A running total shown faintly under the expression while typing; null while the expression is incomplete or invalid. */
export function preview(state: CalcState, ctx: CalcContext): number | null {
  if (state.justEvaluated || state.expression.trim() === '') return null;
  // Not worth showing for a bare number.
  if (/^[−-]?\d*\.?\d*$/.test(state.expression)) return null;
  const closed = state.expression + ')'.repeat(missingClosers(state.expression));
  const result = evaluate(closed, { angle: ctx.angle, ans: state.answer ?? 0 });
  return result.ok ? result.value : null;
}

/**
 * The number the memory keys work on: the answer on screen, else the running total, else the number being typed.
 * Null when there is nothing meaningful yet.
 */
export function currentValue(state: CalcState, ctx: CalcContext): number | null {
  if (state.justEvaluated && state.answer !== null) return state.answer;
  const running = preview(state, ctx);
  if (running !== null) return running;
  const typed = state.expression.trim();
  return /^[−-]?(\d+\.?\d*|\.\d+)$/.test(typed) ? Number(typed.replace('−', '-')) : null;
}

export interface Shown {
  /** The answer as text. */
  text: string;
  /** The same answer as a simple fraction ("3/4"), when it is exactly one. */
  fraction: string | null;
}

export function shownResult(value: number): Shown {
  const f = toFraction(value);
  return { text: formatNumber(value), fraction: f ? fractionText(f) : null };
}

/**
 * Puts a value (an earlier answer, or an earlier expression) into the line being typed. After "=" or on an empty line it starts
 * the line; otherwise it goes at the cursor, after an operator or bracket, or is multiplied by what is already there so
 * nothing merges into a different number ("5" and "7" must not become "57").
 */
export function insertValue(state: CalcState, text: string): CalcState {
  const wrapped = /^[-−]/.test(text) && !/[+×÷^−-]/.test(text.slice(1)) ? `(${text.replace('-', '−')})` : text;
  if (state.justEvaluated) return { ...state, expression: wrapped, cursor: wrapped.length, justEvaluated: false, lastOperation: null, error: null };
  const left = state.expression.slice(0, state.cursor);
  const right = state.expression.slice(state.cursor);
  const last = left.slice(-1);
  const joined = left === '' || isOperator(last) || last === '(' || last === ',' ? `${left}${wrapped}` : `${left}×${wrapped}`;
  // What follows must not run into the value either ("0.5" in front of a 3 would become 0.53).
  const glue = right !== '' && /^[\d.(πe]|^[a-zA-Z√]/.test(right) ? '×' : '';
  return { ...state, expression: joined + glue + right, cursor: joined.length, justEvaluated: false, lastOperation: null, error: null };
}
