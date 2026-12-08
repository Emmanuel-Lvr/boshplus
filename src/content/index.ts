// Not the '@/academic' barrel: it re-exports the colour theme (react-native), and the server reads this module too.
import { getContentForAcademicPath } from '@/academic/filter';
import { resolveSpecialtyId } from '@/academic/syllabus';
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

/** A lesson the owner approved after this app was built, as the phone keeps it (src/lessons/downloads.ts). */
export interface DownloadedLesson {
  courseId: string;
  unitId: string;
  unitTitle: string;
  /** Place in its course; lessons without one come after. */
  order: number;
  /** The full lesson when it is saved on the phone; otherwise its title and size only, with `remote: true`. */
  lesson: Lesson;
}

/** A course for a subject the app has no course for yet, built around its downloaded lessons. */
export type DownloadedCourse = Omit<Course, 'units'>;

let downloaded: { lessons: DownloadedLesson[]; courses: DownloadedCourse[] } = { lessons: [], courses: [] };
let merged: Course[] | null = null;
let downloadsVersion = 0;

/**
 * Adds the downloaded lessons to the courses (the phone calls this whenever its saved list changes; the server never
 * does). A lesson goes into its unit when the course has it, otherwise into a new unit at the end, in plan order. A
 * lesson that is already bundled with the app is never added twice.
 */
export function setDownloadedLessons(lessons: DownloadedLesson[], courses: DownloadedCourse[]): void {
  downloaded = { lessons, courses };
  merged = null;
  downloadsVersion++;
}

/** Changes whenever the downloaded lessons do, for screens that cache course data. */
export const getDownloadsVersion = () => downloadsVersion;

function withDownloaded(base: Course[]): Course[] {
  if (downloaded.lessons.length === 0) return base;
  const known = new Set(base.flatMap((c) => c.units.flatMap((u) => u.lessons.map((l) => l.id))));
  const extra = downloaded.courses.filter((c) => !base.some((b) => b.id === c.id)).map((c): Course => ({ ...c, units: [] }));
  const out = [...base, ...extra].map((c) => ({ ...c, units: c.units.map((u) => ({ ...u, lessons: [...u.lessons] })) }));
  const sorted = [...downloaded.lessons].sort((a, b) => a.order - b.order || a.lesson.title.localeCompare(b.lesson.title));
  for (const d of sorted) {
    if (known.has(d.lesson.id)) continue;
    const course = out.find((c) => c.id === d.courseId);
    if (!course) continue;
    let unit = course.units.find((u) => u.id === d.unitId);
    if (!unit) {
      unit = { id: d.unitId, title: d.unitTitle, short: d.unitTitle.slice(0, 24), blurb: d.unitTitle, lessons: [] };
      course.units.push(unit);
    }
    unit.lessons.push(d.lesson);
    known.add(d.lesson.id);
  }
  // A new course with no lesson for this student's level stays out.
  return out.filter((c) => c.units.some((u) => u.lessons.length > 0));
}

const allCourses = (): Course[] => (merged ??= withDownloaded(ALL_COURSES));

/** The courses of one academic path. */
export const getCourses = (path: AcademicPath): Course[] => getContentForAcademicPath(allCourses(), path);

/**
 * The courses a student can study on Learn, in the order they are offered: their HND/BTS programme first (it is their whole
 * programme), then the courses of their own subjects in the order they chose them. When none of their subjects has a course
 * yet, the first course of their own path stands in, as it always has. Never a course of another path, and never another
 * programme's course.
 */
export function studentCourses(path: AcademicPath, subjectIds: readonly string[] = [], specialization?: string): Course[] {
  const specialty = specialization ? resolveSpecialtyId(path, specialization) : undefined;
  const courses = getCourses(path).filter((c) => !c.specialty || c.specialty === specialty);
  const programme = courses.filter((c) => !!c.specialty);
  const own = subjectIds.flatMap((id) => courses.filter((c) => !c.specialty && c.subjectId === id));
  const list = [...new Map([...programme, ...own].map((c) => [c.id, c])).values()];
  return list.length ? list : courses.slice(0, 1);
}

/** The course the student chose on Learn, per path (src/learn/store.ts sets it; the server never does). */
let preferred: Partial<Record<AcademicPath, string>> = {};

export function setPreferredCourse(path: AcademicPath, courseId: string | null): void {
  const { [path]: _old, ...rest } = preferred;
  preferred = courseId ? { ...rest, [path]: courseId } : rest;
}

/**
 * The course Learn, Home and Profile show: the one the student picked on Learn when it is still one of theirs, otherwise
 * the first of `studentCourses`. Undefined when the path has no courses at all.
 */
export function getActiveCourse(path: AcademicPath, subjectIds: readonly string[] = [], specialization?: string): Course | undefined {
  const courses = studentCourses(path, subjectIds, specialization);
  return courses.find((c) => c.id === preferred[path]) ?? courses[0];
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

/**
 * done, current (the lesson the student is up to), open (unfinished but behind them: a lesson added to a unit they had already
 * passed, so it can be read any time without holding them back), or locked (ahead of them).
 */
export type LessonState = 'done' | 'current' | 'open' | 'locked';

/**
 * Where the student is up to: the first unfinished lesson after the furthest lesson they finished (or the very first
 * lesson). A lesson approved later for an earlier unit never pulls them back or locks what they were doing: it is "open".
 * When everything after their furthest lesson is done, the first unfinished lesson anywhere is current.
 */
function frontier(lessons: Lesson[], done: ReadonlySet<string>): number {
  let last = -1;
  lessons.forEach((l, i) => {
    if (done.has(l.id)) last = i;
  });
  const ahead = lessons.findIndex((l, i) => i > last && !done.has(l.id));
  return ahead >= 0 ? ahead : lessons.findIndex((l) => !done.has(l.id));
}

export function lessonStates(course: Course, doneIds: readonly string[]): Record<string, LessonState> {
  const lessons = courseLessons(course);
  const done = new Set(doneIds);
  const at = frontier(lessons, done);
  const states: Record<string, LessonState> = {};
  lessons.forEach((l, i) => {
    states[l.id] = done.has(l.id) ? 'done' : i === at ? 'current' : at >= 0 && i < at ? 'open' : 'locked';
  });
  return states;
}

/** The lesson the student is up to (see `lessonStates`), or undefined when the course is finished. */
export function currentLesson(course: Course, doneIds: readonly string[]): Lesson | undefined {
  const lessons = courseLessons(course);
  const at = frontier(lessons, new Set(doneIds));
  return at >= 0 ? lessons[at] : undefined;
}

export const unitComplete = (unit: Unit, doneIds: readonly string[]) => unit.lessons.length > 0 && unit.lessons.every((l) => doneIds.includes(l.id));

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
    percent: lessons.length ? Math.round((done.length / lessons.length) * 100) : 0,
    xp: done.reduce((sum, l) => sum + l.xp, 0),
    avg: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
  };
}
