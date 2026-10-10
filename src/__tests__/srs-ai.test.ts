import { describe, expect, it, jest } from '@jest/globals';

import { getActiveCourse } from '@/content';
import { bankKey, emptyBank, type BankEntry, type BankQuestion } from '@/questions/bank';
import { cardsForLesson } from '@/srs/cards';
import { aiCardsForLesson, interleave, MAX_AI_PER_LESSON, revisionDeck } from '@/srs/deck';
import { MAX_LESSONS_WRITTEN, MIN_AI_QUESTIONS, prepareRevision, type PrepareDeps } from '@/srs/prepare';

const course = getActiveCourse('GCE_AL', ['al-math'])!;
const lessons = course.units.flatMap((u) => u.lessons);
const profile = { path: 'GCE_AL' as const, subjects: ['al-math'] };
const keyOf = (id: string) => bankKey('GCE_AL', 'en', { kind: 'lesson', id });

const q = (n: number): BankQuestion => ({ id: `g${n}`, prompt: `Question ${n}?`, options: ['a', 'b', 'c', 'd'], correct: n % 4, explanation: `Because ${n}.` });
const entry = (n: number, asked: BankEntry['asked'] = {}): BankEntry => ({ ...emptyBank(), questions: Array.from({ length: n }, (_, i) => q(i)), asked });

describe('AI-written questions as revision cards', () => {
  it('turns each saved question into a card that keeps the question whole, with a stable id', () => {
    const cards = aiCardsForLesson(lessons[0], keyOf(lessons[0].id), entry(3));
    expect(cards).toHaveLength(3);
    expect(cards[0]).toMatchObject({ kind: 'question', front: 'Question 0?', lessonId: lessons[0].id, back: 'a\nBecause 0.' });
    expect(cards[0].ai?.question.options).toHaveLength(4);
    expect(cards[0].id).toBe(`${keyOf(lessons[0].id)}#g0`);
  });

  it('puts the questions the student has met first, most recent first, and caps a lesson', () => {
    const cards = aiCardsForLesson(lessons[0], 'k', entry(20, { g5: { n: 1, at: 100 }, g7: { n: 2, at: 500 } }));
    expect(cards.slice(0, 2).map((c) => c.ai!.question.id)).toEqual(['g7', 'g5']);
    expect(cards).toHaveLength(MAX_AI_PER_LESSON);
    expect(aiCardsForLesson(lessons[0], 'k', undefined)).toEqual([]);
    expect(aiCardsForLesson(lessons[0], 'k', entry(0))).toEqual([]);
  });

  it('mixes the lessons, one card from each in turn', () => {
    expect(interleave([['1', '2', '3'], ['a'], ['x', 'y']])).toEqual(['1', 'a', 'x', '2', 'y', '3']);
    expect(interleave([])).toEqual([]);
  });
});

