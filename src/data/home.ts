import { pathInfo, type AcademicPath, type AcademicProfile } from '@/academic';
import type { TaskStatus } from '@/components/game/TaskRow';
import { courseLessons, courseStats, currentLesson, findLesson, lessonScoreKey, scorePct, type Course, type Score } from '@/content';
import { getPastPapers, getPaperSubject, type PastPaper } from '@/data/past-questions';
import type { PaperResult, PaperSession } from '@/store/papers';
import type { DayLog } from '@/store/user';

export const MISSION_QUESTIONS = 10;

/** Today's activity on one academic path: XP is the student's, questions and lessons are the path's. */
export function todayFor(day: DayLog | undefined, path: AcademicPath): DayLog | undefined {
  if (!day) return undefined;
  const own = day.paths?.[path];
  return { xp: day.xp, questions: own?.questions ?? 0, lessons: own?.lessons ?? 0 };
}

/**
 * Today's mission, scored from what the student has actually done today. Paths without lessons yet
 * have no lesson task: their mission is the questions and the streak.
 */
export function missionTasks(today: DayLog | undefined, activeToday: boolean, hasLessons: boolean): { id: string; title: string; status: TaskStatus }[] {
  const lessons = today?.lessons ?? 0;
  const questions = Math.min(today?.questions ?? 0, MISSION_QUESTIONS);
  return [
    ...(hasLessons ? [{ id: 'lesson', title: 'Complete 1 Lesson', status: (lessons >= 1 ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: 0, total: 1 }) as TaskStatus }] : []),
    {
      id: 'questions',
      title: `Answer ${MISSION_QUESTIONS} questions`,
      status: questions >= MISSION_QUESTIONS ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: questions, total: MISSION_QUESTIONS },
    },
    { id: 'streak', title: 'Keep streak alive', status: activeToday ? { kind: 'done', statusLabel: 'Saved' } : { kind: 'progress', current: 0, total: 1 } },
  ];
}

export type HomeHref = { pathname: '/lesson' | '/quiz' | '/learn'; params?: Record<string, string> };

export interface Resume {
  subjectLabel: string;
  icon: string;
  accent: string;
  tintBg: string;
  tintText: string;
  progress: number;
  title: string;
  subtitle: string;
  minutesLeft: number;
  /** Label of the card's button. */
  cta: string;
  href: HomeHref;
}

/** The "Resume Progress" card for a path that has a course: the lesson the student is up to. */
export function resumeFor(course: Course, doneIds: string[]): Resume {
  const stats = courseStats(course, doneIds, {});
  const next = currentLesson(course, doneIds);
  const ref = findLesson(course.academicPath, next?.id);
  const base = { subjectLabel: `${course.subject} · ${course.levelTag}`, icon: course.icon, accent: course.theme.accent, tintBg: '#e8ebff', tintText: course.theme.ink, progress: stats.percent };
  if (!ref) return { ...base, title: `${course.subject} complete`, subtitle: 'You finished every lesson. Revise with practice quizzes.', minutesLeft: 0, cta: 'Browse', href: { pathname: '/learn' } };
  return {
    ...base,
    title: ref.lesson.title,
    subtitle: `${ref.unit.title} · Lesson ${ref.number} of ${stats.total}`,
    minutesLeft: ref.lesson.minutes,
    cta: 'Continue',
    href: { pathname: '/lesson', params: { id: ref.lesson.id } },
  };
}

/** Papers the student studies: their subjects' papers, or every paper of the path when they have not picked any with papers. */
export function studentPapers(path: AcademicPath, subjectIds: readonly string[]): PastPaper[] {
  const all = getPastPapers(path);
  const mine = all.filter((p) => subjectIds.includes(p.subjectId));
  return mine.length ? mine : all;
}

