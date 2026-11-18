import { courseStats, type Course, type Score } from '@/content';
import type { AcademicPath } from '@/academic';
import { getPaperSubjects, papersFor } from '@/data/past-questions';
import { addDays, dayKey } from '@/lib/progress';
import type { BadgeId } from '@/server/notifications';
import type { Mistake } from '@/store/mistakes';
import type { PaperResult } from '@/store/papers';
import type { DayLog, Progress } from '@/store/user';
import { colors, liftOnDark, subjects } from '@/theme';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface WeekDay {
  key: string;
  /** Bar height as a percentage of the tallest day. */
  pct: number;
  /** XP earned that day (0 for days still to come). */
  xp: number;
  tip: string;
  today?: boolean;
  future?: boolean;
}

/** Monday-to-Sunday XP for the current week; days after today are placeholders. */
export function weekActivity(daily: Record<string, DayLog>, now: Date = new Date()) {
  const today = dayKey(now);
  const todayIdx = (now.getDay() + 6) % 7;
  const xps = DAY_NAMES.map((_, i) => (i <= todayIdx ? daily[addDays(today, i - todayIdx)]?.xp ?? 0 : 0));
  const max = Math.max(...xps, 1);

  const days: WeekDay[] = DAY_NAMES.map((key, i) => {
    if (i > todayIdx) return { key, pct: 35, xp: 0, tip: `${key}: upcoming`, future: true };
    const xp = xps[i];
    const pct = Math.max(6, Math.round((xp / max) * 100));
    return i === todayIdx
      ? { key, pct, xp, today: true, tip: `${key} (Today): ${xp} XP` }
      : { key, pct, xp, tip: `${key}: ${xp} XP` };
  });

  const total = xps.reduce((a, b) => a + b, 0);
  return { total: `${total.toLocaleString('en-US')} XP`, days, initialTip: days[todayIdx].tip };
}

export interface MasteryRow {
  name: string;
  /** The subject, for its picture. */
  subjectId?: string;
  badge: string;
  weak: boolean;
  quiz: string;
  pct: number;
  fill: string;
  detailLeft: string;
  detailRight: string;
}

/** One row per subject of `path` the student has sat a past paper in, scored on their best attempts. */
export function masteryRows(path: AcademicPath, best: Record<string, PaperResult>, mistakes: Record<string, Mistake>): MasteryRow[] {
  const rows: MasteryRow[] = [];
  for (const subject of getPaperSubjects(path)) {
    const papers = papersFor(path, subject.id);
    const scores = papers.flatMap((p) => (best[p.id] ? [(best[p.id].correct / best[p.id].total) * 100] : []));
    if (!scores.length) continue;
    const pct = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const toFix = Object.values(mistakes).filter((m) => papers.some((p) => p.id === m.paperId)).length;
    const weak = pct < 50;
    rows.push({
      name: subject.name,
      subjectId: subject.id,
      badge: weak ? (toFix ? `${toFix} to fix` : 'Needs work') : pct >= 80 ? 'Excellent' : pct >= 60 ? 'Good' : 'Improving',
      weak,
      quiz: `${pct}% Practice papers`,
      pct,
      fill: subjects[subject.key].color,
      detailLeft: 'Papers attempted',
      detailRight: `${scores.length}/${papers.length} Papers`,
    });
  }
  return rows;
}

const BADGES: { id: BadgeId; icon: string; label: string; bg: string; fg: string; edge: string; target: number; value: (p: Progress) => number }[] = [
  { id: 'streak7', icon: 'local_fire_department', label: '7-Day Streak', bg: '#ffdf9a', fg: '#251a00', edge: '#d9a726', target: 7, value: (p: Progress) => p.longestStreak },
  { id: 'solved100', icon: 'hotel_class', label: '100 Solved', bg: '#fdc73a', fg: '#6f5400', edge: '#cf9b18', target: 100, value: (p: Progress) => p.questionsAnswered },
  { id: 'lesson1', icon: 'auto_stories', label: 'First Lesson', bg: '#dee0ff', fg: '#183ce6', edge: '#9fa8da', target: 1, value: (p: Progress) => p.lessonsDone },
  { id: 'quizmaster', icon: 'military_tech', label: 'Quiz Master', bg: '#efecff', fg: '#757688', edge: '#c5c5d9', target: 50, value: (p: Progress) => p.questionsCorrect },
];

/** The ids of the badges the student has earned. */
export const earnedBadgeIds = (p: Progress): BadgeId[] => BADGES.filter((b) => b.value(p) >= b.target).map((b) => b.id);

/** Earned badges first, each with progress towards its goal. */
export function badgeList(p: Progress) {
  return BADGES.map(({ value, target, ...b }) => {
    const earned = value(p) >= target;
    return {
      ...b,
      icon: earned ? b.icon : 'lock',
      bg: earned ? b.bg : colors['surface-container'],
      fg: earned ? b.fg : colors.outline,
      edge: earned ? b.edge : colors['outline-variant'],
      status: earned ? 'EARNED' : `${value(p)}/${target}`,
      statusColor: earned ? liftOnDark('#775a00') : colors['on-surface-variant'],
      locked: !earned,
    };
  }).sort((a, b) => Number(a.locked) - Number(b.locked));
}

/** A mastery row for a course, from the student's lesson quiz scores. Null until a lesson quiz is taken. */
export function courseMasteryRow(course: Course, doneIds: string[], scores: Record<string, Score>): MasteryRow | null {
  const stats = courseStats(course, doneIds, scores);
  if (stats.avg === null) return null;
  const weak = stats.avg < 50;
  return {
    name: `${course.subject} (${course.levelTag})`,
    subjectId: course.subjectId,
    badge: weak ? 'Needs work' : stats.avg >= 80 ? 'Excellent' : stats.avg >= 60 ? 'Good' : 'Improving',
    weak,
    quiz: `${stats.avg}% Lesson quizzes`,
    pct: stats.percent,
    fill: course.theme.accent,
    detailLeft: 'Lessons completed',
    detailRight: `${stats.done}/${stats.total} Lessons`,
  };
}

/**
 * How far along the student is in each subject of `path` (0 to 100) and which subjects are weak,
 * from their best past-paper scores, lesson quizzes and open mistakes. Feeds the study plan.
 */
export function subjectProgress(path: AcademicPath, best: Record<string, PaperResult>, mistakes: Record<string, Mistake>, course: Course | undefined, doneIds: string[], scores: Record<string, Score>) {
  const progress: Record<string, number> = {};
  const weak: string[] = [];
  for (const row of masteryRows(path, best, mistakes)) {
    const subject = getPaperSubjects(path).find((s) => s.name === row.name);
    if (!subject) continue;
    progress[subject.id] = row.pct;
    if (row.weak) weak.push(subject.id);
  }
  if (course) {
    const stats = courseStats(course, doneIds, scores);
    progress[course.subjectId] = Math.max(progress[course.subjectId] ?? 0, stats.percent);
    if (stats.avg !== null && stats.avg < 50 && !weak.includes(course.subjectId)) weak.push(course.subjectId);
  }
  return { progress, weak };
}
