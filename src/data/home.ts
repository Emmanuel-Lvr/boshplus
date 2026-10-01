import type { TaskStatus } from '@/components/game/TaskRow';
import { courseLessons, courseStats, currentLesson, findLesson, lessonScoreKey, scorePct, type Course, type Score } from '@/content';
import type { DayLog } from '@/store/user';

export const MISSION_QUESTIONS = 10;

/** Today's mission, scored from what the student has actually done today. */
export function missionTasks(today: DayLog | undefined, activeToday: boolean): { id: string; title: string; status: TaskStatus }[] {
  const lessons = today?.lessons ?? 0;
  const questions = Math.min(today?.questions ?? 0, MISSION_QUESTIONS);
  return [
    { id: 'lesson', title: 'Complete 1 Lesson', status: lessons >= 1 ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: 0, total: 1 } },
    {
      id: 'questions',
      title: `Answer ${MISSION_QUESTIONS} questions`,
      status: questions >= MISSION_QUESTIONS ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: questions, total: MISSION_QUESTIONS },
    },
    { id: 'streak', title: 'Keep streak alive', status: activeToday ? { kind: 'done', statusLabel: 'Saved' } : { kind: 'progress', current: 0, total: 1 } },
  ];
}

export interface Resume {
  subjectLabel: string;
  accent: string;
  tintBg: string;
  tintText: string;
  progress: number;
  title: string;
  subtitle: string;
  minutesLeft: number;
  /** Lesson to open; absent when the whole course is finished. */
  lessonId?: string;
}

/** The "Resume Progress" card: the lesson the student is up to in the main course. */
export function resumeFor(course: Course, doneIds: string[]): Resume {
  const stats = courseStats(course, doneIds, {});
  const next = currentLesson(course, doneIds);
  const ref = findLesson(next?.id);
  const base = { subjectLabel: `${course.subject} · ${course.levelTag}`, accent: course.theme.accent, tintBg: '#e8ebff', tintText: course.theme.ink, progress: stats.percent };
  if (!ref) return { ...base, title: `${course.subject} complete`, subtitle: 'You finished every lesson. Revise with practice quizzes.', minutesLeft: 0 };
  return {
    ...base,
    title: ref.lesson.title,
    subtitle: `${ref.unit.title} · Lesson ${ref.number} of ${stats.total}`,
    minutesLeft: ref.lesson.minutes,
    lessonId: ref.lesson.id,
  };
}

export interface Recommendation {
  id: string;
  subject: string;
  tag: string;
  bg: string;
  fg: string;
  xp: number;
  title: string;
  minutes: number;
  href: { pathname: '/lesson' | '/quiz'; params?: Record<string, string> };
}

/** Weak lessons to revisit first, then the next lesson, then a mixed practice quiz. */
export function recommendationsFor(course: Course, doneIds: string[], scores: Record<string, Score>): Recommendation[] {
  const palette = { bg: '#e8ebff', fg: course.theme.ink };
  const weak = courseLessons(course)
    .filter((l) => doneIds.includes(l.id) && (scorePct(scores[lessonScoreKey(l.id)]) ?? 100) < 70)
    .slice(0, 2)
    .map<Recommendation>((l) => ({ id: `review-${l.id}`, subject: 'Review', tag: 'Weak area', ...palette, xp: 0, title: l.title, minutes: l.minutes, href: { pathname: '/lesson', params: { id: l.id } } }));
  const next = currentLesson(course, doneIds);
  const upNext: Recommendation[] = next ? [{ id: `next-${next.id}`, subject: course.subject, tag: 'Up next', ...palette, xp: next.xp, title: next.title, minutes: next.minutes, href: { pathname: '/lesson', params: { id: next.id } } }] : [];
  const practice: Recommendation = { id: 'practice', subject: 'Practice', tag: 'Daily', ...palette, xp: 100, title: 'Mixed practice quiz', minutes: 8, href: { pathname: '/quiz' } };
  return [...weak, ...upNext, practice];
}

export const dailyChallenge = {
  difficulty: 'Medium',
  title: '10 Questions · Mixed Practice',
  description: 'Maths questions drawn from the lessons you have finished.',
  xp: 100,
  streakBonus: 0,
  secondsLeft: 4 * 3600 + 32 * 60 + 12,
};
