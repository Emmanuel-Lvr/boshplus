import { describe, expect, it } from '@jest/globals';

import { comboTitle, MAX_SEGMENTS, runOfCorrect, segmentStates } from '@/data/quiz-progress';

describe('the quiz progress strip', () => {
  it('has one segment per question: right, wrong, the current one, then the ones to come', () => {
    expect(segmentStates([true, false, true], 6)).toEqual(['correct', 'wrong', 'correct', 'current', 'todo', 'todo']);
    expect(segmentStates([], 3)).toEqual(['current', 'todo', 'todo']);
  });

  it('shows no current segment right after an answer, until the next question is on screen', () => {
    expect(segmentStates([true], 3, false)).toEqual(['correct', 'todo', 'todo']);
  });

  it('is empty for no questions and never longer than the session', () => {
    expect(segmentStates([], 0)).toEqual([]);
    expect(segmentStates([true, true, true], 3)).toEqual(['correct', 'correct', 'correct']);
    expect(MAX_SEGMENTS).toBeGreaterThanOrEqual(10);
  });
});

describe('answers in a row', () => {
  it('counts the latest right answers only, and a wrong one starts it again', () => {
    expect(runOfCorrect([])).toBe(0);
    expect(runOfCorrect([true, true, false, true, true, true])).toBe(3);
    expect(runOfCorrect([true, true, true, false])).toBe(0);
  });

  it('praises a longer run more, and never promises more than it was', () => {
    expect(comboTitle(1)).toMatch(/correct/i);
    expect(comboTitle(2)).toMatch(/two in a row/i);
    expect(comboTitle(3)).toMatch(/three in a row/i);
    expect(comboTitle(7)).toMatch(/7 in a row/);
  });
});

describe('what the quiz reads aloud', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { explanationForSpeech, questionForSpeech } = require('@/lib/speech-text') as typeof import('@/lib/speech-text');

  it('reads the question, then each option by its letter, every one as a sentence of its own', () => {
    expect(questionForSpeech('Simplify √72', ['4√3', '6√2'])).toBe('Simplify √72. Option A: 4√3. Option B: 6√2.');
    // A prompt that already ends a sentence is not given a second full stop.
    expect(questionForSpeech('What is 2 + 2?', ['3', '4'])).toBe('What is 2 + 2? Option A: 3. Option B: 4.');
  });

  it('reads the explanation as plain words, whatever its styling', () => {
    expect(explanationForSpeech([{ text: 'Root first: ' }, { text: '√25 = 5' }, { text: '.  Then  cube.' }])).toBe('Root first: √25 = 5. Then cube.');
  });
});
