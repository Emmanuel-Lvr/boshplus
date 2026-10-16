import type { PathNodeData } from '@/components/game/PathNode';
import { courseLessons, currentLesson, lessonScoreKey, lessonStates, scorePct, starsFor, unitComplete, unitScoreKey, unitTestQuestions, type Course, type Score, type Unit } from '@/content';

/** Horizontal wiggle (px from centre) so the path winds instead of running straight down. */
const DX = [0, 56, -56, 40, -48, 52];

/**
 * The small line under a finished lesson. It says how the quiz went when there was one (a perfect score, 90% or
 * more, a pass), and otherwise that the lesson's XP was claimed.
 */
export function doneCaption(score: Score | undefined, xp: number): string {
  const pct = scorePct(score);
  if (pct === null) return `+${xp} XP claimed`;
  if (pct === 100) return 'Perfect';
  if (pct >= 90) return 'Mastered';
  if (pct >= 60) return 'Solid work';
  return 'Passed';
}

/** How much of one unit is finished, 0 to 100. */
export function unitPercent(unit: Unit, doneIds: string[]): number {
  return unit.lessons.length ? Math.round((unit.lessons.filter((l) => doneIds.includes(l.id)).length / unit.lessons.length) * 100) : 0;
}

/** The most XP a unit test can pay: every question is worth its own XP. */
export const unitTestXp = (unit: Unit): number => unitTestQuestions(unit).reduce((sum, q) => sum + q.xp, 0);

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
          node: { kind: 'done', title: lesson.title, size: 68, dx, caption: doneCaption(scores[lessonScoreKey(lesson.id)], lesson.xp), maxWidth: 150, titleSize: 12, stars: starsFor(scores[lessonScoreKey(lesson.id)]) },
          action: { type: 'lesson', lessonId: lesson.id },
        });
      } else if (state === 'current') {
        items.push({
          node: {
            kind: 'current',
            title: lesson.title,
            subtitle: unit.title,
            dx,
            progressLabel: `Lesson ${position + 1} of ${lessons.length}`,
            questLabel: `Current quest · ${unitPercent(unit, doneIds)}%`,
            bubble: `Let's tackle ${lesson.title} today!`,
          },
          action: { type: 'lesson', lessonId: lesson.id },
        });
      } else {
        items.push({
          node: { kind: 'locked', title: lesson.title, dx, note: position > 0 ? `Finish Lesson ${position} first` : undefined, opacity: 0.85 },
          action: { type: 'locked', message: prev ? `Finish "${prev.title}" first to unlock this lesson.` : 'Locked' },
        });
      }
    }
    if (show) {
      const complete = unitComplete(unit, doneIds);
      const score = scores[unitScoreKey(unit.id)];
      items.push({
        node: { kind: 'milestone', title: `${unit.short} Unit Test`, tag: `Unit ${ui + 1} Milestone`, loot: `Big loot: up to ${unitTestXp(unit)} XP`, state: score ? 'passed' : complete ? 'open' : 'locked' },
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

/** What tapping a locked step says: why it is locked and, when the student has a lesson they are up to, a button that goes to it. */
export interface LockedPrompt {
  title: string;
  message: string;
  /** The lesson to offer ("Go to Lesson 6"), or null when there is none to go to. */
  goTo: { label: string; lessonId: string } | null;
}

export function lockedPrompt(message: string, current: { id: string; number: number } | null | undefined): LockedPrompt {
  return {
    title: 'Not unlocked yet',
    message,
    goTo: current ? { label: `Go to Lesson ${current.number}`, lessonId: current.id } : null,
  };
}
