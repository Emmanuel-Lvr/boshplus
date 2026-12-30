import { beforeEach, describe, expect, it } from '@jest/globals';

import { getActiveCourse } from '@/content';
import type { Lesson } from '@/content';
import { cardsForCourse, cardsForLesson } from '@/srs/cards';
import { buildQueue, comingBack, intervalLabel, MAX_INTERVAL, MIN_EASE, nextState, previewIntervals, sessionXp, START_EASE, type CardState } from '@/srs/schedule';
import { useRevisionStore } from '@/store/revision';

const lesson: Lesson = {
  id: 'l1',
  title: 'Indices',
  minutes: 5,
  xp: 10,
  questions: [],
  blocks: [
    { type: 'text', text: 'Some intro.' },
    { type: 'definition', term: 'Index', text: 'The **power** a number is raised to.' },
    { type: 'formula', title: 'Laws of indices', lines: ['aᵐ × aⁿ = aᵐ⁺ⁿ', 'aᵐ ÷ aⁿ = aᵐ⁻ⁿ'] },
    { type: 'example', title: 'Simplify', question: 'Simplify 2³ × 2⁴.', steps: ['Add the powers', '2⁷'], answer: '128' },
    { type: 'check', prompt: 'Pick one', options: ['a', 'b'], correct: 0, right: 'yes', wrong: 'no' },
    { type: 'takeaway', text: 'Add powers when you multiply.' },
  ],
};

describe('cards made from a lesson', () => {
  it('gives one card per definition, formula, worked example and key idea, and none for the intro or the quick check', () => {
    const cards = cardsForLesson(lesson);
    expect(cards.map((c) => c.kind)).toEqual(['definition', 'formula', 'example', 'idea']);
    expect(cards[0]).toMatchObject({ front: 'What does “Index” mean?', back: 'The **power** a number is raised to.', lessonTitle: 'Indices' });
    expect(cards[1].back).toBe('aᵐ × aⁿ = aᵐ⁺ⁿ\naᵐ ÷ aⁿ = aᵐ⁻ⁿ');
    expect(cards[2].back).toBe('1. Add the powers\n2. 2⁷\nAnswer: 128');
    expect(cards[3].front).toContain('Indices');
  });

  it('gives each card a stable id that changes when its words change', () => {
    const a = cardsForLesson(lesson);
    expect(cardsForLesson(lesson).map((c) => c.id)).toEqual(a.map((c) => c.id));
    expect(new Set(a.map((c) => c.id)).size).toBe(a.length);
    const edited = cardsForLesson({ ...lesson, blocks: [{ type: 'definition', term: 'Index', text: 'A different wording.' }] });
    expect(edited[0].id).not.toBe(a[0].id);
  });

  it('ignores blocks with no words', () => {
    expect(cardsForLesson({ ...lesson, blocks: [{ type: 'definition', term: 'X', text: '   ' }] })).toEqual([]);
  });

  it('only makes cards for lessons the student has finished, in course order', () => {
    const course = getActiveCourse('GCE_AL', ['al-math'])!;
    const lessons = course.units.flatMap((u) => u.lessons);
    expect(cardsForCourse(course, [])).toEqual([]);
    const first = cardsForCourse(course, [lessons[0].id]);
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((c) => c.lessonId === lessons[0].id)).toBe(true);
    const both = cardsForCourse(course, [lessons[1].id, lessons[0].id]);
    expect(both.map((c) => c.lessonId)[0]).toBe(lessons[0].id);
    // Every real lesson gives a sensible number of cards, none of them empty.
    for (const l of lessons) {
      const cs = cardsForLesson(l);
      expect(cs.length).toBeGreaterThan(0);
      expect(cs.every((c) => c.front.trim() && c.back.trim())).toBe(true);
    }
  });
});

