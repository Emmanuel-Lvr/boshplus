import { afterEach, describe, expect, it } from '@jest/globals';

import { currentLesson, getActiveCourse, getCourses, lessonStates, setPreferredCourse, studentCourses, type Course, type Lesson } from '@/content';
import type { QuizQuestion } from '@/data/quiz';
import { AWAY_DAYS, daysAway, finishesUnit, finishPlan, lessonSections, lessonsByDay, lessonsThisWeek, nextStep, questSteps, quickMinutes, reviewSuggestions, TIGHT_DAYS, unitRows, unitSummary } from '@/data/learn';
import { useLearnStore } from '@/learn/store';
import { addDays } from '@/lib/progress';
import { mergeProgress } from '@/sync/merge';

const q = (i: number): QuizQuestion => ({ prompt: `Q${i}?`, options: ['a', 'b', 'c', 'd'], correct: 0, xp: 5 }) as QuizQuestion;
const lesson = (id: string): Lesson => ({ id, title: `Lesson ${id}`, minutes: 6, xp: 40, blocks: [], questions: [0, 1, 2, 3, 4, 5].map(q) });
const course = (units: string[][]): Course =>
  ({
    id: 'c',
    academicPath: 'GCE_AL',
    subjectId: 'al-math',
    subject: 'Maths',
    level: 'GCE Advanced Level',
    levelTag: 'A',
    icon: 'calculate',
    theme: { accent: '#000', edge: '#000', light: '#fff', ink: '#000' },
    units: units.map((ids, i) => ({ id: `u${i + 1}`, title: `Unit ${i + 1}`, short: `U${i + 1}`, blurb: '', lessons: ids.map(lesson) })),
  }) as unknown as Course;

describe('a lesson added behind the student', () => {
  // Unit 1 was finished and unit 2 begun; then a lesson ("1c") was approved for unit 1.
  const c = course([
    ['1a', '1b', '1c'],
    ['2a', '2b'],
  ]);
  const done = ['1a', '1b', '2a'];

  it('is open to read, and never locks the lesson the student is on', () => {
    expect(lessonStates(c, done)).toEqual({ '1a': 'done', '1b': 'done', '1c': 'open', '2a': 'done', '2b': 'current' });
    expect(currentLesson(c, done)?.id).toBe('2b');
    expect(questSteps(c, 'u1', done, {}).find((s) => s.kind === 'open')).toMatchObject({ lessonId: '1c' });
    expect(unitRows(c, done).map((r) => r.state)).toEqual(['open', 'current']);
  });

  it('is suggested as a catch-up once everything else is done', () => {
    expect(nextStep(c, ['1a', '1b', '2a', '2b'], { 'unit:u2': { correct: 3, total: 4 } }, 0)).toMatchObject({ kind: 'catchup', lesson: { id: '1c' }, unitNumber: 1 });
  });

  it('becomes the current lesson again for a student who never got past it', () => {
    expect(lessonStates(c, ['1a'])).toMatchObject({ '1b': 'current', '1c': 'locked', '2a': 'locked' });
  });
});

describe('what Learn suggests next', () => {
  const c = course([
    ['1a', '1b'],
    ['2a', '2b'],
  ]);

  it('starts a new student on the first lesson', () => {
    expect(nextStep(c, [], {}, null)).toMatchObject({ kind: 'lesson', why: 'start', lesson: { id: '1a' }, unitNumber: 1, numberInUnit: 1 });
  });

  it('carries on in the unit, and welcomes back a student who has been away a few days', () => {
    expect(nextStep(c, ['1a'], {}, 1)).toMatchObject({ kind: 'lesson', why: 'continue', lesson: { id: '1b' } });
    expect(nextStep(c, ['1a'], {}, AWAY_DAYS)).toMatchObject({ kind: 'lesson', why: 'welcome-back' });
  });

  it('offers the unit test right after a unit is finished, and stops pressing it once the next unit is begun', () => {
    expect(nextStep(c, ['1a', '1b'], {}, 0)).toMatchObject({ kind: 'test', unit: { id: 'u1' }, unitNumber: 1, questions: 6 });
    expect(nextStep(c, ['1a', '1b'], { 'unit:u1': { correct: 4, total: 6 } }, 0)).toMatchObject({ kind: 'lesson', why: 'new-unit', lesson: { id: '2a' } });
    expect(nextStep(c, ['1a', '1b', '2a'], {}, 0)).toMatchObject({ kind: 'lesson', why: 'continue', lesson: { id: '2b' } });
  });

  it('says the course is finished when it is', () => {
    expect(nextStep(c, ['1a', '1b', '2a', '2b'], { 'unit:u2': { correct: 6, total: 6 } }, 0)).toEqual({ kind: 'done' });
  });
});

