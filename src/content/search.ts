import { getSubjectsForAcademicPath, type AcademicPath, type Subject } from '@/academic';
import { matchesSearch } from '@/data/library';
import { getPastPapers, type PastPaper } from '@/data/past-questions';

import { findLesson, getCourses, courseLessons, type LessonRef } from './index';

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
