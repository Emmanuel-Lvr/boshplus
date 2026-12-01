import type { PathNodeData } from '@/components/game/PathNode';
import { courseLessons, currentLesson, lessonScoreKey, lessonStates, scorePct, starsFor, unitComplete, unitScoreKey, unitTestQuestions, type Course, type Lesson, type Score, type Unit } from '@/content';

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
      } else if (state === 'open') {
        // A lesson added behind the student: readable now, never in their way.
        items.push({
          node: { kind: 'locked', title: lesson.title, dx, note: 'Catch-up lesson', opacity: 1 },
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
  /** A lesson added behind the student (in a unit they had already passed): open to read, never in their way. */
  | { kind: 'open'; lessonId: string; number: number; title: string; xp: number; minutes: number }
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
      else if (state === 'open') steps.push({ kind: 'open', lessonId: lesson.id, number, title: lesson.title, xp: lesson.xp, minutes: lesson.minutes });
      else if (state === 'current') {
        steps.push({ kind: 'now', lessonId: lesson.id, number, title: lesson.title, xp: lesson.xp, minutes: lesson.minutes, questions: lesson.questions.length });
        steps.push({ kind: 'chest', number, xp: lesson.xp });
      } else {
        const prev = position > 0 ? lessons[position - 1] : undefined;
        steps.push({ kind: 'locked', lessonId: lesson.id, number, title: lesson.title, message: prev ? `Lessons open one at a time. Finish "${prev.title}" first to unlock this one.` : 'Locked' });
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
  return course.units.find((u) => u.lessons.some((l) => l.id === lesson?.id))?.id ?? course.units[course.units.length - 1]?.id ?? 'all';
}

/* ------------------------------------------------------------------ what to do next */

/** Days since the student last studied anything (any screen counts), or null for a student who has not started. */
export function daysAway(lastActive: string | null | undefined, today: string): number | null {
  if (!lastActive || !/^\d{4}-\d{2}-\d{2}$/.test(lastActive)) return null;
  const ms = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastActive}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 86_400_000)) : null;
}

/** Away this many days or more, Learn welcomes the student back instead of carrying on as if nothing happened. */
export const AWAY_DAYS = 3;

/**
 * The one thing Learn suggests, and why, in plain words:
 *   - test: every lesson of a unit is done and its test is not passed yet (a unit just finished, or one left behind).
 *   - lesson: the lesson the student is up to; `why` says whether they are starting, carrying on, back after a break,
 *     or starting a new unit.
 *   - catchup: everything else is done, but a lesson was added to a unit they had passed.
 *   - done: the whole course is finished.
 * Everything comes from the course, the finished lessons and the scores on this phone.
 */
export type NextStep =
  | { kind: 'lesson'; why: 'start' | 'continue' | 'welcome-back' | 'new-unit'; lesson: Lesson; unit: Unit; unitNumber: number; numberInUnit: number }
  | { kind: 'test'; why: 'unit-finished'; unit: Unit; unitNumber: number; questions: number }
  | { kind: 'catchup'; lesson: Lesson; unit: Unit; unitNumber: number; numberInUnit: number }
  | { kind: 'done' };

