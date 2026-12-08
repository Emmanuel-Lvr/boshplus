import { describe, expect, test } from '@jest/globals';

import { algebra, calculate, pretty, solvePair } from '../maths';

const value = (input: string, angle: 'deg' | 'rad' = 'deg') => {
  const result = calculate(input, angle);
  if (!result.ok) throw new Error(result.message);
  return result;
};
const lines = (result: ReturnType<typeof algebra>) => {
  if (!result.ok) throw new Error(result.message);
  return result.lines.join(' | ').replace(/\s+/g, '');
};

describe('calculator (Math.js)', () => {
  test('ordinary sums, in the right order', () => {
    expect(value('2 + 3 * 4').value).toBe('14');
    expect(value('(2 + 3) × 4').value).toBe('20');
    expect(value('10 ÷ 4').value).toBe('2.5');
  });
  test('fractions come back exact', () => {
    const result = value('1/2 + 1/3');
    expect(result.fraction).toBe('5/6');
    expect(value('7/2').mixed).toMatch(/3.*1\/2/);
  });
  test('percentages, powers and roots', () => {
    expect(value('15% of 200').value).toBe('30');
    expect(value('2^10').value).toBe('1024');
    expect(value('sqrt(144)').value).toBe('12');
    expect(value('√81').value).toBe('9');
    expect(value('cbrt(27)').value).toBe('3');
  });
  test('trigonometry in degrees and radians', () => {
    expect(Number(value('sin(30)').value)).toBeCloseTo(0.5, 9);
    expect(Number(value('cos(60)').value)).toBeCloseTo(0.5, 9);
    expect(Number(value('sin(pi/2)', 'rad').value)).toBeCloseTo(1, 9);
  });
  test('logarithms', () => {
    expect(Number(value('log(1000)').value)).toBeCloseTo(3, 9);
    expect(Number(value('ln(e)').value)).toBeCloseTo(1, 9);
    expect(Number(value('log2(8)').value)).toBeCloseTo(3, 9);
  });
  test('says so plainly when the sum cannot be done', () => {
    expect(calculate('').ok).toBe(false);
    expect(calculate('1/0').ok).toBe(false);
    expect(calculate('2 +').ok).toBe(false);
  });
});

describe('nothing a student types can run code', () => {
  const attacks = ['import("fs")', 'evaluate("1+1")', 'parse("2")', 'createUnit("x")', 'cos.constructor("return 1")()', 'eval("1")', 'Function("return 1")()', 'process.exit()', 'require("fs")', 'a = 5', 'f(x) = x', 'globalThis', '[1,2].constructor', 'x.__proto__', '"abc"', '`1`', '1; 2', 'simplify("x")', 'derivative("x^2","x")', 'compile("1")', 'chain(3)', 'typed'];
  test.each(attacks)('calculator refuses %s', (attack) => {
    expect(calculate(attack).ok).toBe(false);
  });
  test.each(attacks)('algebra refuses %s', (attack) => {
    expect(algebra('simplify', attack).ok).toBe(false);
    expect(algebra('solve', `${attack} = 0`).ok).toBe(false);
  });
  test('in algebra an unknown word is only ever letters multiplied together, never a function', () => {
    expect(lines(algebra('simplify', 'ab + ab'))).toMatch(/^2\*?(a\*?b|b\*?a)$/);
  });
  test('very long or very big input is refused, not attempted', () => {
    expect(calculate('1+'.repeat(200) + '1').ok).toBe(false);
    expect(calculate('9^9999').ok).toBe(false);
    expect(calculate('2^3^4^5').ok).toBe(false);
    expect(algebra('expand', '(x+1)^999').ok).toBe(false);
  });
});

describe('algebra (Nerdamer)', () => {
  test('solves a linear equation', () => {
    expect(lines(algebra('solve', '2x + 3 = 11'))).toContain('x=4');
  });
  test('solves a quadratic with two answers', () => {
    const out = lines(algebra('solve', 'x^2 - 5x + 6 = 0'));
    expect(out).toContain('x=2');
    expect(out).toContain('x=3');
  });
  test('expands and factorises', () => {
    expect(lines(algebra('expand', '(x + 2)(x - 3)'))).toMatch(/x\^2|x²/);
    const factored = lines(algebra('factor', 'x^2 - 9'));
    expect(factored).toMatch(/x[-−]3/);
    expect(factored).toMatch(/x\+3|3\+x/);
  });
  test('simplifies', () => {
    expect(lines(algebra('simplify', '2x + 3x'))).toMatch(/5\*?x/);
  });
  test('solves two equations with two unknowns', () => {
    const out = lines(solvePair('x + y = 10', 'x - y = 2'));
    expect(out).toContain('x=6');
    expect(out).toContain('y=4');
  });
  test('an equation is needed to solve', () => {
    expect(algebra('solve', '').ok).toBe(false);
    expect(solvePair('x + y = 1', '').ok).toBe(false);
  });
});

test('pretty writes the signs a student expects', () => {
  expect(pretty('2*x^2')).not.toContain('*');
});
