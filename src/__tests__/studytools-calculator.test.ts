import { describe, expect, it } from '@jest/globals';

import { currentValue, initialCalcState, insertValue, lastOperationOf, MAX_DIGITS, missingClosers, moveCursor, pressKey, preview, deleteLast, toggleSign, type CalcKey, type CalcState } from '@/studytools/calculator/engine';
import { ExpressionError, compileExpression, evaluate } from '@/studytools/math/expression';
import { expressionText, formatNumber, toFraction } from '@/studytools/math/format';

const val = (src: string, angle: 'deg' | 'rad' = 'deg') => {
  const r = evaluate(src, { angle });
  if (!r.ok) throw new Error(`${src}: ${r.error.message}`);
  return r.value;
};
const err = (src: string, angle: 'deg' | 'rad' = 'deg') => {
  const r = evaluate(src, { angle });
  if (r.ok) throw new Error(`${src} should have failed, got ${r.value}`);
  return r.error;
};

describe('the required calculator cases', () => {
  it('follows the order of operations', () => {
    expect(val('2 + 3 × 4')).toBe(14);
    expect(val('(2 + 3) × 4')).toBe(20);
    expect(val('2+3*4')).toBe(14);
    expect(val('10 − 4 ÷ 2')).toBe(8);
    expect(val('2^3^2')).toBe(512);
    expect(val('-2^2')).toBe(-4);
    expect(val('(-2)^2')).toBe(4);
  });

  it('√144 is 12', () => {
    expect(val('√144')).toBe(12);
    expect(val('√(144)')).toBe(12);
    expect(val('sqrt(144)')).toBe(12);
  });

  it('sin(30°) is approximately 0.5 in both angle modes', () => {
    expect(val('sin(30°)', 'deg')).toBeCloseTo(0.5, 12);
    expect(val('sin(30°)', 'rad')).toBeCloseTo(0.5, 12);
    expect(val('sin(30)', 'deg')).toBeCloseTo(0.5, 12);
  });

  it('log(100) is 2 (base 10)', () => {
    expect(val('log(100)')).toBe(2);
    expect(val('ln(e)')).toBeCloseTo(1, 12);
  });

  it('division by zero is a controlled error, never a crash', () => {
    const e = err('5 ÷ 0');
    expect(e).toBeInstanceOf(ExpressionError);
    expect(e.code).toBe('divzero');
    expect(err('1/(2-2)').code).toBe('divzero');
    expect(err('0^(-1)').code).toBe('divzero');
  });

  it('invalid expressions are reported, not thrown', () => {
    for (const bad of ['2 +', '(', ')', '2 + * 3', 'sin(', '', '   ', '2 3', 'foo(2)', '1..2', '5 @ 3', '2((', 'root(4)', '√']) {
      const r = evaluate(bad);
      expect(r.ok).toBe(false);
    }
  });
});