describe('optional review', () => {
  const c = course([['1a', '1b', '1c']]);

  it('offers due cards, then mistakes, then the finished lesson whose quiz went worst (under 70% only)', () => {
    const scores = { 'lesson:1a': { correct: 5, total: 6 }, 'lesson:1b': { correct: 2, total: 6 }, 'lesson:1c': { correct: 1, total: 6 } };
    expect(reviewSuggestions(c, ['1a', '1b'], scores, { dueCards: 4, mistakes: 2 })).toEqual([
      { kind: 'cards', count: 4 },
      { kind: 'mistakes', count: 2 },
      // 1c went worse but is not finished, so it is not offered.
      { kind: 'retry', lessonId: '1b', title: 'Lesson 1b', correct: 2, total: 6 },
    ]);
  });

  it('offers nothing when there is nothing worth reviewing', () => {
    expect(reviewSuggestions(c, ['1a'], { 'lesson:1a': { correct: 6, total: 6 } }, { dueCards: 0, mistakes: 0 })).toEqual([]);
  });
});

describe('the weekly goal and time away', () => {
  it('counts this path’s lessons from Monday to today only', () => {
    const daily = {
      '2026-11-29': { lessons: 2, paths: { GCE_AL: { lessons: 2 } } },
      '2026-11-30': { lessons: 3, paths: { GCE_AL: { lessons: 1 }, GCE_OL: { lessons: 2 } } },
      '2026-12-01': { lessons: 1, paths: { GCE_AL: { lessons: 1 } } },
    };
    expect(lessonsThisWeek(daily, 'GCE_AL', '2026-12-01', '2026-11-30')).toBe(2);
  });

  it('knows how many days the student has been away, and nothing for a new student', () => {
    expect(daysAway('2026-11-25', '2026-11-30')).toBe(5);
    expect(daysAway(null, '2026-11-30')).toBeNull();
    expect(daysAway('not a day', '2026-11-30')).toBeNull();
  });
});

describe('which course Learn shows', () => {
  afterEach(() => {
    setPreferredCourse('GCE_AL', null);
  });
  const al = getCourses('GCE_AL');
  const math = al.find((c) => c.subjectId === 'al-math')!;
  const cs = al.find((c) => c.subjectId === 'al-cs')!;

  it('offers the student’s own courses in the order they chose their subjects', () => {
    expect(studentCourses('GCE_AL', ['al-cs', 'al-math']).map((c) => c.id).slice(0, 2)).toEqual([cs.id, math.id]);
    expect(getActiveCourse('GCE_AL', ['al-cs', 'al-math'])?.id).toBe(cs.id);
  });

  it('keeps the course the student picked, but only while it is one of theirs', () => {
    setPreferredCourse('GCE_AL', math.id);
    expect(getActiveCourse('GCE_AL', ['al-cs', 'al-math'])?.id).toBe(math.id);
    expect(getActiveCourse('GCE_AL', ['al-cs'])?.id).toBe(cs.id);
  });

  it('never shows a course from another path, even when one was picked', () => {
    const ol = getCourses('GCE_OL')[0];
    setPreferredCourse('GCE_AL', ol.id);
    expect(getActiveCourse('GCE_AL', ['al-math'])?.academicPath).toBe('GCE_AL');
    expect(studentCourses('GCE_AL', ['ol-math']).every((c) => c.academicPath === 'GCE_AL')).toBe(true);
  });
});

describe('progress from two phones', () => {
  it('never loses a finished lesson, a best score or XP when the two are merged', () => {
    const a = { lessonsDone: ['1a', '1b'], scores: { 'lesson:1a': { correct: 5, total: 6 } }, totalXp: 120, xpLedger: { phoneA: 120 } };
    const b = { lessonsDone: ['1a', '2a'], scores: { 'lesson:1a': { correct: 2, total: 6 }, 'unit:u1': { correct: 4, total: 6 } }, totalXp: 80, xpLedger: { phoneB: 80 } };
    const merged = mergeProgress(a, b) as { lessonsDone: string[]; scores: Record<string, { correct: number }>; totalXp: number };
    expect(merged.lessonsDone).toEqual(['1a', '1b', '2a']);
    expect(merged.scores['lesson:1a'].correct).toBe(5);
    expect(merged.scores['unit:u1'].correct).toBe(4);
    expect(merged.totalXp).toBe(200);
  });
});

