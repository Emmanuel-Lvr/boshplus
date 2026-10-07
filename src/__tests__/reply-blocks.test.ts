import { describe, expect, it } from '@jest/globals';

import { toBlocks } from '@/lib/reply-blocks';

describe('toBlocks', () => {
  it('sets a display equation on its own as a formula, converted from LaTeX', () => {
    expect(toBlocks('The result is\n\n$$\\frac{dy}{dx} = anx^{n-1}$$\n\nfor any n.')).toEqual([
      { kind: 'para', text: 'The result is' },
      { kind: 'formula', text: 'dy/dx = anxⁿ⁻¹' },
      { kind: 'para', text: 'for any n.' },
    ]);
  });

  it('also finds a display equation written on the same line as text', () => {
    const blocks = toBlocks('So $$x = 3$$ is the answer');
    expect(blocks.map((b) => b.kind)).toEqual(['para', 'formula', 'para']);
  });

  it('shows a line that is only an equation as a formula, but leaves sentences alone', () => {
    const blocks = toBlocks('Using the product rule formula: dy/dx = udv/dx + vdu/dx\n\ndy/dx = udv/dx + vdu/dx\n\nThat means x = 3.');
    expect(blocks.map((b) => b.kind)).toEqual(['para', 'formula', 'para']);
  });

  it('sets a few worked equation lines together as one formula, but not when a sentence is among them', () => {
    expect(toBlocks('x(x - 2) - 3(x - 2) = 0\n(x - 3)(x - 2) = 0')).toEqual([{ kind: 'formula', text: 'x(x - 2) - 3(x - 2) = 0\n(x - 3)(x - 2) = 0' }]);
    expect(toBlocks('So we get\n(x - 3)(x - 2) = 0')[0].kind).toBe('para');
  });

  it('turns a numbered list into steps, and keeps the other bullets as dots', () => {
    expect(toBlocks('1. Let u = x³\n2) Differentiate\n- a note\n* another')).toEqual([
      { kind: 'bullet', text: 'Let u = x³', marker: '1', step: true },
      { kind: 'bullet', text: 'Differentiate', marker: '2', step: true },
      { kind: 'bullet', text: 'a note', marker: '•', step: false },
      { kind: 'bullet', text: 'another', marker: '•', step: false },
    ]);
  });

  it('cleans stray dollars and powers in text, but never touches code', () => {
    const blocks = toBlocks('To get $1/x$ use a^(m+n).\n\n```js\nconst p = a^2 + "$1/x$";\n```');
    expect(blocks[0]).toEqual({ kind: 'para', text: 'To get 1/x use aᵐ⁺ⁿ.' });
    expect(blocks[1]).toEqual({ kind: 'code', text: 'const p = a^2 + "$1/x$";' });
  });

  it('keeps headings and dividers', () => {
    expect(toBlocks('## Why it works\n---\nBecause.').map((b) => b.kind)).toEqual(['heading', 'rule', 'para']);
  });
});
