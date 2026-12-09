import { describe, expect, it } from '@jest/globals';

import { answerAsText, checkBlock, checkBlocks, graphFormula, parseJsonLoose, parseLesson, segmentsOf } from '@/lib/tutor-blocks';

const quiz = '<block type="quiz">{"question": "What does the meter show?", "options": ["A big current", "Zero", "It grows"], "answer": 1, "why": "Nothing changes."}</block>';

describe('parseLesson', () => {
  it('reads the plan, the text and a block, with a placeholder where the block sits', () => {
    const raw = `<plan>\ntext | The idea\nquiz | Check yourself\n</plan>\nA changing field makes a current.\n\n${quiz}\n\nThat is induction.`;
    const lesson = parseLesson(raw, true);
    expect(lesson.plan).toEqual([
      { kind: 'text', label: 'The idea' },
      { kind: 'quiz', label: 'Check yourself' },
    ]);
    expect(lesson.blocks).toHaveLength(1);
    expect(lesson.blocks[0]).toMatchObject({ id: 'b1', kind: 'quiz', answer: 1 });
    expect(lesson.text).toBe('A changing field makes a current.\n\n[[ollie:b1]]\n\nThat is induction.');
  });

  it('holds back a tag that is still arriving, so the text only ever grows', () => {
    const raw = `Before.\n\n${quiz}\n\nAfter.`;
    let shown = '';
    for (let end = 1; end <= raw.length; end++) {
      const { text } = parseLesson(raw.slice(0, end), false);
      expect(text.startsWith(shown.trimEnd())).toBe(true);
      expect(text).not.toMatch(/<\s*b|<\/|"question"/);
      shown = text;
    }
    expect(parseLesson(raw, true).text).toBe('Before.\n\n[[ollie:b1]]\n\nAfter.');
  });

  it('stops at the follow-up block', () => {
    expect(parseLesson('Answer.\n<followups>\nWhy?\n</followups>', true).text).toBe('Answer.\n');
  });

  it('drops blocks that are unknown, malformed or unfinished', () => {
    const raw = 'A <block type="video">{"url": "x"}</block> B <block type="quiz">{oops}</block> C <block type="quiz">{"question"';
    const lesson = parseLesson(raw, true);
    expect(lesson.blocks).toHaveLength(0);
    expect(lesson.dropped).toBe(3);
    expect(lesson.text).not.toContain('<');
  });
});

describe('parseJsonLoose', () => {
  it('repairs LaTeX written with single backslashes', () => {
    expect(parseJsonLoose('{"latex": "\\frac{a}{b} \\times \\theta"}')).toEqual({ latex: '\\frac{a}{b} \\times \\theta' });
  });
  it('keeps real new lines in code', () => {
    expect(parseJsonLoose('{"lang": "python", "source": "x = 1\\nprint(x)"}', 'code')).toEqual({ lang: 'python', source: 'x = 1\nprint(x)' });
  });
  it('accepts a code fence around the JSON', () => {
    expect(parseJsonLoose('```json\n{"a": 1}\n```')).toEqual({ a: 1 });
  });
});

describe('checkBlock', () => {
  it('rejects a quiz whose answer is not one of its options', () => {
    expect(checkBlock('quiz', { question: 'Q', options: ['a', 'b'], answer: 2 }, 'b1')).toBeNull();
    expect(checkBlock('quiz', { question: 'Q', options: ['a', 'a'], answer: 0 }, 'b1')).toBeNull();
  });
  it('keeps only known diagram parts and drops unknown diagrams', () => {
    expect(checkBlock('diagram', { name: 'induction', notes: { coil: 'More turns', hack: '<script>' } }, 'b2')).toEqual({ id: 'b2', kind: 'diagram', name: 'induction', title: undefined, notes: { coil: 'More turns' } });
    expect(checkBlock('diagram', { name: 'rocket' }, 'b2')).toBeNull();
  });
  it('keeps graph numbers in range', () => {
    expect(checkBlock('graph', { fn: 'quadratic', a: 99, b: 'x', c: -5 }, 'b3')).toMatchObject({ a: 10, b: 0, c: -5, sliders: true });
  });
  it('re-checks stored blocks and ignores bad ids', () => {
    expect(checkBlocks([{ id: 'b1', kind: 'callout', tone: 'tip', text: 'Hi' }, { id: 'x', kind: 'callout', text: 'Hi' }])).toHaveLength(1);
  });
});

describe('answer text', () => {
  const blocks = parseLesson(`Intro.\n\n${quiz}\n\nEnd.`, true).blocks;
  it('splits text and blocks in order', () => {
    expect(segmentsOf('Intro.\n\n[[ollie:b1]]\n\nEnd.', blocks).map((s) => s.type)).toEqual(['text', 'block', 'text']);
  });
  it('writes blocks out in words for copy and history', () => {
    expect(answerAsText('Intro.\n\n[[ollie:b1]]\n\nEnd.', blocks)).toBe('Intro.\n\n**Quick check:** What does the meter show?\nA. A big current\nB. Zero\nC. It grows\n\nEnd.');
  });
  it('writes formulas readably', () => {
    expect(graphFormula({ fn: 'quadratic', a: 1, b: -5, c: 6 })).toBe('x² − 5x + 6');
  });
});

describe('finished answers that break the format', () => {
  it('keeps the answer when the plan is never closed', () => {
    const raw = '<plan>\ntext | The idea\nquiz | Check yourself\n\nA transformer changes voltage.\n<block type="callout">{"tone":"tip","text":"Count the turns."}</block>\nDone.';
    const lesson = parseLesson(raw, true);
    expect(lesson.plan).toEqual([{ kind: 'text', label: 'The idea' }, { kind: 'quiz', label: 'Check yourself' }]);
    expect(lesson.text).toContain('A transformer changes voltage.');
    expect(lesson.blocks).toHaveLength(1);
    expect(lesson.text).toContain('Done.');
  });

  it('never ends empty when words were written', () => {
    // A block Ollie forgot to close swallows everything after it; the words are still kept.
    const lesson = parseLesson('<block type="callout">{"tone":"tip","text":"x"}\nThe answer goes on here.\n<followups>\nWhy?\n</followups>', true);
    expect(lesson.blocks).toEqual([]);
    expect(lesson.text).toContain('The answer goes on here.');
    expect(lesson.text).not.toMatch(/<|Why\?/);
  });
});
