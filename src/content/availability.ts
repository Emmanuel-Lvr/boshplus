import type { Subject } from '@/academic';
import { getPastPapers } from '@/data/past-questions';

import { courseLessons, getCourses } from './index';

/** One line saying what BoshPlus has for a subject today, so the picker never promises content that is not there. */
export function describeSubjectContent(subject: Subject): string {
  const lessons = getCourses(subject.academicPath)
    .filter((c) => c.subjectId === subject.id)
    .reduce((sum, c) => sum + courseLessons(c).length, 0);
  const papers = getPastPapers(subject.academicPath).filter((p) => p.subjectId === subject.id).length;
  const parts = [lessons ? `${lessons} lessons` : '', papers ? `${papers} past papers` : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Content coming soon';
}