export function nextStep(course: Course, doneIds: readonly string[], scores: Record<string, Score>, away: number | null): NextStep {
  const where = (lessonId: string) => {
    const ui = course.units.findIndex((u) => u.lessons.some((l) => l.id === lessonId));
    const unit = course.units[ui];
    return { unit, unitNumber: ui + 1, numberInUnit: unit.lessons.findIndex((l) => l.id === lessonId) + 1 };
  };
  const lesson = currentLesson(course, doneIds);
  // The unit just finished, while its test is waiting: right after its last lesson (before the next unit is begun, or at the
  // end of the course). Once the student has moved on, the test stays on the path and is not pressed on them again.
  const currentUi = lesson ? course.units.findIndex((u) => u.lessons.some((l) => l.id === lesson.id)) : course.units.length;
  const begunNext = currentUi < course.units.length && course.units[currentUi].lessons.some((l) => doneIds.includes(l.id));
  const finished = course.units[currentUi - 1];
  if (finished && !begunNext && unitComplete(finished, doneIds) && !scores[unitScoreKey(finished.id)] && unitTestQuestions(finished).length > 0) {
    return { kind: 'test', why: 'unit-finished', unit: finished, unitNumber: currentUi, questions: unitTestQuestions(finished).length };
  }
  const all = courseLessons(course);
  const furthest = all.reduce((last, l, i) => (doneIds.includes(l.id) ? i : last), -1);
  // Everything after the student's furthest lesson is done: what is left was added behind them.
  if (lesson && all.findIndex((l) => l.id === lesson.id) < furthest) return { kind: 'catchup', lesson, ...where(lesson.id) };
  if (lesson) {
    const at = where(lesson.id);
    const started = furthest >= 0;
    const why = !started ? 'start' : away !== null && away >= AWAY_DAYS ? 'welcome-back' : at.numberInUnit === 1 ? 'new-unit' : 'continue';
    return { kind: 'lesson', why, lesson, ...at };
  }
  return { kind: 'done' };
}

/** A short, optional review: never needed for progress, never counted against the student for skipping it. */
export type ReviewItem =
  | { kind: 'retry'; lessonId: string; title: string; correct: number; total: number }
  | { kind: 'mistakes'; count: number }
  | { kind: 'cards'; count: number };

/** Lesson quizzes below this share right are offered again. */
export const RETRY_BELOW = 0.7;

/**
 * At most three review ideas, most useful first: flashcards due today, questions answered wrongly in this subject, then the
 * finished lesson whose quiz went worst (only when it went under 70%).
 */
export function reviewSuggestions(course: Course, doneIds: readonly string[], scores: Record<string, Score>, counts: { mistakes: number; dueCards: number }): ReviewItem[] {
  const out: ReviewItem[] = [];
  if (counts.dueCards > 0) out.push({ kind: 'cards', count: counts.dueCards });
  if (counts.mistakes > 0) out.push({ kind: 'mistakes', count: counts.mistakes });
  const weakest = courseLessons(course)
    .filter((l) => doneIds.includes(l.id))
    .map((l) => ({ l, s: scores[lessonScoreKey(l.id)] }))
    .filter((x): x is { l: Lesson; s: Score } => !!x.s && x.s.total > 0 && x.s.correct / x.s.total < RETRY_BELOW)
    .sort((a, b) => a.s.correct / a.s.total - b.s.correct / b.s.total || a.l.title.localeCompare(b.l.title))[0];
  if (weakest) out.push({ kind: 'retry', lessonId: weakest.l.id, title: weakest.l.title, correct: weakest.s.correct, total: weakest.s.total });
  return out;
}

/* ------------------------------------------------------------------ a weekly goal */

/** The weekly lesson goals a student can pick: small on purpose. */
export const WEEKLY_GOALS = [1, 3, 5] as const;

/**
 * Lessons finished on this path from Monday to today, from the daily log every finished lesson writes (the same log that is
 * merged between phones, so two phones add up).
 */
export function lessonsThisWeek(daily: Record<string, { lessons?: number; paths?: Partial<Record<string, { lessons?: number }>> }>, path: string, today: string, monday: string): number {
  let n = 0;
  for (const [day, log] of Object.entries(daily)) {
    if (day < monday || day > today) continue;
    const own = log.paths?.[path]?.lessons;
    n += typeof own === 'number' && own > 0 ? own : 0;
  }
  return n;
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

/* ------------------------------------------------------------------ inside a lesson */

/** A part of a lesson with a name: where "what you will learn" comes from, and where "pick up where you stopped" points. */
export interface LessonSection {
  /** Index of the block that starts it. */
  block: number;
  title: string;
}

/**
 * The named parts of a lesson, in order: its headings, and the titles of its formula boxes, lists and tables. Worked
 * examples and repeated names are left out, so the list reads as what the lesson teaches.
 */
export function lessonSections(lesson: Pick<Lesson, 'blocks'>): LessonSection[] {
  const out: LessonSection[] = [];
  const seen = new Set<string>();
  lesson.blocks.forEach((b, block) => {
    const title = b.type === 'heading' ? b.text : b.type === 'formula' || b.type === 'list' || b.type === 'table' ? b.title : null;
    const name = title?.trim();
    if (!name || /example/i.test(name)) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ block, title: name });
  });
  return out;
}