describe('the engine', () => {
  it('percentages work like a handheld calculator', () => {
    expect(val('50%')).toBe(0.5);
    expect(val('200 + 10%')).toBe(220);
    expect(val('200 − 10%')).toBe(180);
    expect(val('200 × 10%')).toBe(20);
  });

  it('powers, roots, factorials and constants', () => {
    expect(val('2^10')).toBe(1024);
    expect(val('5²')).toBe(25);
    expect(val('3³')).toBe(27);
    expect(val('root(27, 3)')).toBe(3);
    expect(val('root(−8, 3)')).toBe(-2);
    expect(val('cbrt(8)')).toBe(2);
    expect(val('5!')).toBe(120);
    expect(val('0!')).toBe(1);
    expect(val('abs(−7.5)')).toBe(7.5);
    expect(val('2π')).toBeCloseTo(Math.PI * 2, 12);
    expect(val('e^1')).toBeCloseTo(Math.E, 12);
    expect(val('1.5e3')).toBe(1500);
    expect(val('2e')).toBeCloseTo(2 * Math.E, 12);
  });

  it('implicit multiplication', () => {
    expect(val('3(4+5)')).toBe(27);
    expect(val('(1+2)(3+4)')).toBe(21);
    expect(val('2sin(30)')).toBeCloseTo(1, 12);
    expect(val('2sin30')).toBeCloseTo(1, 12);
  });

  it('trigonometry, in degrees and radians, with exact values at the special angles', () => {
    expect(val('sin(90)')).toBe(1);
    expect(val('cos(180)')).toBe(-1);
    expect(val('sin(180)')).toBe(0);
    expect(val('cos(90)')).toBe(0);
    expect(val('tan(45)')).toBeCloseTo(1, 12);
    expect(val('sin(π/2)', 'rad')).toBe(1);
    expect(val('cos(π)', 'rad')).toBe(-1);
    expect(val('asin(0.5)', 'deg')).toBeCloseTo(30, 10);
    expect(val('acos(0)', 'deg')).toBeCloseTo(90, 10);
    expect(val('atan(1)', 'deg')).toBeCloseTo(45, 10);
    expect(val('atan(1)', 'rad')).toBeCloseTo(Math.PI / 4, 12);
    expect(val('sin⁻¹(1)', 'deg')).toBeCloseTo(90, 10);
    expect(val('180°', 'rad')).toBeCloseTo(Math.PI, 12);
  });

  it('degree and radian mode give different answers for the same number', () => {
    expect(val('sin(90)', 'deg')).toBe(1);
    expect(val('sin(90)', 'rad')).toBeCloseTo(0.8939966636, 9);
  });

  it('domain errors are explained', () => {
    expect(err('√(−4)').code).toBe('domain');
    expect(err('log(0)').code).toBe('domain');
    expect(err('log(−5)').code).toBe('domain');
    expect(err('ln(0)').code).toBe('domain');
    expect(err('asin(2)').code).toBe('domain');
    expect(err('tan(90)', 'deg').code).toBe('domain');
    expect(err('(−8)^(1/3)').code).toBe('domain');
    expect(err('(−1)!').code).toBe('domain');
    expect(err('2.5!').code).toBe('domain');
  });

  it('overflow is reported', () => {
    expect(err('171!').code).toBe('overflow');
    expect(err('10^400').code).toBe('overflow');
    expect(err('1e999').code).toBe('overflow');
    expect(val('170!')).toBeGreaterThan(1e306);
  });

  it('never runs anything but arithmetic: code, property access and statements are refused', () => {
    for (const evil of ['alert(1)', 'process.exit()', 'constructor', 'globalThis', 'x=1', '__proto__', '"a"', '`1`', 'Math.PI', 'eval("1")', 'require("fs")', '1;2', '{}', '() => 1']) {
      const r = evaluate(evil);
      expect(r.ok).toBe(false);
    }
  });

  it('refuses an expression that is far too long', () => {
    const r = evaluate('1+'.repeat(400) + '1');
    expect(r.ok).toBe(false);
  });

  it('keeps the full value internally and only rounds what is shown', () => {
    const v = val('0.1 + 0.2');
    expect(v).toBe(0.30000000000000004);
    expect(formatNumber(v)).toBe('0.3');
    expect(expressionText(v)).toBe('0.3');
    expect(formatNumber(1 / 3)).toBe('0.333333333333');
    expect(formatNumber(123456789012345)).toBe('1.23456789012e14');
    expect(formatNumber(0.00000123)).toBe('0.00000123');
    expect(formatNumber(0.0000001234)).toBe('1.234e-7');
    expect(formatNumber(1e12)).toBe('1e12');
    expect(formatNumber(100)).toBe('100');
    expect(formatNumber(-2.5)).toBe('-2.5');
  });

  it('shows exact fractions only when the number really is one', () => {
    expect(toFraction(0.75)).toEqual({ numerator: 3, denominator: 4 });
    expect(toFraction(-0.5)).toEqual({ numerator: -1, denominator: 2 });
    expect(toFraction(1 / 3)).toEqual({ numerator: 1, denominator: 3 });
    expect(toFraction(Math.PI)).toBeNull();
    expect(toFraction(Math.SQRT2)).toBeNull();
    expect(toFraction(4)).toBeNull();
  });

  it('x is only available to the plotter', () => {
    expect(evaluate('x + 1').ok).toBe(false);
    const f = compileExpression('x^2 + 1', { allowX: true });
    expect(f(3)).toBe(10);
  });
});

