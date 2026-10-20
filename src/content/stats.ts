import { ACADEMIC_PATHS } from '@/academic/types';

import { courseLessons, getCourses } from './index';

/** What the app teaches, in numbers: shown on the website's stats card (scripts/website/content-stats.mjs). */
export function contentStats() {
  const courses = ACADEMIC_PATHS.flatMap((path) => getCourses(path));
  return {
    courses: courses.length,
    // By name: O Level and A Level Biology are two courses but one subject.
    subjects: new Set(courses.map((c) => c.subject)).size,
    units: courses.reduce((n, c) => n + c.units.length, 0),
    lessons: courses.reduce((n, c) => n + courseLessons(c).length, 0),
    /** "GCE O-Level" → "O Level", in the order the courses first use them. */
    levels: [...new Set(courses.map((c) => c.levelTag.replace(/^GCE\s+/, '').replace('-', ' ')))],
  };
}
