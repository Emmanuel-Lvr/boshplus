/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { applyVerification, parseAnswers, parseFaulty, parseQuestions, shuffleOptions } from '@/server/practice';

const good = { prompt: 'What is 2 + 2?', options: ['3', '4', '5', '22'], correct: 1, explanation: 'Add them.' };

describe('practice question parsing', () => {
  it('accepts well-formed questions, even inside a code fence', () => {
    expect(parseQuestions('```json\n' + JSON.stringify([good]) + '\n```')).toHaveLength(1);
  });

  it('drops malformed ones: wrong option count, duplicates, bad key, no explanation', () => {
    const bad = [
      { ...good, options: ['3', '4', '5'] },
      { ...good, options: ['3', '3', '5', '22'] },
      { ...good, correct: 7 },
      { ...good, explanation: '' },
    ];
    expect(parseQuestions(JSON.stringify([...bad, good]))).toHaveLength(1);
  });

  it('converts LaTeX in questions to plain text', () => {
    const [q] = parseQuestions(JSON.stringify([{ ...good, prompt: 'Find $\\frac{dy}{dx}$ of $y = x^2$.' }]));
    expect(q.prompt).toBe('Find dy/dx of y = x².');
  });
});

describe('practice checking', () => {
  it('keeps only questions the blind second solve agreed with', () => {
    const qs = [good, { ...good, correct: 2 }];
    expect(applyVerification(qs, ['B', 'B'])).toHaveLength(1);
    expect(applyVerification(qs, ['B', 'C'])).toHaveLength(2);
    expect(applyVerification(qs, ['X', undefined])).toHaveLength(0);
  });

  it('reads the solver and proof-reader replies', () => {
    expect(parseAnswers('[{"n":1,"answer":"B"},{"n":2,"answer":"A"}]', 2)).toEqual(['B', 'A']);
    expect([...parseFaulty('{"faulty":[2]}', 3)]).toEqual([1]);
    expect([...parseFaulty('{"faulty":[]}', 3)]).toEqual([]);
  });

  it('shuffles options without losing track of the right answer', () => {
    for (let i = 0; i < 20; i++) {
      const s = shuffleOptions(good);
      expect(s.options[s.correct]).toBe('4');
    }
  });
});
