import { courseLessons, lessonScoreKey, scorePct, type Course, type Score } from '@/content';
import type { Mistake } from '@/store/mistakes';

/** A lesson quiz below this score marks the lesson as one to come back to. */
export const WEAK_BELOW = 70;

/**
 * Lessons the student should see more of: ones they scored poorly on, and ones with an AI-written question they still get
 * wrong (the bank key a mistake is saved under ends with the lesson it came from).
 */
export function weakLessonIds(course: Course, scores: Record<string, Score>, mistakes: Record<string, Mistake>): Set<string> {
  const weak = new Set<string>();
  const open = Object.values(mistakes).map((m) => m.paperId);
  for (const lesson of courseLessons(course)) {
    const pct = scorePct(scores[lessonScoreKey(lesson.id)]);
    if (pct !== null && pct < WEAK_BELOW) weak.add(lesson.id);
    else if (open.some((id) => id.endsWith(`|lesson:${lesson.id}`))) weak.add(lesson.id);
  }
  return weak;
}
