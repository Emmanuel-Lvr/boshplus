import { describe, expect, it } from '@jest/globals';

import { describeQuestion, explainMistakePrompt, lessonHelpPrompt, paperReviewPrompt, weakSpotsPrompt } from '@/data/tutor-handoff';

const q = { id: 'q1', prompt: 'What is 2 + 2?', options: ['3', '4', '5', '22'], correct: 1, explanation: [{ text: 'Add them.' }], xp: 10 };

describe('tutor hand-off prompts', () => {
  it('describes a question with the student answer and the correct one', () => {
    const text = describeQuestion(q, 2, 'en');
    expect(text).toContain('Question: What is 2 + 2?');
    expect(text).toContain('B) 4');
    expect(text).toContain('My answer: C) 5');
    expect(text).toContain('Correct answer: B) 4');
  });

  it('leaves the student answer out when it is not known', () => {
    expect(describeQuestion(q, undefined, 'en')).not.toContain('My answer');
  });

  it('writes the same prompts in French', () => {
    expect(explainMistakePrompt(q, 0, 'fr')).toContain('Ma réponse: A) 3');
    expect(lessonHelpPrompt('Quadratics', 'Maths', 'fr')).toContain('« Quadratics »');
  });

  it('builds a weak-spots prompt from a few questions only', () => {
    const items = Array.from({ length: 9 }, () => ({ question: q, picked: 0 }));
    const p = weakSpotsPrompt(items, 'Physics', 'en');
    expect(p).toContain('Physics');
    expect((p.match(/Question:/g) ?? []).length).toBe(4);
  });

  it('builds a paper review with the score and subject', () => {
    const p = paperReviewPrompt([{ question: q, picked: 3 }], { subject: 'Maths', year: 2023, score: '3/5' }, 'en');
    expect(p).toContain('Maths practice paper (2023)');
    expect(p).toContain('3/5');
    expect(p).toContain('My answer: D) 22');
  });
});
