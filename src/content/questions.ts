import { getContentForAcademicPath, getSubject, type AcademicPath, type PathScoped } from '@/academic';
import { getPastPapers } from '@/data/past-questions';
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
  return getPastPapers(path).flatMap((paper) => {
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

/**
 * Today's mixed practice: questions from the lessons the student has finished; before any lesson is
 * done, the first lesson of their course; for paths without lessons, past-paper questions from
 * their subjects. Always the student's own path.
 */
export function dailyPractice(opts: { academicPath: AcademicPath; subjects: readonly string[]; doneLessonIds: readonly string[]; seed: string; size?: number }): PathQuestion[] {
  const { academicPath, subjects, doneLessonIds, seed, size = 10 } = opts;
  const mine = subjects.filter((id) => getSubject(id)?.academicPath === academicPath);
  const finished = getQuestions({ academicPath, subjects: mine.length ? mine : undefined, lessonIds: doneLessonIds, lessonsOnly: true, seed, limit: size });
  if (finished.length) return finished;
  const firstLesson = getCourses(academicPath).flatMap((c) => courseLessons(c).slice(0, 1))[0];
  if (firstLesson) return getQuestions({ academicPath, lessonIds: [firstLesson.id], lessonsOnly: true, seed, limit: size });
  const inSubjects = getQuestions({ academicPath, subjects: mine.length ? mine : undefined, seed, limit: size });
  return inSubjects.length ? inSubjects : getQuestions({ academicPath, seed, limit: size });
}
