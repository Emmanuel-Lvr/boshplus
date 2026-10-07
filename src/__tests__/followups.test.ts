import { describe, expect, it } from '@jest/globals';

import { cleanFollowUps, FOLLOWUP_INSTRUCTION, splitFollowUps } from '@/server/followups';

describe('splitFollowUps', () => {
  it('takes the block off the answer and returns the suggestions', () => {
    const raw = 'To factorise, find two numbers that multiply to 6 and add to −5.\n\n<followups>\nWhy do we split the middle term?\nTry x² − 7x + 10 = 0 with me\nWhat if the constant were negative?\n</followups>';
    expect(splitFollowUps(raw)).toEqual({
      reply: 'To factorise, find two numbers that multiply to 6 and add to −5.',
      followUps: ['Why do we split the middle term?', 'Try x² − 7x + 10 = 0 with me', 'What if the constant were negative?'],
    });
  });

  it('leaves an answer with no block untouched', () => {
    expect(splitFollowUps('Just an answer.')).toEqual({ reply: 'Just an answer.', followUps: [] });
  });

  it('copes with a different case, extra spaces, bullets and numbering', () => {
    const raw = 'Answer.\n< FollowUps >\n- Why is the slope zero here?\n2. Show me the second derivative\n• “What does the graph look like?”\n</ FOLLOWUPS >';
    expect(splitFollowUps(raw).followUps).toEqual(['Why is the slope zero here?', 'Show me the second derivative', 'What does the graph look like?']);
  });

  it('never shows a tag, even when the reply was cut off before the closing one', () => {
    const cut = splitFollowUps('Answer here.\n<followups>\nWhy does it work?\nWhat about negatives');
    expect(cut.reply).toBe('Answer here.');
    expect(cut.followUps).toEqual(['Why does it work?', 'What about negatives']);
    expect(splitFollowUps('Answer.\n</followups>').reply).toBe('Answer.');
    expect(splitFollowUps('Answer.\n<followups>').reply).toBe('Answer.');
  });

  it('removes a code fence the model wrapped around the block', () => {
    const raw = 'Answer.\n\n```\n<followups>\nWhy does it work?\n</followups>\n```';
    const { reply, followUps } = splitFollowUps(raw);
    expect(reply).toBe('Answer.');
    expect(followUps).toEqual(['Why does it work?']);
  });

  it('keeps a real code block in the answer', () => {
    const raw = 'Run this:\n```sql\nSELECT 1;\n```\n<followups>\nWhat does SELECT do?\n</followups>';
    expect(splitFollowUps(raw).reply).toBe('Run this:\n```sql\nSELECT 1;\n```');
  });

  it('uses the last block when the model writes more than one, and removes them all from the answer', () => {
    const { reply, followUps } = splitFollowUps('Answer.\n<followups>\nFirst draft?\n</followups>\nMore text.\n<followups>\nWhy is it so?\n</followups>');
    expect(followUps).toEqual(['Why is it so?']);
    expect(reply).not.toMatch(/followups/i);
  });
});

describe('cleanFollowUps', () => {
  it('keeps at most three, without repeats', () => {
    expect(cleanFollowUps('Why a?\nwhy A?\nWhy b?\nWhy c?\nWhy d?')).toEqual(['Why a?', 'Why b?', 'Why c?']);
  });

  it('drops empty, very long and generic suggestions', () => {
    const long = 'Why '.repeat(30);
    const out = cleanFollowUps(`\n${long}\nExplain that more simply\nGive me an example\nQuiz me on this\nGive me an example with fractions\nWhy is x squared positive?\nExplique-moi plus simplement`);
    expect(out).toEqual(['Why is x squared positive?']);
  });

  it('gives nothing for a block with nothing usable', () => {
    expect(cleanFollowUps('')).toEqual([]);
    expect(cleanFollowUps('\n\n')).toEqual([]);
  });
});

describe('the instruction Ollie is given', () => {
  it('asks for the block, specific suggestions, and no answering of its own question', () => {
    expect(FOLLOWUP_INSTRUCTION).toContain('<followups>');
    expect(FOLLOWUP_INSTRUCTION).toContain('</followups>');
    expect(FOLLOWUP_INSTRUCTION).toMatch(/specific to THIS answer/);
    expect(FOLLOWUP_INSTRUCTION).toMatch(/do not answer it for them/);
  });
});