/** Lessons finished on this path on each day from Monday (7 numbers, Monday first), from the daily log. */
export function lessonsByDay(daily: Record<string, { paths?: Partial<Record<string, { lessons?: number }>> }>, path: string, monday: string, addDaysFn: (day: string, n: number) => string): number[] {
  return Array.from({ length: 7 }, (_, i) => {
    const n = daily[addDaysFn(monday, i)]?.paths?.[path]?.lessons;
    return typeof n === 'number' && n > 0 ? n : 0;
  });
}

/* ------------------------------------------------------------------ unit finished, short on time, finish by */

/** Whether finishing `lessonId` completes its unit: the unit holds it and every other lesson in it is already done. */
export function finishesUnit(unit: Pick<Unit, 'lessons'>, lessonsDone: readonly string[], lessonId: string): boolean {
  if (!unit.lessons.some((l) => l.id === lessonId)) return false;
  return unit.lessons.every((l) => l.id === lessonId || lessonsDone.includes(l.id));
}

/** A finished unit in numbers: its lessons, the stars earned out of three a lesson, and the XP its lessons gave. */
export function unitSummary(unit: Pick<Unit, 'lessons'>, scores: Record<string, Score>): { lessons: number; stars: number; maxStars: number; xp: number } {
  const stars = unit.lessons.reduce((n, l) => {
    const s = scores[lessonScoreKey(l.id)];
    return n + (s ? starsFor(s) : 1);
  }, 0);
  return { lessons: unit.lessons.length, stars, maxStars: unit.lessons.length * 3, xp: unit.lessons.reduce((n, l) => n + (l.xp ?? 0), 0) };
}

/** Minutes for a short session of cards or questions, at about 30 seconds each (never less than a minute). */
export const quickMinutes = (count: number) => Math.max(1, Math.ceil(count * 0.5));

export interface FinishPlan {
  /** Whole weeks to finish the lessons left at this pace. */
  weeks: number;
  /** The day the course would be finished (`YYYY-MM-DD`). */
  finish: string;
  /** Days from today to the exam, and from the finish to the exam (negative when the finish is after it). */
  daysToExam: number;
  spareDays: number;
  /** Too little time left for review before the exam, with the next goal up and when it would finish (null at the top goal). */
  tight: boolean;
  faster: { goal: number; finish: string } | null;
}

/** Less than this between finishing and the exam counts as a tight pace. */
export const TIGHT_DAYS = 42;

/**
 * When the student would finish the course at their weekly goal, and how that sits against the exam: a plan, never a
 * deadline (missing a week just moves the date). Null without a goal, an exam date still ahead, or lessons left.
 */
export function finishPlan(lessonsLeft: number, goal: number, today: string, examDate: string | undefined, addDaysFn: (day: string, n: number) => string): FinishPlan | null {
  if (!goal || lessonsLeft <= 0 || !examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  const daysToExam = daysBetween(today, examDate);
  if (!(daysToExam > 0)) return null;
  const at = (g: number) => {
    const weeks = Math.ceil(lessonsLeft / g);
    return { weeks, finish: addDaysFn(today, weeks * 7) };
  };
  const { weeks, finish } = at(goal);
  const spareDays = daysBetween(finish, examDate);
  const tight = spareDays < TIGHT_DAYS;
  const next = WEEKLY_GOALS.find((g) => g > goal);
  return { weeks, finish, daysToExam, spareDays, tight, faster: tight && next ? { goal: next, finish: at(next).finish } : null };
}
