import { describe, expect, it } from '@jest/globals';

import { dailyGoalFor } from '@/academic';
import { courseLessons, getActiveCourse } from '@/content';
import { DAILY_ROUND, dailyPractice, practiceRound, takeRound } from '@/content/questions';
import { dayKey } from '@/lib/progress';
import { useUserStore } from '@/store/user';

const course = getActiveCourse('GCE_AL', ['al-math'])!;
const allLessons = courseLessons(course).map((l) => l.id);
const base = { academicPath: 'GCE_AL' as const, subjects: ['al-math'], seed: '2026-10-08' };
const ids = (qs: { id: string }[]) => qs.map((q) => q.id);

describe('takeRound', () => {
  const pool = Array.from({ length: 25 }, (_, i) => i);

  it('hands out the pool round by round, wrapping to the start when it runs out', () => {
    expect(takeRound(pool, 0, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(takeRound(pool, 1, 10)).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(takeRound(pool, 2, 10)).toEqual([20, 21, 22, 23, 24, 0, 1, 2, 3, 4]);
    expect(takeRound(pool, 3, 10)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });

  it('returns a pool that fits in one round whole, every time', () => {
    expect(takeRound([1, 2, 3], 0, 10)).toEqual([1, 2, 3]);
    expect(takeRound([1, 2, 3], 5, 10)).toEqual([1, 2, 3]);
    expect(takeRound([], 2, 10)).toEqual([]);
  });

  it('treats a negative round as the first, and a round is ten questions by default', () => {
    expect(takeRound(pool, -3, 10)[0]).toBe(0);
    expect(takeRound(pool, 0)).toHaveLength(DAILY_ROUND);
  });
});

describe('dailyPractice', () => {
  it('asks a different set of questions in each round of the same day', () => {
    const first = dailyPractice({ ...base, doneLessonIds: allLessons, batch: 0 });
    const second = dailyPractice({ ...base, doneLessonIds: allLessons, batch: 1 });
    expect(first).toHaveLength(DAILY_ROUND);
    expect(second).toHaveLength(DAILY_ROUND);
    expect(ids(first).filter((id) => ids(second).includes(id))).toEqual([]);
  });

  it('asks the same questions again when a round is reopened, and different ones on another day', () => {
    const a = dailyPractice({ ...base, doneLessonIds: allLessons, batch: 0 });
    expect(ids(dailyPractice({ ...base, doneLessonIds: allLessons, batch: 0 }))).toEqual(ids(a));
    expect(ids(dailyPractice({ ...base, seed: '2026-10-09', doneLessonIds: allLessons, batch: 0 }))).not.toEqual(ids(a));
  });

  it('is round zero by default, which is what it always asked before rounds existed', () => {
    expect(ids(dailyPractice({ ...base, doneLessonIds: allLessons }))).toEqual(ids(dailyPractice({ ...base, doneLessonIds: allLessons, batch: 0 })));
  });

  it("never runs dry: before any lesson is done it asks the first lesson's questions, round after round", () => {
    const first = dailyPractice({ ...base, doneLessonIds: [], batch: 0 });
    expect(first.length).toBeGreaterThan(0);
    expect(dailyPractice({ ...base, doneLessonIds: [], batch: 7 }).length).toBeGreaterThan(0);
  });

  it("before any lesson is done, asks the student's own subject, not the path's first course", () => {
    const ownCourse = getActiveCourse('GCE_OL', ['ol-math'])!;
    const mathsIds = new Set(courseLessons(ownCourse).flatMap((l) => l.questions.map((q) => q.id)));
    const qs = dailyPractice({ academicPath: 'GCE_OL', subjects: ['ol-math'], doneLessonIds: [], seed: '2026-10-21' });
    expect(qs.length).toBeGreaterThan(0);
    expect(qs.every((q) => mathsIds.has(q.id))).toBe(true);
    expect(qs.some((q) => /operating system/i.test(q.prompt))).toBe(false);
  });

  it("only ever asks the student's own path", () => {
    const qs = dailyPractice({ ...base, doneLessonIds: allLessons, batch: 2 });
    expect(qs.every((q) => q.academicPath === 'GCE_AL')).toBe(true);
  });
});

describe('practiceRound', () => {
  it('moves on one round for every full round of questions answered today', () => {
    expect([0, 9, 10, 19, 20, 35].map(practiceRound)).toEqual([0, 0, 1, 1, 2, 3]);
    expect(practiceRound(-4)).toBe(0);
  });

  it("reads right from the questions the student's own session writer records for today, which is what the quiz screen uses", () => {
    useUserStore.setState({ daily: {}, totalXp: 0, streak: 0, longestStreak: 0, lastActive: null, pathStats: {}, lessonsDone: [] });
    const answeredToday = () => useUserStore.getState().daily[dayKey()]?.paths?.GCE_AL?.questions ?? 0;
    expect(practiceRound(answeredToday())).toBe(0);
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 70, answered: 10, correct: 7, source: 'quiz' });
    expect(answeredToday()).toBe(10);
    expect(practiceRound(answeredToday())).toBe(1);
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 50, answered: 10, correct: 5, source: 'quiz' });
    expect(practiceRound(answeredToday())).toBe(2);
    // Questions answered on another path do not move this path on.
    useUserStore.getState().completeSession({ academicPath: 'HND', xp: 100, answered: 10, correct: 10, source: 'quiz' });
    expect(practiceRound(answeredToday())).toBe(2);
  });
});

describe('dailyGoalFor', () => {
  const NOW = new Date(2026, 9, 7, 12, 0, 0);

  it("follows the student's own goal when they have one", () => {
    expect(dailyGoalFor({ studyGoal: 25 }, NOW)).toBe(25);
    expect(dailyGoalFor({ studyGoal: 40, examDate: '2030-06-01' }, NOW)).toBe(40);
  });

  it('otherwise follows the pace for how close the exam is, the same table the study plan and onboarding use', () => {
    expect(dailyGoalFor({}, NOW)).toBe(20);
    expect(dailyGoalFor({ examDate: '2027-06-01' }, NOW)).toBe(20);
    expect(dailyGoalFor({ examDate: '2027-01-15' }, NOW)).toBe(30);
    expect(dailyGoalFor({ examDate: '2026-11-20' }, NOW)).toBe(40);
  });

  it('treats an exam that has already passed, or a goal of zero, as no exam and no goal', () => {
    expect(dailyGoalFor({ examDate: '2026-06-01' }, NOW)).toBe(20);
    expect(dailyGoalFor({ studyGoal: 0 }, NOW)).toBe(20);
  });
});