describe('scheduling', () => {
  const T = '2026-10-10';

  it('a new card answered well comes back tomorrow, then in 3 days, then by its ease', () => {
    const s1 = nextState(undefined, 'good', T);
    expect(s1).toMatchObject({ interval: 1, due: '2026-10-11', reps: 1, ease: START_EASE, born: T, last: T });
    const s2 = nextState(s1, 'good', '2026-10-11');
    expect(s2).toMatchObject({ interval: 3, due: '2026-10-14', reps: 2 });
    const s3 = nextState(s2, 'good', '2026-10-14');
    expect(s3.interval).toBe(Math.round(3 * START_EASE));
    expect(s3.born).toBe(T);
  });

  it('a good answer after an easy first one still makes the gap longer (it never stays at 3 days)', () => {
    const first = nextState(undefined, 'easy', T);
    expect(first.interval).toBe(3);
    const second = nextState(first, 'good', '2026-10-13');
    expect(second.interval).toBeGreaterThan(first.interval);
    // The usual first-good-then-good path is unchanged.
    expect(nextState(nextState(undefined, 'good', T), 'good', '2026-10-11').interval).toBe(3);
  });

  it('easy grows the gap faster and raises the ease; hard grows it slowly and lowers the ease', () => {
    const base = nextState(nextState(undefined, 'good', T), 'good', '2026-10-11');
    const easy = nextState(base, 'easy', '2026-10-14');
    const hard = nextState(base, 'hard', '2026-10-14');
    const good = nextState(base, 'good', '2026-10-14');
    expect(easy.interval).toBeGreaterThan(good.interval);
    expect(hard.interval).toBeLessThan(good.interval);
    expect(hard.interval).toBeGreaterThan(base.interval);
    expect(easy.ease).toBeGreaterThan(base.ease);
    expect(hard.ease).toBeLessThan(base.ease);
  });

  it('forgetting a card brings it back today, counts a lapse only for a card that had been learned, and starts the gaps again', () => {
    const fresh = nextState(undefined, 'again', T);
    expect(fresh).toMatchObject({ due: T, interval: 0, reps: 0, lapses: 0 });
    const learned = nextState(nextState(undefined, 'good', T), 'good', '2026-10-11');
    const forgot = nextState(learned, 'again', '2026-10-14');
    expect(forgot).toMatchObject({ due: '2026-10-14', interval: 0, reps: 0, lapses: 1 });
    expect(forgot.ease).toBeLessThan(learned.ease);
    expect(nextState(forgot, 'good', '2026-10-14').interval).toBe(1);
  });

  it('never lets the ease fall below its floor or the gap pass half a year', () => {
    let s: CardState | undefined;
    for (let i = 0; i < 20; i += 1) s = nextState(s, 'again', T);
    expect(s!.ease).toBe(MIN_EASE);
    let big: CardState | undefined = nextState(undefined, 'easy', T);
    for (let i = 0; i < 30; i += 1) big = nextState(big, 'easy', T);
    expect(big!.interval).toBe(MAX_INTERVAL);
  });

  it('previews the gap for each answer without changing anything, and labels it', () => {
    const p = previewIntervals(undefined, T);
    expect(p).toEqual({ again: 0, hard: 1, good: 1, easy: 3 });
    expect([0, 1, 5, 45].map((d) => intervalLabel(d))).toEqual(['Soon', '1 day', '5 days', '2 mo']);
  });

  it('groups the revised cards by the day they come back, with the rest gathered in the last line', () => {
    const due = (d: string) => ({ ...nextState(undefined, 'good', T), due: d });
    const states = { a: due('2026-10-11'), b: due('2026-10-11'), c: due(T), d: due('2026-10-13'), e: due('2026-10-20'), f: due('2026-11-20') };
    expect(comingBack(['a', 'b', 'a', 'd', 'missing'], states, T)).toEqual([{ days: 1, n: 2, later: false }, { days: 3, n: 1, later: false }]);
    expect(comingBack(Object.keys(states), states, T)).toEqual([{ days: 0, n: 1, later: false }, { days: 1, n: 2, later: false }, { days: 3, n: 1, later: false }, { days: 10, n: 2, later: true }]);
  });

  it('pays a little XP per card remembered, capped', () => {
    expect([0, 4, 100].map(sessionXp)).toEqual([0, 12, 60]);
  });
});

describe('what is on today’s list', () => {
  const T = '2026-10-10';
  const card = (n: number) => ({ id: `c${n}`, lessonId: 'l', lessonTitle: 'L', kind: 'idea' as const, front: `f${n}`, back: `b${n}` });
  const cards = Array.from({ length: 10 }, (_, i) => card(i));
  const state = (due: string, over: Partial<CardState> = {}): CardState => ({ due, interval: 3, ease: 2.5, reps: 2, lapses: 0, born: '2026-10-01', last: '2026-10-07', ...over });

  it('lists due cards most overdue first, then the new ones in course order, limited per day', () => {
    const states = { c3: state('2026-10-10'), c1: state('2026-10-08'), c2: state('2026-10-12') };
    const q = buildQueue(cards, states, T, { newPerDay: 3, reviewsPerDay: 30 });
    expect(q.due.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(q.fresh.map((c) => c.id)).toEqual(['c0', 'c4', 'c5']);
    expect(q.dueTotal).toBe(2);
    expect(q.freshTotal).toBe(7);
    expect(q.nextDue).toBe('2026-10-12');
  });

  it('counts the new cards already started today against today’s allowance', () => {
    const states = { c0: state('2026-10-11', { born: T, last: T, reps: 1, interval: 1 }), c1: state('2026-10-11', { born: T, last: T }) };
    const q = buildQueue(cards, states, T, { newPerDay: 3, reviewsPerDay: 30 });
    expect(q.fresh.map((c) => c.id)).toEqual(['c2']);
    expect(buildQueue(cards, states, T, { newPerDay: 2, reviewsPerDay: 30 }).fresh).toEqual([]);
  });

  it('caps the reviews at the daily limit but still reports how many are due', () => {
    const states = Object.fromEntries(cards.map((c, i) => [c.id, state(`2026-10-0${(i % 9) + 1}`)]));
    const q = buildQueue(cards, states, T, { newPerDay: 0, reviewsPerDay: 4 });
    expect(q.due).toHaveLength(4);
    expect(q.dueTotal).toBe(10);
  });

  it('has nothing to do, and no next day, when there are no cards', () => {
    expect(buildQueue([], {}, T)).toEqual({ due: [], fresh: [], dueTotal: 0, freshTotal: 0, nextDue: null, nextCount: 0 });
  });
});

describe('the revision store', () => {
  beforeEach(() => useRevisionStore.getState().reset());

  it('remembers what each answer did to a card', () => {
    const { grade } = useRevisionStore.getState();
    grade('c1', 'good', '2026-10-10');
    expect(useRevisionStore.getState().cards.c1).toMatchObject({ interval: 1, due: '2026-10-11', reps: 1 });
    grade('c1', 'good', '2026-10-11');
    expect(useRevisionStore.getState().cards.c1).toMatchObject({ interval: 3, reps: 2, born: '2026-10-10' });
  });
});
