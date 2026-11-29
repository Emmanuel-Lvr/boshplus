import { phaseFor, type StudyPhase } from '@/academic/study-plan';
import { addDays } from './progress';
import { weekStart, type MinutesByDay } from './study-time';
import { dailyTarget } from './today';

/**
 * The exam-countdown plan: from today to the exam, week by week and day by day, what to study and for how long. Pure rules: the
 * screen and the Today card feed it the student's real data (src/lib/useExamPlan.ts) and show what comes out.
 *
 * It adapts in three ways. Weak or barely started subjects get more of the week (the same weighting as the profile's weekly plan).
 * A planned study day with no study in it is "missed", and today's plan makes it up with a short catch-up on that subject. And
 * the closer the exam, the longer and more practice-heavy the days get: lessons first, then mixed revision, then a sprint of
 * practice and past papers.
 */

export type PlanItemKind = 'lesson' | 'practice' | 'catchup' | 'review' | 'mistakes' | 'paper' | 'exam';

export interface PlanItem {
  kind: PlanItemKind;
  subjectId: string | null;
  /** The subject's name, or null for items that are not about one subject. */
  subject: string | null;
  /** For a lesson (or a catch-up on one): which lesson and its title. */
  lessonId?: string;
  title?: string;
  minutes: number;
}

/** `before`: a day of this week before the student started using BoshPlus, so neither studied nor missed. */
export type PlanDayState = 'done' | 'missed' | 'today' | 'upcoming' | 'exam' | 'before';

export interface PlanDay {
  date: string;
  state: PlanDayState;
  /** Minutes the plan asks for (0 on a rest or exam day), and minutes studied that day. */
  target: number;
  studied: number;
  items: PlanItem[];
}

export interface PlanWeek {
  /** Monday. */
  start: string;
  days: PlanDay[];
}

export interface ExamPlan {
  examDate: string;
  daysLeft: number;
  phase: StudyPhase;
  weeks: PlanWeek[];
  /** Today's day, or null on a day the plan does not cover. */
  today: PlanDay | null;
}

export interface PlanSubject {
  id: string;
  name: string;
  /** 0 to 100, from lesson quizzes and past papers. */
  progress: number;
  weak: boolean;
  /** The lessons not finished yet, in the order to take them. */
  lessons: { id: string; title: string; minutes: number }[];
}

export interface PlanInput {
  today: string;
  examDate: string | undefined;
  weeklyGoal: number;
  minutesByDay: MinutesByDay;
  subjects: readonly PlanSubject[];
  /** Review cards due today. */
  dueCards: number;
  /** Open mistakes. */
  mistakeCount: number;
  /** Whether past papers exist for the student's path. */
  hasPapers: boolean;
  /** The first day the student used the app; earlier days are not counted as missed. */
  startedOn?: string;
}

/** Most weeks shown: a plan for next year's exam is not a plan. */
export const MAX_WEEKS = 12;
export const REVIEW_MINUTES = 10;
export const CATCHUP_MINUTES = 15;
export const MIN_MAIN_MINUTES = 10;

const PHASE_FACTOR: Record<StudyPhase, number> = { foundation: 1, revision: 1.15, sprint: 1.3 };
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

const parse = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000);
}

const weight = (s: PlanSubject) => 1 + (100 - Math.min(100, Math.max(0, s.progress))) / 100 + (s.weak ? 1 : 0);

/** The subjects for Monday to Saturday of one week: weak ones get more days, no subject twice in a row where it can be helped. */
function rotationFor(subjects: readonly PlanSubject[], slots: number, weekIndex: number): PlanSubject[] {
  if (subjects.length === 0) return [];
  const chosen = [...subjects].sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id)).slice(0, slots);
  const sessions = new Map(chosen.map((s) => [s.id, 1]));
  // Spare days go to the subject with the highest weight per session so far.
  for (let spare = slots - chosen.length; spare > 0; spare -= 1) {
    const next = chosen.reduce((best, s) => (weight(s) / (sessions.get(s.id)! + 1) > weight(best) / (sessions.get(best.id)! + 1) ? s : best), chosen[0]);
    sessions.set(next.id, sessions.get(next.id)! + 1);
  }
  const left = new Map(sessions);
  const order: PlanSubject[] = [];
  while ([...left.values()].some((n) => n > 0)) {
    for (const s of chosen) {
      if ((left.get(s.id) ?? 0) > 0) {
        order.push(s);
        left.set(s.id, left.get(s.id)! - 1);
      }
    }
  }
  // Each week starts the round at a different subject.
  const shift = weekIndex % order.length;
  return [...order.slice(shift), ...order.slice(0, shift)];
}

