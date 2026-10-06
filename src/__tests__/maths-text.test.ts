import { describe, expect, it } from '@jest/globals';

import { plainMaths } from '@/lib/maths-text';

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
