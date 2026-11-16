// Not the '@/academic' barrel: it re-exports the colour theme (react-native), and the server reads this module too.
import { getContentForAcademicPath } from '@/academic/filter';
import type { AcademicPath } from '@/academic/types';
import type { QuizQuestion } from '@/data/quiz';

import { bioAL } from './bio-al';
import generated from './generated.json';
import { chemOL } from './chem-ol';
import { csAL } from './cs-al';
import { csOL } from './cs-ol';
import { ictAL } from './ict-al';
import { mathsAL } from './maths-al';
import { mathsOL } from './maths-ol';
import { physicsOL } from './physics-ol';
import type { Course, Lesson, Unit } from './types';

export type { Course, Lesson, LessonBlock, Unit } from './types';

/**
 * Every course in the app. Private on purpose: screens reach courses only through the path-scoped
 * accessors below, so a course from another academic path can never be listed by accident.
 */
const ALL_COURSES: Course[] = withGenerated([mathsAL, csAL, ictAL, csOL, bioAL, mathsOL, physicsOL, chemOL], generated as GeneratedFile);

interface GeneratedFile {
  lessons: { courseId: string; unitId: string; unitTitle: string; lesson: Lesson }[];
}

/**
 * Adds the lessons the lesson engine wrote and the owner approved (scripts/knowledge/export-lessons.mjs writes
 * generated.json) to their courses: into an existing unit when its id matches, otherwise into a unit of their own at the
 * end of the course. Courses are copied, never changed in place.
 */
function withGenerated(courses: Course[], file: GeneratedFile): Course[] {
  if (!file?.lessons?.length) return courses;
  return courses.map((course) => {
    const mine = file.lessons.filter((g) => g.courseId === course.id);
    if (!mine.length) return course;
    const units = course.units.map((u) => ({ ...u, lessons: [...u.lessons] }));
    for (const g of mine) {
      if (units.some((u) => u.lessons.some((l) => l.id === g.lesson.id))) continue;
      let unit = units.find((u) => u.id === g.unitId);
      if (!unit) {
        unit = { id: g.unitId, title: g.unitTitle, short: g.unitTitle.slice(0, 24), blurb: g.unitTitle, lessons: [] };
        units.push(unit);
      }
      unit.lessons.push(g.lesson);
    }
    return { ...course, units };
  });
}

/** The courses of one academic path. */
export const getCourses = (path: AcademicPath): Course[] => getContentForAcademicPath(ALL_COURSES, path);

/**
 * The course Learn, Home and Profile show: the first course of the student's subjects, or of the
 * path when none of their subjects has a course yet. Undefined when the path has no courses at all.
 */
export function getActiveCourse(path: AcademicPath, subjectIds: readonly string[] = []): Course | undefined {
  const courses = getCourses(path);
  return courses.find((c) => subjectIds.includes(c.subjectId)) ?? courses[0];
}

export interface LessonRef {
  course: Course;
  unit: Unit;
  lesson: Lesson;
  /** 1-based position in the whole course. */
  number: number;
  /** 1-based position inside its unit. */
  numberInUnit: number;
}

export const courseLessons = (course: Course): Lesson[] => course.units.flatMap((u) => u.lessons);

/** A lesson by id, only when it belongs to `path` (an id from another path is "not found"). */
export function findLesson(path: AcademicPath, id?: string): LessonRef | undefined {
  for (const course of getCourses(path)) {
    let number = 0;
    for (const unit of course.units) {
      for (let i = 0; i < unit.lessons.length; i++) {
        number += 1;
        if (unit.lessons[i].id === id) return { course, unit, lesson: unit.lessons[i], number, numberInUnit: i + 1 };
      }
    }
  }
  return undefined;
}

export function findUnit(path: AcademicPath, id?: string): { course: Course; unit: Unit } | undefined {
  for (const course of getCourses(path)) {
    const unit = course.units.find((u) => u.id === id);
    if (unit) return { course, unit };
  }
  return undefined;
}

/** Ids of the finished lessons that belong to `path`. Progress is stored by lesson id across paths. */
export function lessonIdsForPath(path: AcademicPath, doneIds: readonly string[]): string[] {
  const own = new Set(getCourses(path).flatMap((c) => courseLessons(c).map((l) => l.id)));
  return doneIds.filter((id) => own.has(id));
}

export type LessonState = 'done' | 'current' | 'locked';

/** Lessons unlock in order: everything before the first unfinished lesson is done, that lesson is current, the rest are locked. */
export function lessonStates(course: Course, doneIds: string[]): Record<string, LessonState> {
  const states: Record<string, LessonState> = {};
  let foundCurrent = false;
  for (const lesson of courseLessons(course)) {
    if (doneIds.includes(lesson.id)) states[lesson.id] = 'done';
    else if (!foundCurrent) {
      states[lesson.id] = 'current';
      foundCurrent = true;
    } else states[lesson.id] = 'locked';
  }
  return states;
}

export const currentLesson = (course: Course, doneIds: string[]): Lesson | undefined => courseLessons(course).find((l) => !doneIds.includes(l.id));

export const unitComplete = (unit: Unit, doneIds: string[]) => unit.lessons.every((l) => doneIds.includes(l.id));

/** The harder questions from each lesson, for the end-of-unit test. */
export function unitTestQuestions(unit: Unit): QuizQuestion[] {
  return unit.lessons.flatMap((l) => [2, 4, 5].map((i) => l.questions[i]).filter(Boolean));
}

/** Small deterministic PRNG so "today's practice" is stable for the day. */
export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hashString = (s: string) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);

export interface Score {
  correct: number;
  total: number;
}

export const scorePct = (s?: Score) => (s && s.total ? Math.round((s.correct / s.total) * 100) : null);

/** 1 to 3 stars from a best score. */
export const starsFor = (s?: Score): number => {
  const pct = scorePct(s);
  return pct === null ? 1 : pct >= 90 ? 3 : pct >= 60 ? 2 : 1;
};

export const lessonScoreKey = (lessonId: string) => `lesson:${lessonId}`;
export const unitScoreKey = (unitId: string) => `unit:${unitId}`;

export function courseStats(course: Course, doneIds: string[], scores: Record<string, Score>) {
  const lessons = courseLessons(course);
  const done = lessons.filter((l) => doneIds.includes(l.id));
  const pcts = lessons.map((l) => scorePct(scores[lessonScoreKey(l.id)])).filter((p): p is number => p !== null);
  return {
    total: lessons.length,
    done: done.length,
    percent: Math.round((done.length / lessons.length) * 100),
    xp: done.reduce((sum, l) => sum + l.xp, 0),
    avg: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
  };
}
