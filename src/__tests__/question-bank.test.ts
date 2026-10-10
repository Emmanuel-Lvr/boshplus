import { describe, expect, it } from '@jest/globals';

import { avoidList, bankKey, emptyBank, markAsked, MAX_BANK, mergeBank, pick, questionId, toBankQuestions, toQuiz, unseenCount, type BankQuestion, type WrittenQuestion } from '@/questions/bank';
import { scopeKey } from '@/questions/scope';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { wipeLocalAccountData } from '@/sync/documents';

const written = (n: number, over: Partial<WrittenQuestion> = {}): WrittenQuestion => ({
  prompt: `What is ${n} + ${n}?`,
  options: [`${n}`, `${2 * n}`, `${3 * n}`, `${4 * n}`],
  correct: 1,
  explanation: `Double ${n}.`,
  verified: true,
  ...over,
});
const bq = (n: number): BankQuestion => toBankQuestions([written(n)])[0];
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('keys', () => {
  it('names a bank by path, language and scope, so French and English banks never mix', () => {
    expect(bankKey('GCE_AL', 'en', { kind: 'lesson', id: 'l1' })).toBe('GCE_AL|en|lesson:l1');
    expect(bankKey('GCE_AL', 'fr', { kind: 'lesson', id: 'l1' })).not.toBe(bankKey('GCE_AL', 'en', { kind: 'lesson', id: 'l1' }));
    expect(bankKey('HND', 'en', { kind: 'mixed', group: 'g', round: 0 })).toBe(bankKey('HND', 'en', { kind: 'mixed', group: 'g', round: 9 }));
    expect(scopeKey({ kind: 'topic', group: 'g', topic: 't' })).toBe('topic:g:t');
  });

  it('gives the same question the same id however it is spaced or cased', () => {
    expect(questionId('What is 2 + 2?')).toBe(questionId('  what is 2+2 ? '));
    expect(questionId('What is 2 + 2?')).not.toBe(questionId('What is 3 + 3?'));
  });
});

describe('toBankQuestions', () => {
  it('keeps only double-checked, well-formed questions', () => {
    const list = [
      written(1),
      written(2, { verified: false }),
      written(3, { verified: undefined }),
      written(4, { options: ['a', 'b', 'c'] }),
      written(5, { options: ['a', 'A', 'c', 'd'] }),
      written(6, { correct: 4 }),
      written(7, { explanation: ' ' }),
      written(8, { prompt: '' }),
      written(9, { options: ['a', 'b', 'c', ''] }),
    ];
    expect(toBankQuestions(list).map((q) => q.prompt)).toEqual(['What is 1 + 1?']);
  });

  it('keeps a hint when there is one', () => {
    expect(toBankQuestions([written(1, { hint: ' Think doubling. ' })])[0].hint).toBe('Think doubling.');
    expect(toBankQuestions([written(1)])[0]).not.toHaveProperty('hint');
  });
});

describe('mergeBank', () => {
  it('adds new questions and skips ones already saved, even when the wording differs only in spacing', () => {
    const a = mergeBank(undefined, [bq(1), bq(2)], 100);
    const b = mergeBank(a, [bq(2), bq(3), { ...bq(1), id: 'other', prompt: ' what is 1+1 ?' }], 200);
    expect(b.questions.map((q) => q.prompt)).toEqual(['What is 1 + 1?', 'What is 2 + 2?', 'What is 3 + 3?']);
    expect(b.batches).toBe(2);
    expect(b.updatedAt).toBe(200);
  });

  it('keeps at most MAX_BANK, dropping the most-asked questions first and never an unasked one while others can go', () => {
    let entry = mergeBank(undefined, range(MAX_BANK).map(bq), 1);
    entry = markAsked(entry, [bq(1).id, bq(2).id], 5);
    entry = markAsked(entry, [bq(1).id], 6);
    entry = mergeBank(entry, [bq(101), bq(102), bq(103)], 7);
    expect(entry.questions).toHaveLength(MAX_BANK);
    const ids = new Set(entry.questions.map((q) => q.id));
    expect(ids.has(bq(1).id)).toBe(false);
    expect(ids.has(bq(2).id)).toBe(false);
    expect(ids.has(bq(101).id)).toBe(true);
    expect(Object.keys(entry.asked).every((id) => ids.has(id))).toBe(true);
  });
});