describe('the keys', () => {
  const ctx = { angle: 'deg' as const };
  const type = (keys: (string | CalcKey)[], from: CalcState = initialCalcState): CalcState =>
    keys.reduce<CalcState>((s, k) => pressKey(s, typeof k === 'string' ? { type: 'text', text: k } : k, ctx), from);
  const EQ: CalcKey = { type: 'equals' };

  it('builds an expression and evaluates it', () => {
    const s = type(['2', '+', '3', '×', '4', EQ]);
    expect(s.expression).toBe('2+3×4');
    expect(s.answer).toBe(14);
    expect(s.justEvaluated).toBe(true);
  });

  it('ignores an operator left dangling at the end instead of reporting an error', () => {
    const s = type(['8', '×', EQ]);
    expect(s.error).toBeNull();
    expect(s.answer).toBe(8);
    expect(s.expression).toBe('8');
    expect(type(['5', '+', '3', '−', EQ]).answer).toBe(8);
    // Nothing but an operator is still nothing to calculate.
    expect(type(['−', EQ]).answer).toBeNull();
  });

  it('closes open brackets on equals', () => {
    const s = type(['(', '2', '+', '3', EQ]);
    expect(s.answer).toBe(5);
    expect(s.expression).toBe('(2+3)');
  });

  it('continues from the answer with an operator and starts afresh with a digit', () => {
    const done = type(['6', '×', '7', EQ]);
    expect(type(['+', '8', EQ], done).answer).toBe(50);
    expect(type(['9', EQ], done).answer).toBe(9);
  });

  it('replaces a doubled operator and refuses a second decimal point', () => {
    expect(type(['5', '+', '×', '3']).expression).toBe('5×3');
    expect(type(['5', '×', '−', '3']).expression).toBe('5×−3');
    expect(type(['1', '.', '5', '.', '2']).expression).toBe('1.52');
    expect(type(['.']).expression).toBe('0.');
    expect(type(['+']).expression).toBe('');
  });

  it('delete removes a whole function name at once, then single characters', () => {
    expect(deleteLast('2+sin(')).toBe('2+');
    expect(deleteLast('2+√(')).toBe('2+');
    expect(deleteLast('12')).toBe('1');
    expect(deleteLast('')).toBe('');
  });

  it('toggles the sign of the number being typed', () => {
    expect(toggleSign('5')).toBe('(−5)');
    expect(toggleSign('(−5)')).toBe('5');
    expect(toggleSign('3+4')).toBe('3+(−4)');
    expect(toggleSign('')).toBe('−');
    expect(type(['4', '+', '7', { type: 'sign' }, EQ]).answer).toBe(-3);
  });

  it('shows a clear message and keeps the expression when the answer is an error', () => {
    const s = type(['5', '÷', '0', EQ]);
    expect(s.error).toBe('Cannot divide by zero.');
    expect(s.expression).toBe('5÷0');
    expect(s.justEvaluated).toBe(false);
    // Typing on clears the message.
    expect(pressKey(s, { type: 'delete' }, ctx).error).toBeNull();
  });

  it('AC clears the line but keeps the last answer for Ans', () => {
    const done = type(['2', '+', '2', EQ]);
    const cleared = pressKey(done, { type: 'clear' }, ctx);
    expect(cleared.expression).toBe('');
    expect(type([{ type: 'ans' }, '×', '3', EQ], cleared).answer).toBe(12);
  });

  it('previews the running result without committing it', () => {
    expect(preview(type(['2', '+', '3']), ctx)).toBe(5);
    expect(preview(type(['2']), ctx)).toBeNull();
    expect(preview(type(['2', '+']), ctx)).toBeNull();
    expect(preview(type(['(', '2', '+', '3']), ctx)).toBe(5);
  });

  it('uses the angle mode in the calculation', () => {
    const typed = ['sin(', '9', '0', ')'];
    expect(pressKey(type(typed), EQ, { angle: 'deg' }).answer).toBe(1);
    expect(pressKey(type(typed), EQ, { angle: 'rad' }).answer).toBeCloseTo(0.8939966636, 9);
  });
});