/** The "Resume Progress" card for a path with no lessons yet: the paper in progress, or the next paper to try. */
export function resumeFromPapers(path: AcademicPath, subjectIds: readonly string[], sessions: Record<string, PaperSession>, best: Record<string, PaperResult>): Resume | null {
  const papers = studentPapers(path, subjectIds);
  const started = papers.filter((p) => sessions[p.id]).sort((a, b) => sessions[b.id].at - sessions[a.id].at)[0];
  const paper = started ?? papers.find((p) => p.free && !best[p.id]) ?? papers[0];
  if (!paper) return null;
  const subject = getPaperSubject(paper);
  const info = pathInfo(path);
  const answered = sessions[paper.id]?.answers.length ?? 0;
  return {
    subjectLabel: `${subject.name} · ${info.short}`,
    icon: subject.icon,
    accent: '#3D5AFE',
    tintBg: '#e8ebff',
    tintText: '#183ce6',
    progress: Math.round((answered / paper.questions.length) * 100),
    title: `${subject.name} ${paper.year} · Paper ${paper.paper}`,
    subtitle: `Past paper · ${paper.questions.length} questions`,
    minutesLeft: paper.durationMin,
    cta: started ? 'Continue' : 'Start',
    href: { pathname: '/quiz', params: { paper: paper.id } },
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
  href: HomeHref;
}

const REC_PALETTE = { bg: '#e8ebff', fg: '#183ce6' };

/**
 * Weak lessons to revisit first, then the next lesson, a past paper from the student's subjects, then
 * a mixed practice quiz. Everything comes from the student's own academic path.
 */
export function recommendationsFor(opts: {
  path: AcademicPath;
  course?: Course;
  doneIds: string[];
  scores: Record<string, Score>;
  subjectIds: readonly string[];
  best: Record<string, PaperResult>;
}): Recommendation[] {
  const { path, course, doneIds, scores, subjectIds, best } = opts;
  const palette = course ? { bg: '#e8ebff', fg: course.theme.ink } : REC_PALETTE;
  const weak = course
    ? courseLessons(course)
        .filter((l) => doneIds.includes(l.id) && (scorePct(scores[lessonScoreKey(l.id)]) ?? 100) < 70)
        .slice(0, 2)
        .map<Recommendation>((l) => ({ id: `review-${l.id}`, subject: 'Review', tag: 'Weak area', ...palette, xp: 0, title: l.title, minutes: l.minutes, href: { pathname: '/lesson', params: { id: l.id } } }))
    : [];
  const next = course ? currentLesson(course, doneIds) : undefined;
  const upNext: Recommendation[] = course && next ? [{ id: `next-${next.id}`, subject: course.subject, tag: 'Up next', ...palette, xp: next.xp, title: next.title, minutes: next.minutes, href: { pathname: '/lesson', params: { id: next.id } } }] : [];
  const papers = studentPapers(path, subjectIds)
    .filter((p) => p.free && !best[p.id])
    .slice(0, course ? 1 : 2)
    .map<Recommendation>((p) => ({
      id: `paper-${p.id}`,
      subject: getPaperSubject(p).name,
      tag: 'Past paper',
      ...palette,
      xp: p.questions.length * 10,
      title: `${p.year} · Paper ${p.paper}`,
      minutes: p.durationMin,
      href: { pathname: '/quiz', params: { paper: p.id } },
    }));
  const practice: Recommendation = { id: 'practice', subject: 'Practice', tag: 'Daily', ...palette, xp: 100, title: 'Mixed practice quiz', minutes: 8, href: { pathname: '/quiz' } };
  return [...weak, ...upNext, ...papers, practice];
}

/** Seconds until the next local midnight, when the day's challenge changes (it is chosen per day on the device). */
export function secondsUntilMidnight(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, Math.round((next.getTime() - now.getTime()) / 1000));
}

/** The daily challenge card, worded for the student's academic path. */
export function dailyChallengeFor(profile: AcademicProfile) {
  const info = pathInfo(profile.path);
  return {
    difficulty: 'Medium',
    title: '10 Questions · Mixed Practice',
    description: `${info.short} questions drawn from your subjects.`,
    xp: 100,
    streakBonus: 0,
  };
}
