import { describe, expect, it } from '@jest/globals';

import { courseLessons, getActiveCourse, lessonScoreKey, unitScoreKey } from '@/content';
import { buildPath, doneCaption, lockedPrompt, unitPercent, unitRows, unitTestXp } from '@/data/learn';

const course = getActiveCourse('GCE_AL', ['al-math'])!;
const [first, second, third] = courseLessons(course);

describe('doneCaption', () => {
  it('says how the quiz went, from perfect down to a pass', () => {
    expect(doneCaption({ correct: 6, total: 6 }, 40)).toBe('Perfect');
    expect(doneCaption({ correct: 9, total: 10 }, 40)).toBe('Mastered');
    expect(doneCaption({ correct: 5, total: 6 }, 40)).toBe('Solid work');
    expect(doneCaption({ correct: 3, total: 6 }, 40)).toBe('Passed');
  });

  it('says the lesson XP was claimed when there is no quiz score yet', () => {
    expect(doneCaption(undefined, 40)).toBe('+40 XP claimed');
    expect(doneCaption({ correct: 0, total: 0 }, 50)).toBe('+50 XP claimed');
  });
});

describe('unitPercent', () => {
  it('is how much of the unit is finished, and zero for an empty unit', () => {
    const unit = course.units[0];
    expect(unitPercent(unit, [])).toBe(0);
    expect(unitPercent(unit, unit.lessons.map((l) => l.id))).toBe(100);
    expect(unitPercent(unit, [unit.lessons[0].id])).toBe(Math.round((1 / unit.lessons.length) * 100));
    expect(unitPercent({ ...unit, lessons: [] }, [])).toBe(0);
  });
});

describe('unitTestXp', () => {
  it('is the most the unit test can pay: every question counts for its own XP', () => {
    const unit = course.units[0];
    expect(unitTestXp(unit)).toBeGreaterThan(0);
    expect(unitTestXp(unit) % 10).toBe(0);
  });
});

describe('buildPath', () => {
  const unitId = course.units[0].id;

  it('gives a finished lesson a caption from its score, the current lesson a Start card, and a locked lesson the lesson before it', () => {
    const items = buildPath(course, unitId, [first.id], { [lessonScoreKey(first.id)]: { correct: 6, total: 6 } });
    expect(items[0].node).toMatchObject({ kind: 'done', caption: 'Perfect', stars: 3, replay: false });
    // The current lesson sits in the middle of the path and carries what its Start card shows.
    expect(items[1].node).toEqual({ kind: 'current', title: second.title, dx: 0, number: 2, minutes: second.minutes, xp: second.xp });
    expect(items[2].node).toMatchObject({ kind: 'locked', title: third.title, note: 'Finish Lesson 2 first' });
    expect(items[2].action.type).toBe('locked');
  });

  it('offers a replay only for a quiz that scored under three stars', () => {
    const at = (score?: { correct: number; total: number }) =>
      buildPath(course, unitId, [first.id], score ? { [lessonScoreKey(first.id)]: score } : {})[0].node;
    expect(at({ correct: 4, total: 6 })).toMatchObject({ stars: 2, replay: true });
    expect(at({ correct: 6, total: 6 })).toMatchObject({ stars: 3, replay: false });
    // No quiz score yet: nothing to improve on.
    expect(at()).toMatchObject({ replay: false });
  });

  it('ends each unit with its boss stage: locked until every lesson is done, then open, then passed', () => {
    const unit = course.units[0];
    const all = unit.lessons.map((l) => l.id);
    const boss = (done: string[], scores = {}) => buildPath(course, unitId, done, scores).at(-1)!;
    expect(boss([]).node).toMatchObject({ kind: 'milestone', state: 'locked', loot: `Big loot: up to ${unitTestXp(unit)} XP` });
    expect(boss([]).action.type).toBe('locked');
    expect(boss(all).node).toMatchObject({ state: 'open' });
    expect(boss(all).action).toEqual({ type: 'unit-test', unitId: unit.id });
    expect(boss(all, { [unitScoreKey(unit.id)]: { correct: 5, total: 9 } }).node).toMatchObject({ state: 'passed' });
  });
});

describe('lockedPrompt', () => {
  it('explains why, and offers the lesson the student is up to', () => {
    const p = lockedPrompt('Finish "Surds" first to unlock this lesson.', { id: 'maths-al-1-2', number: 2 });
    expect(p.title).toBe('Not unlocked yet');
    expect(p.message).toBe('Finish "Surds" first to unlock this lesson.');
    expect(p.goTo).toEqual({ label: 'Go to Lesson 2', lessonId: 'maths-al-1-2' });
  });

  it('describes the lesson it offers when it knows its title', () => {
    const p = lockedPrompt('Locked', { id: 'maths-al-2-2', number: 5, title: 'Trigonometric Identities', minutes: 6 });
    expect(p.goTo).toEqual({ label: 'Go to Lesson 5', lessonId: 'maths-al-2-2', next: 'Next: Lesson 5, Trigonometric Identities · 6 min' });
  });

  it('only explains when there is no lesson to go to (a finished course)', () => {
    expect(lockedPrompt('Locked', null).goTo).toBeNull();
    expect(lockedPrompt('Locked', undefined).goTo).toBeNull();
  });
});

describe('unitRows', () => {
  it('marks each unit done, current or locked, with lessons done and a line about it', () => {
    const [u1, u2, u3] = course.units;
    const rows = unitRows(course, u1.lessons.map((l) => l.id).concat(u2.lessons[0].id));
    expect(rows[0]).toMatchObject({ id: u1.id, number: 1, state: 'done', done: u1.lessons.length, total: u1.lessons.length });
    expect(rows[1]).toMatchObject({ id: u2.id, number: 2, state: 'current', done: 1, total: u2.lessons.length });
    expect(rows[2]).toMatchObject({ id: u3.id, state: 'locked', done: 0, note: `Opens after ${u2.title}` });
  });

  it('starts a new student on the first unit, with the rest locked', () => {
    const rows = unitRows(course, []);
    expect(rows[0].state).toBe('current');
    expect(rows.slice(1).every((r) => r.state === 'locked')).toBe(true);
  });
});
