import type { Subject } from '@/academic';
import { courseLessons, getCourses } from './index';

/** One line saying what BoshPlus has for a subject today, so the picker never promises content that is not there. */
export function describeSubjectContent(subject: Subject): string {
  const lessons = getCourses(subject.academicPath)
    .filter((c) => c.subjectId === subject.id)
    .reduce((sum, c) => sum + courseLessons(c).length, 0);
  // Practice questions and papers are written by the AI from the student's own syllabus, so every subject has them.
  const parts = [lessons ? `${lessons} lessons` : '', 'AI practice'].filter(Boolean);
  return parts.join(' · ');
}