describe('mergeBank and the revision schedule', () => {
  it('drops other asked questions before one the student is learning, but still never an unasked one first', () => {
    let entry = mergeBank(undefined, range(MAX_BANK).map(bq), 1);
    // 1 is the most asked of all, yet it is on the schedule; 2 and 3 are asked less often and are not.
    entry = markAsked(entry, [bq(1).id], 5);
    entry = markAsked(entry, [bq(1).id], 6);
    entry = markAsked(entry, [bq(1).id], 7);
    entry = markAsked(entry, [bq(2).id, bq(3).id], 8);
    entry = mergeBank(entry, [bq(101), bq(102)], 9, MAX_BANK, new Set([bq(1).id]));
    const ids = new Set(entry.questions.map((q) => q.id));
    expect(entry.questions).toHaveLength(MAX_BANK);
    expect(ids.has(bq(1).id)).toBe(true);
    expect(ids.has(bq(2).id)).toBe(false);
    expect(ids.has(bq(3).id)).toBe(false);
    expect(ids.has(bq(101).id) && ids.has(bq(102).id)).toBe(true);
  });

  it('the phone’s saved questions protect the cards on this student’s schedule', () => {
    useQuestionBank.getState().clear();
    useRevisionStore.getState().reset();
    useQuestionBank.getState().add('k', range(MAX_BANK).map(bq));
    useQuestionBank.getState().asked('k', [bq(1).id]);
    useQuestionBank.getState().asked('k', [bq(1).id]);
    useQuestionBank.getState().asked('k', [bq(2).id]);
    useRevisionStore.getState().grade(`k#${bq(1).id}`, 'good', '2026-10-10');
    useQuestionBank.getState().add('k', [bq(101)]);
    const ids = new Set(useQuestionBank.getState().banks.k.questions.map((q) => q.id));
    expect(ids.has(bq(1).id)).toBe(true);
    expect(ids.has(bq(2).id)).toBe(false);
    useQuestionBank.getState().clear();
    useRevisionStore.getState().reset();
  });
});

describe('pick and markAsked', () => {
  it('asks unseen questions first, then the least asked, then the longest ago', () => {
    let entry = mergeBank(undefined, range(6).map(bq), 1);
    entry = markAsked(entry, [bq(1).id, bq(2).id, bq(3).id], 10);
    entry = markAsked(entry, [bq(1).id], 20);
    entry = markAsked(entry, [bq(2).id], 30);
    expect(unseenCount(entry)).toBe(3);
    const firstThree = pick(entry, 3, () => 0.5).map((q) => q.id);
    expect(new Set(firstThree)).toEqual(new Set([bq(4).id, bq(5).id, bq(6).id]));
    const next = pick(entry, 5, () => 0.5).map((q) => q.id);
    // After the three unseen: question 3 (asked once, long ago), then 1 and 2 (asked twice, 2 more recently).
    expect(next.slice(3)).toEqual([bq(3).id, bq(1).id]);
  });

  it('mixes up questions that are equally fresh, so retakes do not always begin the same way', () => {
    const entry = mergeBank(undefined, range(8).map(bq), 1);
    let up = 0;
    let down = 1;
    const a = pick(entry, 4, () => (up += 0.1)).map((q) => q.id);
    const b = pick(entry, 4, () => (down -= 0.1)).map((q) => q.id);
    expect(a).toEqual(range(4).map((n) => bq(n).id));
    expect(b).not.toEqual(a);
    expect(new Set(b).size).toBe(4);
  });

  it('counts a question each time it is asked, and ignores ids that are not in the bank', () => {
    let entry = mergeBank(undefined, [bq(1)], 1);
    entry = markAsked(entry, [bq(1).id, 'nope'], 5);
    entry = markAsked(entry, [bq(1).id], 9);
    expect(entry.asked).toEqual({ [bq(1).id]: { n: 2, at: 9 } });
  });

  it('copes with a bank that does not exist yet', () => {
    expect(pick(undefined, 3)).toEqual([]);
    expect(unseenCount(undefined)).toBe(0);
    expect(markAsked(undefined, ['x'], 1)).toEqual({ ...emptyBank(), updatedAt: 1 });
  });
});

describe('avoidList and toQuiz', () => {
  it('lists the start of the latest questions, so the writer asks something different', () => {
    const entry = mergeBank(undefined, [bq(1), { ...bq(2), prompt: 'x'.repeat(200) }], 1);
    const list = avoidList(entry, 5);
    expect(list).toHaveLength(2);
    expect(list[1]).toHaveLength(90);
    expect(avoidList(entry, 1)).toHaveLength(1);
  });

  it('turns a saved question into what the quiz screen asks, worth 10 XP, with the hint as its tip', () => {
    const q = toQuiz({ ...bq(3), hint: 'Double it.' });
    expect(q).toMatchObject({ id: bq(3).id, correct: 1, xp: 10, tip: 'Double it.', explanation: [{ text: 'Double 3.' }] });
    expect(toQuiz(bq(3))).not.toHaveProperty('tip');
  });
});

describe('the saved questions on the phone', () => {
  it('are kept per bank, count what was asked, and are wiped when the phone forgets the student', () => {
    useQuestionBank.getState().clear();
    useQuestionBank.getState().add('k', [bq(1), bq(2)]);
    useQuestionBank.getState().asked('k', [bq(1).id]);
    useQuestionBank.getState().asked('missing', [bq(1).id]);
    const banks = useQuestionBank.getState().banks;
    expect(Object.keys(banks)).toEqual(['k']);
    expect(unseenCount(banks.k)).toBe(1);
    wipeLocalAccountData();
    expect(useQuestionBank.getState().banks).toEqual({});
  });
});
