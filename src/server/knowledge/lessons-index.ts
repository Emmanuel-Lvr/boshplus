/**
 * Search over the app's own lessons (the courses bundled in src/content), so Ollie and search find what BoshPlus already
 * teaches before anything from outside. Lessons are BoshPlus's own writing, so they are cited as such.
 */

import type { AcademicPath } from '@/academic/types';
import { courseLessons, findLesson, getCourses } from '@/content';
import { lessonMaterial } from '@/server/question-context';

import { fold, words } from './text';

export interface LessonPassage {
  lessonId: string;
  courseSubjectId: string;
  title: string;
  unit: string;
  text: string;
  score: number;
}

interface Entry {
  path: AcademicPath;
  lessonId: string;
  subjectId: string;
  title: string;
  unit: string;
  titleWords: Set<string>;
  bodyWords: Map<string, number>;
  text: string;
}

let index: Entry[] | null = null;

function build(): Entry[] {
  const out: Entry[] = [];
  for (const path of ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as AcademicPath[]) {
    for (const course of getCourses(path)) {
      for (const unit of course.units) {
        for (const lesson of unit.lessons) {
          const text = lessonMaterial(lesson, 6000);
          const bodyWords = new Map<string, number>();
          for (const w of words(text)) bodyWords.set(w, (bodyWords.get(w) ?? 0) + 1);
          out.push({ path, lessonId: lesson.id, subjectId: course.subjectId, title: lesson.title, unit: unit.title, titleWords: new Set(words(`${lesson.title} ${unit.title}`)), bodyWords, text });
        }
      }
    }
  }
  return out;
}

const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|es|s|ed)$/, '') : w);

/** The app's lessons that best match a question, for one academic path (another path's lessons are never returned). */
export function searchLessons(query: string, path: AcademicPath, subjects: readonly string[] = [], limit = 3): LessonPassage[] {
  index ??= build();
  const q = [...new Set(words(query).map(stem))];
  if (q.length === 0) return [];
  const hits: LessonPassage[] = [];
  for (const e of index) {
    if (e.path !== path) continue;
    if (subjects.length && !subjects.includes(e.subjectId)) continue;
    let score = 0;
    let matched = 0;
    for (const w of q) {
      let inTitle = false;
      for (const t of e.titleWords) if (stem(t) === w) inTitle = true;
      let n = 0;
      for (const [b, c] of e.bodyWords) if (stem(b) === w) n += c;
      if (inTitle || n) matched++;
      score += (inTitle ? 3 : 0) + Math.min(n, 5) * 0.4;
    }
    // Most of the question's words must be in the lesson, or it is not about the same thing.
    if (matched / q.length < 0.5 || score < 1) continue;
    hits.push({ lessonId: e.lessonId, courseSubjectId: e.subjectId, title: e.title, unit: e.unit, text: e.text, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** One lesson's full text, when it is on the student's path. */
export function lessonText(path: AcademicPath, lessonId: string): { title: string; subjectId: string; unit: string; text: string } | null {
  const ref = findLesson(path, lessonId);
  if (!ref) return null;
  return { title: ref.lesson.title, subjectId: ref.course.subjectId, unit: ref.unit.title, text: lessonMaterial(ref.lesson, 8000) };
}

/** Every lesson title on a path (for duplicate checks in the lesson engine). */
export function lessonTitles(path: AcademicPath): { id: string; title: string; subjectId: string }[] {
  return getCourses(path).flatMap((c) => courseLessons(c).map((l) => ({ id: l.id, title: fold(l.title), subjectId: c.subjectId })));
}