describe('reusing earlier values', () => {
  const ctx = { angle: 'deg' as const };
  const EQ: CalcKey = { type: 'equals' };
  it('starts the line after "=", follows an operator, and multiplies otherwise (so digits never merge)', () => {
    const done = pressKey(pressKey(pressKey(initialCalcState, { type: 'text', text: '2' }, ctx), { type: 'text', text: '+' }, ctx), { type: 'text', text: '3' }, ctx);
    const evaluated = pressKey(done, EQ, ctx);
    expect(insertValue(evaluated, '5').expression).toBe('5');
    expect(insertValue(done, '7').expression).toBe('2+3×7');
    const afterOp = pressKey(pressKey(initialCalcState, { type: 'text', text: '4' }, ctx), { type: 'text', text: '×' }, ctx);
    expect(insertValue(afterOp, '0.3').expression).toBe('4×0.3');
    expect(insertValue(afterOp, '-2.5').expression).toBe('4×(−2.5)');
    expect(insertValue(initialCalcState, '12').expression).toBe('12');
  });

  it('a reused expression evaluates to the same answer', () => {
    const state = insertValue(initialCalcState, '(2+3)×4');
    expect(pressKey(state, EQ, ctx).answer).toBe(20);
  });
});

describe('editing in the middle of a sum', () => {
  const ctx = { angle: 'deg' as const };
  const run = (keys: (string | CalcKey)[], from: CalcState = initialCalcState): CalcState =>
    keys.reduce<CalcState>((st, k) => pressKey(st, typeof k === 'string' ? { type: 'text', text: k } : k, ctx), from);
  const left: CalcKey = { type: 'move', direction: -1 };
  const EQ: CalcKey = { type: 'equals' };

  it('keeps the cursor at the end while typing', () => {
    const s = run(['1', '2', '+', '3']);
    expect(s.expression).toBe('12+3');
    expect(s.cursor).toBe(4);
  });

  it('inserts at the cursor, so a wrong digit can be corrected without retyping the end', () => {
    // 12+3 → put a 5 after the 1 → 152+3
    const s = run(['1', '2', '+', '3', left, left, left, '5']);
    expect(s.expression).toBe('152+3');
    expect(s.cursor).toBe(2);
    expect(pressKey(s, EQ, ctx).answer).toBe(155);
  });

  it('deletes the character before the cursor, not the last one', () => {
    const s = run(['1', '2', '3', left, { type: 'delete' }]);
    expect(s.expression).toBe('13');
    expect(s.cursor).toBe(1);
  });

  it('moves over a whole function name at once, never landing inside it', () => {
    const s = run(['2', '+', 'sin(', '3', '0', ')']);
    expect(moveCursor(s.expression, s.expression.length, -1)).toBe(s.expression.length - 1);
    expect(moveCursor('2+sin(30)', 6, -1)).toBe(2);
    expect(moveCursor('2+sin(30)', 2, 1)).toBe(6);
    expect(moveCursor('abc', 0, -1)).toBe(0);
    expect(moveCursor('abc', 3, 1)).toBe(3);
  });

  it('wraps a function around nothing yet: typing sin( mid-sum puts it at the cursor', () => {
    const s = run(['5', '+', '1', '0', left, left, 'sin(']);
    expect(s.expression).toBe('5+sin(10');
  });

  it('after "=" the answer can be edited by moving into it', () => {
    const done = run(['1', '2', '+', '3', EQ]);
    expect(done.justEvaluated).toBe(true);
    const moved = pressKey(done, left, ctx);
    expect(moved.justEvaluated).toBe(false);
    expect(moved.expression).toBe('12+3');
    expect(moved.cursor).toBe(3);
  });

  it('the sign key works on the number before the cursor', () => {
    // 4+7+9 with the cursor after the 7: the sign of the 7 changes, the 9 stays.
    const s = run(['4', '+', '7', '+', '9', left, left, { type: 'sign' }]);
    expect(s.expression).toBe('4+(−7)+9');
    expect(pressKey(s, EQ, ctx).answer).toBe(6);
  });

  it('a value reused from history goes at the cursor, multiplied in so digits never merge', () => {
    // 2+3 with the cursor between the + and the 3: the value goes in and is kept apart from the 3 that follows.
    const s = insertValue(run(['2', '+', '3', left]), '0.5');
    expect(s.expression).toBe('2+0.5×3');
    expect(s.cursor).toBe(5);
    expect(pressKey(s, EQ, ctx).answer).toBe(3.5);
    // After a digit it is multiplied in instead.
    const t = insertValue(run(['2', '3']), '5');
    expect(t.expression).toBe('23×5');
  });
});