describe('the deck', () => {
  const done = [lessons[0].id, lessons[1].id];

  it('uses a lesson’s AI questions when some are saved and its own cards when none are, and ignores unfinished lessons', () => {
    const banks = { [keyOf(lessons[0].id)]: entry(2) };
    const deck = revisionDeck({ course, path: 'GCE_AL', language: 'en', doneLessonIds: done, banks });
    const ai = deck.filter((c) => c.kind === 'question');
    const facts = deck.filter((c) => c.kind !== 'question');
    expect(ai).toHaveLength(2);
    expect(ai.every((c) => c.lessonId === lessons[0].id)).toBe(true);
    expect(facts.map((c) => c.id).sort()).toEqual(cardsForLesson(lessons[1]).map((c) => c.id).sort());
    expect(deck.some((c) => c.lessonId === lessons[2].id)).toBe(false);
  });

  it('keeps AI questions that are on the schedule even when quizzes have since met other questions', () => {
    const key = keyOf(lessons[0].id);
    // g0 is scheduled; g1..g19 have been met in quizzes more recently, which alone would push g0 out of the top 12.
    const asked = Object.fromEntries(Array.from({ length: 19 }, (_, i) => [`g${i + 1}`, { n: 1, at: 1000 + i }]));
    const banks = { [key]: entry(20, asked) };
    const without = revisionDeck({ course, path: 'GCE_AL', language: 'en', doneLessonIds: [lessons[0].id], banks });
    expect(without.map((c) => c.id)).not.toContain(`${key}#g0`);
    const withState = revisionDeck({ course, path: 'GCE_AL', language: 'en', doneLessonIds: [lessons[0].id], banks, scheduled: { [`${key}#g0`]: {} } });
    expect(withState.map((c) => c.id)).toContain(`${key}#g0`);
    expect(withState.filter((c) => c.kind === 'question')).toHaveLength(MAX_AI_PER_LESSON + 1);
  });

  it('keeps a lesson’s own cards that were already being learned when its AI questions arrive, and drops the unseen ones', () => {
    const own = cardsForLesson(lessons[0]);
    expect(own.length).toBeGreaterThan(1);
    const banks = { [keyOf(lessons[0].id)]: entry(3) };
    const deck = revisionDeck({ course, path: 'GCE_AL', language: 'en', doneLessonIds: [lessons[0].id], banks, scheduled: { [own[0].id]: {} } });
    const facts = deck.filter((c) => c.kind !== 'question').map((c) => c.id);
    expect(facts).toEqual([own[0].id]);
    expect(deck.filter((c) => c.kind === 'question')).toHaveLength(3);
  });

  it('is empty before any lesson is finished', () => {
    expect(revisionDeck({ course, path: 'GCE_AL', language: 'en', doneLessonIds: [], banks: {} })).toEqual([]);
  });

  it('keeps a French bank apart from the English one', () => {
    const banks = { [bankKey('GCE_AL', 'fr', { kind: 'lesson', id: lessons[0].id })]: entry(2) };
    const en = revisionDeck({ course, path: 'GCE_AL', language: 'en', doneLessonIds: [lessons[0].id], banks });
    const fr = revisionDeck({ course, path: 'GCE_AL', language: 'fr', doneLessonIds: [lessons[0].id], banks });
    expect(en.some((c) => c.kind === 'question')).toBe(false);
    expect(fr.filter((c) => c.kind === 'question')).toHaveLength(2);
  });
});

describe('getting the deck ready', () => {
  const make = (banks: Record<string, BankEntry>, status: Awaited<ReturnType<PrepareDeps['ensure']>> = 'filled') => {
    const ensure = jest.fn(async (_p: unknown, scope: { kind: string; id?: string }) => {
      if (status === 'filled') banks[keyOf(scope.id!)] = entry(MIN_AI_QUESTIONS);
      return status;
    });
    return { ensure, deps: { ensure: ensure as unknown as PrepareDeps['ensure'], banks: () => banks } };
  };

  it('writes questions only for finished lessons that have too few saved, and at most a few at once', async () => {
    const many = lessons.map((l) => l.id);
    const banks: Record<string, BankEntry> = { [keyOf(many[0])]: entry(MIN_AI_QUESTIONS) };
    const { ensure, deps } = make(banks);
    const result = await prepareRevision({ profile, course, doneLessonIds: many, language: 'en', consented: () => true }, deps);
    const asked = ensure.mock.calls.map((c) => (c[1] as { id: string }).id);
    expect(asked).not.toContain(many[0]);
    expect(asked.length).toBeLessThanOrEqual(MAX_LESSONS_WRITTEN);
    expect(result.status).toBe('filled');
    expect(result.cards.some((c) => c.kind === 'question')).toBe(true);
  });

  it('still gives the lessons’ own cards when the AI cannot be reached, and says why', async () => {
    const { deps } = make({}, 'offline');
    const result = await prepareRevision({ profile, course, doneLessonIds: [lessons[0].id], language: 'en', consented: () => true }, deps);
    expect(result.status).toBe('offline');
    expect(result.cards.length).toBeGreaterThan(0);
    expect(result.cards.every((c) => c.kind !== 'question')).toBe(true);
  });

  it('asks nothing when every finished lesson already has enough saved', async () => {
    const banks = { [keyOf(lessons[0].id)]: entry(MIN_AI_QUESTIONS) };
    const { ensure, deps } = make(banks);
    const result = await prepareRevision({ profile, course, doneLessonIds: [lessons[0].id], language: 'en', consented: () => true }, deps);
    expect(ensure).not.toHaveBeenCalled();
    expect(result.status).toBe('ready');
  });
});
