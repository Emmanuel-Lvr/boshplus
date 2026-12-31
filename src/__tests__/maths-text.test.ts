import { describe, expect, it } from '@jest/globals';

import { looksLikeFormula, plainMaths } from '@/lib/maths-text';

describe('plainMaths', () => {
  it('turns common LaTeX into readable Unicode', () => {
    expect(plainMaths('If $y = ax^n$, then $\\frac{dy}{dx} = anx^{n-1}$.')).toBe('If y = axⁿ, then dy/dx = anxⁿ⁻¹.');
    expect(plainMaths('$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$')).toBe('x = (-b ± √(b² - 4ac))/(2a)');
    expect(plainMaths('Use $\\sin\\theta \\times \\cos\\theta \\leq 1$')).toBe('Use sinθ × cosθ ≤ 1');
  });

  it('handles display maths with $$', () => {
    expect(plainMaths('$$\\int_0^1 x^2 dx = \\frac{1}{3}$$')).toBe('∫₀¹ x² dx = 1/3');
  });

  it('also converts simple inline maths without backslashes', () => {
    expect(plainMaths('Hint: if $y = uv$, then $x$ is the variable.')).toBe('Hint: if y = uv, then x is the variable.');
  });

  it('converts options that start with a digit when they contain LaTeX', () => {
    expect(plainMaths('A) $4x^3 \\ln x + x^3$\nD) $4x^3 + \\frac{1}{x}$')).toBe('A) 4x³ ln x + x³\nD) 4x³ + 1/x');
  });

  it('leaves money and ordinary text alone', () => {
    expect(plainMaths('It costs $5 and then $10.')).toBe('It costs $5 and then $10.');
    expect(plainMaths('Plain text with x² already.')).toBe('Plain text with x² already.');
  });
});

describe('plainMaths on what models really write', () => {
  it('removes the dollars around simple maths that starts with a digit', () => {
    expect(plainMaths('you differentiated ln x to get $1/x$, then added')).toBe('you differentiated ln x to get 1/x, then added');
    expect(plainMaths('Solve $2x + 3 = 11$ now')).toBe('Solve 2x + 3 = 11 now');
    // Prices are still prices.
    expect(plainMaths('Between $5-$10 or $5 and $10')).toBe('Between $5-$10 or $5 and $10');
  });

  it('writes exponents typed without dollar signs as superscripts', () => {
    expect(plainMaths('a^m × a^n = a^(m+n)')).toBe('aᵐ × aⁿ = aᵐ⁺ⁿ');
    expect(plainMaths('(x+1)^2 and x^-1 and 2^10 and e^(kt)')).toBe('(x+1)² and x⁻¹ and 2¹⁰ and eᵏᵗ');
    expect(plainMaths('the rule $a^{m+n}$ holds')).toBe('the rule aᵐ⁺ⁿ holds');
  });

  it('leaves an exponent it cannot write as superscripts alone', () => {
    expect(plainMaths('q^q and a^(b/c)')).toBe('q^q and a^(b/c)');
  });

  it('never changes code', () => {
    expect(plainMaths('Use `a^b` here and `$x$` there')).toBe('Use `a^b` here and `$x$` there');
    expect(plainMaths('```sh\necho $$ && x^2\n```\nthen x^2')).toBe('```sh\necho $$ && x^2\n```\nthen x²');
  });

  it('keeps the braces of a set', () => {
    expect(plainMaths('Let $A = \\{1, 2, 3\\}$ and $B = \\left\\{x^{2}\\right\\}$')).toBe('Let A = {1, 2, 3} and B = {x²}');
  });

  it('tidies sqrt() and typed comparison signs', () => {
    expect(plainMaths('sqrt(2) and sqrt(x+1)')).toBe('√2 and √(x+1)');
    expect(plainMaths('if a <= b and c >= d and e != f')).toBe('if a ≤ b and c ≥ d and e ≠ f');
  });
});

describe('looksLikeFormula', () => {
  it('recognises a line that is an equation', () => {
    for (const line of ['dy/dx = udv/dx + vdu/dx', '(x − 3)(x − 4) = 0', 'y = x⁴ ln x', 'x = (-b ± √(b² - 4ac))/(2a)', 'f(x) ≥ 0']) expect(looksLikeFormula(line)).toBe(true);
  });

  it('does not treat a sentence, a label or a plain expression as one', () => {
    for (const line of ['Using the product rule formula: dy/dx = udv/dx + vdu/dx', 'Answer: x = 3', 'That means x = 3.', 'Let u be the first function and set u = x³ and v = ln x, then differentiate each part', '3x² ln x + x²', 'Which is bigger?']) expect(looksLikeFormula(line)).toBe(false);
  });
});