export function buildExamPlan(input: PlanInput): ExamPlan | null {
  const { today, examDate, weeklyGoal, minutesByDay, subjects, dueCards, mistakeCount, hasPapers, startedOn } = input;
  if (!examDate) return null;
  const daysLeft = daysBetween(today, examDate);
  if (daysLeft < 0) return null;
  const phase = phaseFor(daysLeft > 0 ? daysLeft : null);

  const budget = round5(dailyTarget(weeklyGoal) * PHASE_FACTOR[phase]);
  const light = Math.max(15, round5(budget * 0.6));

  // Lessons are handed out one by one from today on; the days already gone use a copy, so they do not use any up.
  const queues = new Map(subjects.map((s) => [s.id, [...s.lessons]]));
  const peek = new Map(subjects.map((s) => [s.id, [...s.lessons]]));

  const firstMonday = weekStart(today);
  const lastMonday = weekStart(examDate);
  const weekCount = Math.min(MAX_WEEKS, Math.floor(daysBetween(firstMonday, lastMonday) / 7) + 1);

  const studyItems = (subject: PlanSubject | undefined, date: string, mode: 'today' | 'future' | 'past', dayBudget: number): PlanItem[] => {
    const dueToday = mode === 'today' && dueCards > 0;
    const review = dueToday ? Math.min(20, Math.max(REVIEW_MINUTES, 5 + Math.ceil(dueCards / 2))) : REVIEW_MINUTES;
    const main = Math.max(MIN_MAIN_MINUTES, dayBudget - review);

    const sprint = daysBetween(date, examDate) <= 60;
    const queue = mode === 'past' ? peek.get(subject?.id ?? '') : queues.get(subject?.id ?? '');
    const lesson = subject && queue && queue.length > 0 && (!sprint || subject.weak) ? (mode === 'past' ? queue[0] : queue.shift()) : undefined;
    const mainItem: PlanItem = lesson
      ? { kind: 'lesson', subjectId: subject!.id, subject: subject!.name, lessonId: lesson.id, title: lesson.title, minutes: Math.max(MIN_MAIN_MINUTES, Math.min(main, lesson.minutes + 5)) }
      : { kind: 'practice', subjectId: subject?.id ?? null, subject: subject?.name ?? null, minutes: main };
    // Today's review comes first when cards are waiting; otherwise the lesson leads and review rounds the day off.
    const reviewItem: PlanItem = { kind: 'review', subjectId: null, subject: null, minutes: review };
    return dueToday ? [reviewItem, mainItem] : [mainItem, reviewItem];
  };

  const weeks: PlanWeek[] = [];
  let missedSubject: PlanSubject | undefined;
  for (let w = 0; w < weekCount; w += 1) {
    const start = addDays(firstMonday, w * 7);
    const sprintWeek = daysBetween(start, examDate) <= 60;
    const rotation = rotationFor(subjects, 6, w);
    const days: PlanDay[] = [];
    for (let i = 0; i < 7; i += 1) {
      const date = addDays(start, i);
      if (date > examDate) break;
      const studied = minutesByDay[date] ?? 0;
      const base = { date, studied };

      if (date === examDate) {
        days.push({ ...base, state: 'exam', target: 0, items: [{ kind: 'exam', subjectId: null, subject: null, minutes: 0 }] });
        continue;
      }
      const mode: 'today' | 'future' | 'past' = date === today ? 'today' : date > today ? 'future' : 'past';
      const eve = daysBetween(date, examDate) === 1;
      let items: PlanItem[];
      if (eve) {
        // The day before: no new material, one last look.
        items = [{ kind: 'review', subjectId: null, subject: null, minutes: 15 }];
      } else if (i === 6) {
        items =
          mistakeCount > 0
            ? [{ kind: 'mistakes', subjectId: null, subject: null, minutes: Math.max(10, light - REVIEW_MINUTES) }, { kind: 'review', subjectId: null, subject: null, minutes: REVIEW_MINUTES }]
            : [{ kind: 'review', subjectId: null, subject: null, minutes: light }];
      } else if (i === 5 && sprintWeek && hasPapers && rotation.length > 0) {
        // In the sprint the Saturday is a full past paper, in the subject that needs it most.
        const subject = [...rotation].sort((a, b) => weight(b) - weight(a))[0];
        items = [{ kind: 'paper', subjectId: subject.id, subject: subject.name, minutes: Math.min(90, round5(budget * 1.5)) }];
      } else {
        items = studyItems(rotation[i], date, mode, budget);
      }

      const beforeStart = mode === 'past' && studied === 0 && !!startedOn && date < startedOn;
      const state: PlanDayState = mode === 'today' ? 'today' : mode === 'future' ? 'upcoming' : studied > 0 ? 'done' : beforeStart ? 'before' : 'missed';
      const plannedStudy = items[0] && ['lesson', 'practice'].includes(items[0].kind);
      // A planned study day with nothing in it is remembered, so today can make it up (not a day before the student started).
      if (mode === 'past' && studied === 0 && plannedStudy && !beforeStart) missedSubject = subjects.find((s) => s.id === items[0].subjectId) ?? missedSubject;
      if (mode === 'today' && missedSubject && plannedStudy && items[0].subjectId !== missedSubject.id && !eve) {
        items = [...items, { kind: 'catchup', subjectId: missedSubject.id, subject: missedSubject.name, minutes: CATCHUP_MINUTES }];
      }
      days.push({ ...base, state, target: items.reduce((n, item) => n + item.minutes, 0), items });
    }
    weeks.push({ start, days });
  }

  return { examDate, daysLeft, phase, weeks, today: weeks.flatMap((w) => w.days).find((d) => d.date === today) ?? null };
}

/** The items of a day with the ones the day's study so far has covered marked done, in order: studied minutes fill the list top down. */
export function itemsWithProgress(day: PlanDay): (PlanItem & { done: boolean })[] {
  let covered = day.studied;
  return day.items.map((item) => {
    const done = item.minutes > 0 && covered >= item.minutes;
    if (done) covered -= item.minutes;
    return { ...item, done };
  });
}

/** What to do next today: the first item not yet covered, or null when the day's plan is done (or there is none). */
export function nextItem(day: PlanDay | null): PlanItem | null {
  if (!day || day.state === 'exam') return null;
  const index = itemsWithProgress(day).findIndex((item) => !item.done && item.minutes > 0);
  return index === -1 ? null : day.items[index];
}