describe('repeating "="', () => {
  const ctx = { angle: 'deg' as const };
  const run = (keys: (string | CalcKey)[]): CalcState => keys.reduce<CalcState>((st, k) => pressKey(st, typeof k === 'string' ? { type: 'text', text: k } : k, ctx), initialCalcState);
  const EQ: CalcKey = { type: 'equals' };

  it('does the last step again on the answer', () => {
    const first = run(['2', '+', '3', EQ]);
    expect(first.answer).toBe(5);
    const second = pressKey(first, EQ, ctx);
    expect(second.answer).toBe(8);
    expect(pressKey(second, EQ, ctx).answer).toBe(11);
  });

  it('works for multiplication and division too', () => {
    const six = run(['2', '×', '3', EQ]);
    expect(pressKey(six, EQ, ctx).answer).toBe(18);
    expect(pressKey(pressKey(six, EQ, ctx), EQ, ctx).answer).toBe(54);
    expect(pressKey(run(['9', '0', '÷', '3', EQ]), EQ, ctx).answer).toBe(10);
  });

  it('only repeats a step at the top level, never something inside brackets', () => {
    expect(lastOperationOf('5+3')).toEqual({ operator: '+', operand: '3' });
    expect(lastOperationOf('2×(3+4)')).toBeNull();
    expect(lastOperationOf('(5+3)')).toBeNull();
    expect(lastOperationOf('7')).toBeNull();
    expect(lastOperationOf('2^10')).toEqual({ operator: '^', operand: '10' });
    expect(lastOperationOf('4×(−2)')).toEqual({ operator: '×', operand: '(−2)' });
    expect(lastOperationOf('1+π')).toEqual({ operator: '+', operand: 'π' });
  });

  it('does nothing extra for a plain number, and stops repeating once something new is typed', () => {
    const plain = run(['7', EQ]);
    expect(pressKey(plain, EQ, ctx).answer).toBe(7);
    const afterEdit = run(['2', '+', '3', EQ, '4', EQ]);
    expect(afterEdit.answer).toBe(4);
  });

  it('reports a repeated step that goes wrong', () => {
    const s = pressKey(run(['5', '÷', '0', EQ]), EQ, ctx);
    expect(s.error).toBe('Cannot divide by zero.');
  });
});

describe('number entry limits and helpers', () => {
  const ctx = { angle: 'deg' as const };
  const run = (keys: string[]): CalcState => keys.reduce<CalcState>((st, k) => pressKey(st, { type: 'text', text: k }, ctx), initialCalcState);

  it('stops a number at 15 digits, but a new number can start after an operator', () => {
    const s = run(Array.from({ length: 20 }, () => '7'));
    expect(s.expression).toBe('7'.repeat(MAX_DIGITS));
    expect(run([...Array.from({ length: 16 }, () => '7'), '+', '1']).expression).toBe(`${'7'.repeat(MAX_DIGITS)}+1`);
    // The decimal point does not count as a digit.
    expect(run(['1', '.', ...Array.from({ length: 20 }, () => '2')]).expression.replace('.', '').length).toBe(MAX_DIGITS);
  });

  it('counts the brackets still open', () => {
    expect(missingClosers('2×(3+(4')).toBe(2);
    expect(missingClosers('(1+2)')).toBe(0);
    expect(missingClosers('')).toBe(0);
  });

  it('knows the value the memory keys should use', () => {
    expect(currentValue(initialCalcState, ctx)).toBeNull();
    expect(currentValue(run(['4', '2']), ctx)).toBe(42);
    expect(currentValue(run(['2', '+', '3']), ctx)).toBe(5);
    expect(currentValue(pressKey(run(['6', '×', '7']), { type: 'equals' }, ctx), ctx)).toBe(42);
    expect(currentValue(run(['2', '+']), ctx)).toBeNull();
    expect(currentValue(run(['−', '5']), ctx)).toBe(-5);
  });
});
