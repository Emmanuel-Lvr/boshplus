import type { PathNodeData } from '@/components/game/PathNode';
import { courseLessons, currentLesson, lessonScoreKey, lessonStates, scorePct, starsFor, unitComplete, unitScoreKey, type Course, type Score } from '@/content';

/** Horizontal wiggle (px from centre) so the path winds instead of running straight down. */
const DX = [0, 56, -56, 40, -48, 52];

export interface PathItem {
  node: PathNodeData;
  /** What tapping this node does. */
  action: { type: 'lesson'; lessonId: string } | { type: 'unit-test'; unitId: string } | { type: 'locked'; message: string };
}

/** Builds the winding path for one unit, or for the whole course when `unitId` is "all". */
export function buildPath(course: Course, unitId: string, doneIds: string[], scores: Record<string, Score>): PathItem[] {
  const states = lessonStates(course, doneIds);
  const lessons = courseLessons(course);
  const items: PathItem[] = [];
  let n = 0;

  for (const [ui, unit] of course.units.entries()) {
    const show = unitId === 'all' || unitId === unit.id;
    for (const lesson of unit.lessons) {
      const position = lessons.findIndex((l) => l.id === lesson.id);
      if (!show) continue;
      const state = states[lesson.id];
      const dx = DX[n++ % DX.length];
      const prev = position > 0 ? lessons[position - 1] : undefined;
      if (state === 'done') {
        items.push({
          node: { kind: 'done', title: lesson.title, size: 68, dx, xp: lesson.xp, maxWidth: 150, titleSize: 12, stars: starsFor(scores[lessonScoreKey(lesson.id)]) },
          action: { type: 'lesson', lessonId: lesson.id },
        });
      } else if (state === 'current') {
        items.push({
          node: { kind: 'current', title: lesson.title, subtitle: unit.title, dx, progressLabel: `Lesson ${position + 1}/${lessons.length} • ${unit.short}` },
          action: { type: 'lesson', lessonId: lesson.id },
        });
      } else {
        items.push({
          node: { kind: 'locked', title: lesson.title, dx, note: prev ? `Finish "${prev.title}" to unlock` : undefined, opacity: 0.8 },
          action: { type: 'locked', message: prev ? `Finish "${prev.title}" first to unlock this lesson.` : 'Locked' },
        });
      }
    }
    if (show) {
      const complete = unitComplete(unit, doneIds);
      const score = scores[unitScoreKey(unit.id)];
      items.push({
        node: { kind: 'milestone', title: `${unit.short} Unit Test`, tag: `Unit ${ui + 1} Milestone`, state: score ? 'passed' : complete ? 'open' : 'locked' },
        action: complete ? { type: 'unit-test', unitId: unit.id } : { type: 'locked', message: `Finish all ${unit.lessons.length} lessons in ${unit.title} to unlock the unit test.` },
      });
    }
  }
  return items;
}

/** The unit the student is currently working through. */
export function currentUnitId(course: Course, doneIds: string[]): string {
  const lesson = currentLesson(course, doneIds);
  return course.units.find((u) => u.lessons.some((l) => l.id === lesson?.id))?.id ?? course.units[course.units.length - 1].id;
}

export { scorePct };
