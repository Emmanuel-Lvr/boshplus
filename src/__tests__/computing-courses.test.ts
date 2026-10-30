/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { getSubject } from '@/academic/subjects';
import { courseLessons, getActiveCourse, getCourses, type Course } from '@/content';

const COURSES: [string, 'GCE_AL' | 'GCE_OL', string, number, number][] = [
  ['A Level Computer Science', 'GCE_AL', 'al-cs', 11, 19],
  ['A Level ICT', 'GCE_AL', 'al-ict', 5, 8],
  ['O Level Computer Science', 'GCE_OL', 'ol-cs', 3, 7],
  ['O Level Mathematics', 'GCE_OL', 'ol-math', 3, 6],
  ['O Level Physics', 'GCE_OL', 'ol-physics', 3, 6],
  ['O Level Chemistry', 'GCE_OL', 'ol-chem', 3, 6],
  ['A Level Biology', 'GCE_AL', 'al-bio', 6, 12],
];

const courseOf = (path: 'GCE_AL' | 'GCE_OL', subjectId: string): Course => {
  const c = getCourses(path).find((x) => x.subjectId === subjectId);
  if (!c) throw new Error(`no course for ${subjectId}`);
  return c;
};

describe.each(COURSES)('%s lessons', (_name, path, subjectId, unitCount, lessonCount) => {
  const course = courseOf(path, subjectId);
  const lessons = courseLessons(course);

  it('belongs to a real subject of the same path and is found for a student of that subject', () => {
    expect(getSubject(subjectId)?.academicPath).toBe(path);
    expect(getActiveCourse(path, [subjectId])?.id).toBe(course.id);
  });

  it('has the planned units and lessons, with unique ids', () => {
    expect(course.units).toHaveLength(unitCount);
    expect(lessons).toHaveLength(lessonCount);
    const ids = lessons.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(course.units.map((u) => u.id)).size).toBe(unitCount);
    for (const u of course.units) expect(u.lessons.length).toBeGreaterThan(0);
  });

  it('gives every lesson a worked body, a quick check and a bank of questions with one right answer each', () => {
    for (const l of lessons) {
      expect(l.blocks.length).toBeGreaterThanOrEqual(6);
      expect(l.blocks.some((b) => b.type === 'check')).toBe(true);
      expect(l.blocks.some((b) => b.type === 'takeaway')).toBe(true);
      expect(l.questions.length).toBeGreaterThanOrEqual(5);
      expect(l.minutes).toBeGreaterThan(0);
      expect(l.xp).toBeGreaterThan(0);
      for (const b of l.blocks) {
        if (b.type === 'check') {
          expect(b.options.length).toBeGreaterThanOrEqual(3);
          expect(b.correct).toBeGreaterThanOrEqual(0);
          expect(b.correct).toBeLessThan(b.options.length);
          expect(new Set(b.options).size).toBe(b.options.length);
        }
      }
      for (const q of l.questions) {
        expect(q.options.length).toBeGreaterThanOrEqual(3);
        expect(q.correct).toBeGreaterThanOrEqual(0);
        expect(q.correct).toBeLessThan(q.options.length);
        expect(new Set(q.options).size).toBe(q.options.length);
        expect(q.explanation[0].text.length).toBeGreaterThan(5);
        expect(q.id.startsWith(l.id)).toBe(true);
      }
      const ids = l.questions.map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('keeps the right answer in different positions, so it cannot be guessed', () => {
    const positions = new Set(lessons.flatMap((l) => l.questions.map((q) => q.correct)));
    expect(positions.size).toBeGreaterThanOrEqual(3);
  });

  it('does not repeat the same question prompt', () => {
    const prompts = lessons.flatMap((l) => l.questions.map((q) => q.prompt));
    expect(new Set(prompts).size).toBe(prompts.length);
  });
});

describe('the computing worked examples', () => {
  it('has the same number of lessons per path that the subject picker reports', () => {
    expect(getCourses('GCE_AL').map((c) => c.subjectId).sort()).toEqual(['al-bio', 'al-cs', 'al-ict', 'al-math']);
    expect(getCourses('GCE_OL').map((c) => c.subjectId)).toEqual(['ol-cs', 'ol-math', 'ol-physics', 'ol-chem']);
  });
});
