import { getContentForAcademicPath, getSubject, type AcademicPath, type PathScoped } from '@/academic';
import { getSamplePapers } from '@/data/past-questions';
import type { QuizQuestion } from '@/data/quiz';

import { courseLessons, getCourses, hashString, mulberry32 } from './index';

/** A question together with where it comes from. Always tagged with its academic path. */
export interface PathQuestion extends QuizQuestion, PathScoped {
  subjectId: string;
  subject: string;
  source: 'lesson' | 'paper';
  /** Lesson id or paper id. */
  sourceId: string;
}

export interface QuestionQuery {
  /** Required: a question is never fetched without saying which path it is for. */
  academicPath: AcademicPath;
  /** One subject id. A subject of another path simply matches nothing. */
  subject?: string;
  /** Several subject ids, for example the student's chosen subjects. */
  subjects?: readonly string[];
  /** Restrict lesson questions to these lessons (for example the finished ones). Paper questions are unaffected. */
  lessonIds?: readonly string[];
  /** Skip paper questions (lesson questions only). */
  lessonsOnly?: boolean;
  /** With a seed the result is a stable shuffle for that seed (for example the day). */
  seed?: string;
  limit?: number;
}

function lessonQuestions(path: AcademicPath): PathQuestion[] {
  return getCourses(path).flatMap((course) =>
    courseLessons(course).flatMap((lesson) =>
      lesson.questions.map<PathQuestion>((q) => ({ ...q, academicPath: course.academicPath, subjectId: course.subjectId, subject: course.subject, source: 'lesson', sourceId: lesson.id })),
    ),
  );
}

/** The papers reuse one question set across years, so only the newest paper of each subject counts. */
function paperQuestions(path: AcademicPath): PathQuestion[] {
  const seen = new Set<string>();
  return getSamplePapers(path).flatMap((paper) => {
    if (seen.has(paper.subjectId)) return [];
    seen.add(paper.subjectId);
    return paper.questions.map<PathQuestion>((q) => ({ ...q, academicPath: paper.academicPath, subjectId: paper.subjectId, subject: paper.subject, source: 'paper', sourceId: paper.id }));
  });
}

/**
 * Questions for one academic path: lesson questions and past-paper questions, nothing else. This is
 * the single source for daily quizzes, practice, challenges and revision.
 */
export function getQuestions(query: QuestionQuery): PathQuestion[] {
  const { academicPath, subject, subjects, lessonIds, lessonsOnly, seed, limit } = query;
  const wanted = subject ? [subject] : subjects;
  let pool = [...lessonQuestions(academicPath), ...(lessonsOnly ? [] : paperQuestions(academicPath))];
  pool = getContentForAcademicPath(pool, academicPath);
  if (wanted) pool = pool.filter((q) => wanted.includes(q.subjectId));
  if (lessonIds) pool = pool.filter((q) => q.source !== 'lesson' || lessonIds.includes(q.sourceId));
  if (seed !== undefined) {
    const rand = mulberry32(hashString(seed));
    pool = pool.map((q) => ({ q, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.q);
  }
  return limit ? pool.slice(0, limit) : pool;
}

/** How many questions one round of daily practice asks. */
export const DAILY_ROUND = 10;

/** Which round of daily practice comes next: one more for every full round of questions already answered today on this path. */
export const practiceRound = (answeredToday: number): number => Math.floor(Math.max(0, answeredToday) / DAILY_ROUND);

/**
 * Round number `batch` (from 0) out of a shuffled pool: the next `size` questions after the previous rounds, wrapping
 * round to the start when the pool runs out. A pool that fits in one round is returned whole.
 */
export function takeRound<T>(pool: readonly T[], batch: number, size: number = DAILY_ROUND): T[] {
  if (pool.length <= size) return [...pool];
  const start = (Math.max(0, batch) * size) % pool.length;
  const round = pool.slice(start, start + size);
  return round.length < size ? [...round, ...pool.slice(0, size - round.length)] : round;
}

/**
 * Today's mixed practice: questions from the lessons the student has finished; before any lesson is
 * done, the first lesson of their course; for paths without lessons, past-paper questions from
 * their subjects. Always the student's own path. The pool is shuffled once per day (by `seed`), and `batch`
 * picks which round of it to ask, so a student who does round after round in one day is not asked the same questions.
 */
export function dailyPractice(opts: { academicPath: AcademicPath; subjects: readonly string[]; doneLessonIds: readonly string[]; seed: string; size?: number; batch?: number }): PathQuestion[] {
  const { academicPath, subjects, doneLessonIds, seed, size = DAILY_ROUND, batch = 0 } = opts;
  const mine = subjects.filter((id) => getSubject(id)?.academicPath === academicPath);
  const finished = getQuestions({ academicPath, subjects: mine.length ? mine : undefined, lessonIds: doneLessonIds, lessonsOnly: true, seed });
  if (finished.length) return takeRound(finished, batch, size);
  // Nothing finished yet: the first lesson of one of the student's own subjects, then anything tagged to their subjects. Only a
  // student with no subject that has questions falls back to the path's first course (which, on GCE O/L, is Computer Science:
  // a Maths student was being asked about operating systems).
  const courses = getCourses(academicPath);
  const own = mine.length ? courses.filter((c) => mine.includes(c.subjectId)) : courses;
  const firstOwn = own.flatMap((c) => courseLessons(c).slice(0, 1))[0];
  if (firstOwn) return takeRound(getQuestions({ academicPath, lessonIds: [firstOwn.id], lessonsOnly: true, seed }), batch, size);
  const inSubjects = getQuestions({ academicPath, subjects: mine.length ? mine : undefined, seed });
  if (inSubjects.length) return takeRound(inSubjects, batch, size);
  const firstAny = courses.flatMap((c) => courseLessons(c).slice(0, 1))[0];
  if (firstAny) return takeRound(getQuestions({ academicPath, lessonIds: [firstAny.id], lessonsOnly: true, seed }), batch, size);
  return takeRound(getQuestions({ academicPath, seed }), batch, size);
}