describe('inside a lesson', () => {
  it('names the parts a lesson teaches, leaving out worked examples and repeats', () => {
    const blocks = [
      { type: 'text', text: 'Intro' },
      { type: 'formula', title: 'Laws of indices', lines: ['a^m × a^n = a^(m+n)'] },
      { type: 'example', title: 'Worked example', question: 'q', steps: [], answer: 'a' },
      { type: 'heading', text: 'Rationalising the denominator' },
      { type: 'list', title: 'Laws of indices', items: [] },
      { type: 'table', title: 'Worked example 2', columns: [], rows: [] },
    ] as unknown as Lesson['blocks'];
    expect(lessonSections({ blocks })).toEqual([
      { block: 1, title: 'Laws of indices' },
      { block: 3, title: 'Rationalising the denominator' },
    ]);
  });

  it('remembers where the student stopped, keeps only recent places, and forgets one on request', () => {
    const store = useLearnStore.getState();
    store.reset();
    store.setPlace('a', 3, 'The formula');
    expect(useLearnStore.getState().places.a).toMatchObject({ block: 3, title: 'The formula' });
    for (let i = 0; i < 60; i++) useLearnStore.getState().setPlace(`l${i}`, 1, 'x');
    expect(Object.keys(useLearnStore.getState().places)).toHaveLength(50);
    useLearnStore.getState().clearPlace('l59');
    expect(useLearnStore.getState().places.l59).toBeUndefined();
  });

  it('counts this path’s lessons on each day of the week, Monday first', () => {
    const daily = { '2026-11-30': { paths: { GCE_AL: { lessons: 2 } } }, '2026-12-02': { paths: { GCE_OL: { lessons: 1 } } }, '2026-12-03': { paths: { GCE_AL: { lessons: 1 } } } };
    expect(lessonsByDay(daily, 'GCE_AL', '2026-11-30', addDays)).toEqual([2, 0, 0, 1, 0, 0, 0]);
  });
});

describe('finishing a unit, short sessions and the finish-by date', () => {
  const c = course([['1a', '1b', '1c'], ['2a']]);
  const u1 = c.units[0];

  it('knows when a lesson is the last one left in its unit', () => {
    expect(finishesUnit(u1, ['1a', '1b'], '1c')).toBe(true);
    expect(finishesUnit(u1, ['1a'], '1c')).toBe(false);
    expect(finishesUnit(u1, ['1a', '1b'], '2a')).toBe(false);
  });

  it('sums a finished unit: lessons, stars (one for finishing without a quiz) and the XP its lessons gave', () => {
    const scores = { 'lesson:1a': { correct: 6, total: 6 }, 'lesson:1b': { correct: 4, total: 6 } };
    expect(unitSummary(u1, scores)).toEqual({ lessons: 3, stars: 3 + 2 + 1, maxStars: 9, xp: 120 });
  });

  it('times a short session at about 30 seconds a card or question, never under a minute', () => {
    expect(quickMinutes(5)).toBe(3);
    expect(quickMinutes(3)).toBe(2);
    expect(quickMinutes(1)).toBe(1);
  });

  it('works out the finish date from the lessons left and the weekly goal, against the exam', () => {
    const plan = finishPlan(11, 3, '2026-12-01', '2027-06-01', addDays)!;
    expect(plan).toMatchObject({ weeks: 4, finish: '2026-12-29', tight: false, faster: null });
    expect(plan.spareDays).toBeGreaterThan(TIGHT_DAYS);
  });

  it('calls the pace tight when little time is left before the exam, and offers the next goal up', () => {
    const plan = finishPlan(11, 1, '2026-12-01', '2027-03-01', addDays)!;
    expect(plan).toMatchObject({ weeks: 11, finish: '2027-02-16', tight: true, faster: { goal: 3, finish: '2026-12-29' } });
    expect(finishPlan(11, 5, '2026-12-01', '2027-01-01', addDays)).toMatchObject({ tight: true, faster: null });
  });

  it('shows no date without a goal, without an exam ahead, or with nothing left', () => {
    expect(finishPlan(11, 0, '2026-12-01', '2027-06-01', addDays)).toBeNull();
    expect(finishPlan(11, 3, '2026-12-01', undefined, addDays)).toBeNull();
    expect(finishPlan(11, 3, '2026-12-01', '2026-11-01', addDays)).toBeNull();
    expect(finishPlan(0, 3, '2026-12-01', '2027-06-01', addDays)).toBeNull();
  });
});
