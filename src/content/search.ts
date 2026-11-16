import { getSubjectsForAcademicPath, type AcademicPath, type Subject } from '@/academic';
import { matchesSearch } from '@/data/library';
import { getPastPapers, type PastPaper } from '@/data/past-questions';

import { findLesson, getCourses, courseLessons, type Lesson, type LessonRef } from './index';
import { videosFor } from './videos';

export interface SearchResults {
  papers: PastPaper[];
  lessons: LessonRef[];
  subjects: Subject[];
}

const words = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);
const matchesAll = (haystack: string, query: string) => words(query).every((w) => haystack.toLowerCase().includes(w));

/**
 * Search across papers, lessons and subjects of one academic path. Searching "Mathematics" on HND
 * never returns GCE Mathematics: the other paths' content is not searched at all.
 */
export function searchContent(query: string, academicPath: AcademicPath): SearchResults {
  if (!query.trim()) return { papers: [], lessons: [], subjects: [] };
  const lessons = getCourses(academicPath).flatMap((course) =>
    courseLessons(course)
      .filter((l) => matchesAll(`${course.subject} ${course.levelTag} ${l.title}`, query))
      .map((l) => findLesson(academicPath, l.id))
      .filter((ref): ref is LessonRef => !!ref),
  );
  return {
    papers: getPastPapers(academicPath).filter((p) => matchesSearch(p, query)),
    lessons,
    subjects: getSubjectsForAcademicPath(academicPath).filter((s) => matchesAll(`${s.name} ${s.blurb}`, query)),
  };
}

/* ------------------------------------------------------------------ search across everything */

export interface LessonHit {
  ref: LessonRef;
  /** A short piece of the lesson that holds the words, shown when the title alone does not. */
  snippet?: string;
}
export interface VideoHit {
  title: string;
  youtubeId: string;
  lesson: LessonRef;
}
export interface UnitHit {
  courseSubject: string;
  unitId: string;
  title: string;
  blurb: string;
  lessonCount: number;
}
export interface EverythingResults {
  lessons: LessonHit[];
  units: UnitHit[];
  videos: VideoHit[];
}

const MAX_PER_GROUP = 20;
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const bits = (query: string) => fold(query).split(/[^a-z0-9]+/).filter((w) => w.length > 0);

/** The words a lesson teaches, as plain text (formulae, examples, definitions and notes included). */
export function lessonBody(lesson: Lesson): string {
  return lesson.blocks
    .flatMap((b) => {
      switch (b.type) {
        case 'text':
        case 'takeaway':
          return [b.text];
        case 'definition':
          return [b.term, b.text];
        case 'formula':
          return [b.title, ...b.lines];
        case 'example':
          return [b.title, b.question, ...b.steps, b.answer];
        case 'check':
          return [b.prompt];
        case 'heading':
          return [b.text];
        case 'list':
          return [b.title, ...b.items];
        case 'table':
          return [b.title, ...b.columns, ...b.rows.flat()];
        case 'diagram':
          return [b.title];
        case 'figure':
          return [b.caption];
        default:
          return [];
      }
    })
    .join(' ')
    .replace(/\*\*/g, '');
}

/** A short stretch of text around the first of the words, with an ellipsis where it was cut. */
export function snippetAround(text: string, words: string[], length = 90): string | undefined {
  const flat = text.replace(/\s+/g, ' ');
  const lower = fold(flat);
  const at = words.map((w) => lower.indexOf(w)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
  if (at === undefined) return undefined;
  const start = Math.max(0, at - 25);
  const end = Math.min(flat.length, start + length);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

/**
 * One search box for the student's own course: lessons (by title, unit, subject or what they teach), topics (the units of a
 * course) and the videos that go with lessons. Every word typed must be found. Best matches first: a title match beats one in
 * the body of a lesson. Other paths' content is never searched.
 */
export function searchEverything(query: string, academicPath: AcademicPath): EverythingResults {
  const words = bits(query);
  if (words.length === 0) return { lessons: [], units: [], videos: [] };
  const has = (haystack: string) => {
    const h = fold(haystack);
    return words.every((w) => h.includes(w));
  };

  const lessons: { hit: LessonHit; score: number }[] = [];
  const units: { hit: UnitHit; score: number }[] = [];
  const videos: { hit: VideoHit; score: number }[] = [];

  for (const course of getCourses(academicPath)) {
    for (const unit of course.units) {
      const unitText = `${unit.title} ${unit.short} ${unit.blurb}`;
      if (has(`${course.subject} ${unitText}`)) {
        units.push({ hit: { courseSubject: course.subject, unitId: unit.id, title: unit.title, blurb: unit.blurb, lessonCount: unit.lessons.length }, score: has(unitText) ? 2 : 1 });
      }
    }
    for (const lesson of courseLessons(course)) {
      const ref = findLesson(academicPath, lesson.id);
      if (!ref) continue;
      const head = `${lesson.title} ${ref.unit.title} ${ref.unit.short} ${course.subject}`;
      const body = lessonBody(lesson);
      if (has(`${head} ${body}`)) {
        const inTitle = has(lesson.title);
        const score = inTitle ? 4 : has(head) ? 3 : 1;
        lessons.push({ hit: { ref, snippet: inTitle ? undefined : snippetAround(body, words) }, score });
      }
      for (const video of videosFor(lesson.id)) {
        if (has(`${video.title} ${lesson.title} ${course.subject}`)) videos.push({ hit: { title: video.title, youtubeId: video.id, lesson: ref }, score: has(video.title) ? 2 : 1 });
      }
    }
  }
  const top = <T,>(list: { hit: T; score: number }[]) => list.sort((a, b) => b.score - a.score).slice(0, MAX_PER_GROUP).map((x) => x.hit);
  return { lessons: top(lessons), units: top(units), videos: top(videos) };
}
