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
        const score = scores[lessonScoreKey(lesson.id)];
        const stars = starsFor(score);
        items.push({
          // A quiz that scored under three stars offers a replay, so the student can see where to improve.
          node: { kind: 'done', title: lesson.title, size: 68, dx, caption: doneCaption(score, lesson.xp), maxWidth: 150, titleSize: 12, stars, replay: scorePct(score) !== null && stars < 3 },
          action: { type: 'lesson', lessonId: lesson.id },
        });
      } else if (state === 'current') {
        // The lesson the student is up to sits in the middle of the path, so its Start card can sit under it.
        items.push({
          node: { kind: 'current', title: lesson.title, dx: 0, number: position + 1, minutes: lesson.minutes, xp: lesson.xp },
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

/**
 * One step of the Learn tab's quest path, in the order it is walked. `number` is the lesson's place in the whole course.
 * The chest sits right after the lesson the student is up to and stands for that lesson's own XP: it is not an extra reward.
 */
export type QuestStep =
  | { kind: 'done'; lessonId: string; number: number; title: string; xp: number }
  | { kind: 'now'; lessonId: string; number: number; title: string; xp: number; minutes: number; questions: number }
  | { kind: 'chest'; number: number; xp: number }
  | { kind: 'locked'; lessonId: string; number: number; title: string; message: string }
  | { kind: 'test'; unitId: string; unitNumber: number; unitTitle: string; lessons: number; questions: number; state: 'locked' | 'open' | 'passed'; message: string };

/** The quest path for one unit, or for the whole course when `unitId` is "all". Mirrors `buildPath`, one unit test per unit shown. */
export function questSteps(course: Course, unitId: string, doneIds: string[], scores: Record<string, Score>): QuestStep[] {
  const states = lessonStates(course, doneIds);
  const lessons = courseLessons(course);
  const steps: QuestStep[] = [];
  for (const [ui, unit] of course.units.entries()) {
    if (unitId !== 'all' && unitId !== unit.id) continue;
    for (const lesson of unit.lessons) {
      const position = lessons.findIndex((l) => l.id === lesson.id);
      const number = position + 1;
      const state = states[lesson.id];
      if (state === 'done') steps.push({ kind: 'done', lessonId: lesson.id, number, title: lesson.title, xp: lesson.xp });
      else if (state === 'current') {
        steps.push({ kind: 'now', lessonId: lesson.id, number, title: lesson.title, xp: lesson.xp, minutes: lesson.minutes, questions: lesson.questions.length });
        steps.push({ kind: 'chest', number, xp: lesson.xp });
      } else {
        const prev = position > 0 ? lessons[position - 1] : undefined;
        steps.push({ kind: 'locked', lessonId: lesson.id, number, title: lesson.title, message: prev ? `Finish "${prev.title}" first to unlock this lesson.` : 'Locked' });
      }
    }
    const complete = unitComplete(unit, doneIds);
    steps.push({
      kind: 'test',
      unitId: unit.id,
      unitNumber: ui + 1,
      unitTitle: unit.title,
      lessons: unit.lessons.length,
      questions: unitTestQuestions(unit).length,
      state: scores[unitScoreKey(unit.id)] ? 'passed' : complete ? 'open' : 'locked',
      message: `Finish all ${unit.lessons.length} lessons in ${unit.title} to unlock the unit test.`,
    });
  }
  return steps;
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
  /** The lesson to offer ("Go to Lesson 6"), or null when there is none to go to. `next` describes it ("Next: Lesson 6, Surds · 7 min"). */
  goTo: { label: string; lessonId: string; next?: string } | null;
}

export function lockedPrompt(
  message: string,
  current: { id: string; number: number; title?: string; minutes?: number } | null | undefined,
): LockedPrompt {
  return {
    title: 'Not unlocked yet',
    message,
    goTo: current
      ? {
          label: `Go to Lesson ${current.number}`,
          lessonId: current.id,
          next: current.title ? `Next: Lesson ${current.number}, ${current.title}${current.minutes ? ` · ${current.minutes} min` : ''}` : undefined,
        }
      : null,
  };
}

/** One line of the unit picker: how far the student is through a unit, and whether it is open yet. */
export interface UnitRow {
  id: string;
  number: number;
  title: string;
  /** done = every lesson finished; current = holds the lesson the student is up to; locked = its first lesson is still locked. */
  state: 'done' | 'current' | 'locked' | 'open';
  done: number;
  total: number;
  /** The line under the title. */
  note: string;
}

export function unitRows(course: Course, doneIds: string[]): UnitRow[] {
  const states = lessonStates(course, doneIds);
  return course.units.map((unit, i) => {
    const done = unit.lessons.filter((l) => doneIds.includes(l.id)).length;
    const total = unit.lessons.length;
    const state: UnitRow['state'] = unitComplete(unit, doneIds)
      ? 'done'
      : unit.lessons.some((l) => states[l.id] === 'current')
        ? 'current'
        : unit.lessons.every((l) => states[l.id] === 'locked')
          ? 'locked'
          : 'open';
    const prev = course.units[i - 1];
    const note = state === 'locked' && prev ? `Opens after ${prev.title}` : `${done} of ${total} lessons · ${unit.blurb}`;
    return { id: unit.id, number: i + 1, title: unit.title, state, done, total, note };
  });
}
