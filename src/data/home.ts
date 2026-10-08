import { daysUntil, pathInfo, type AcademicPath, type AcademicProfile } from '@/academic';
import type { TaskStatus } from '@/components/game/TaskRow';
import { courseLessons, courseStats, currentLesson, findLesson, lessonScoreKey, scorePct, type Course, type Score } from '@/content';
import { DAILY_ROUND } from '@/content/questions';
import { getPastPapers, getPaperSubject, type PastPaper } from '@/data/past-questions';
import type { PaperResult, PaperSession } from '@/store/papers';
import type { DayLog } from '@/store/user';

/** The questions quest when a student has no daily goal of their own to follow. */
export const MISSION_QUESTIONS = 10;

/** Today's activity on one academic path: XP is the student's, questions and lessons are the path's. */
export function todayFor(day: DayLog | undefined, path: AcademicPath): DayLog | undefined {
  if (!day) return undefined;
  const own = day.paths?.[path];
  return { xp: day.xp, questions: own?.questions ?? 0, lessons: own?.lessons ?? 0 };
}

export interface MissionTask {
  id: 'lesson' | 'questions' | 'streak';
  /** Material Symbols name for the quest's icon tile. */
  icon: string;
  title: string;
  /** A second line: what the task is, how far along it is, or what finishing it did. */
  detail: string;
  /** The streak quest is drawn in flame colours rather than the blue / green of the others. */
  flame?: boolean;
  status: TaskStatus;
}

/**
 * Today's quests, scored from what the student has actually done today. Paths without lessons yet
 * have no lesson quest: their mission is the questions and the streak. `lessonDetail` names the lesson
 * the student is up to; `streak` is their live streak, which the last quest protects.
 */
export function missionTasks(today: DayLog | undefined, activeToday: boolean, hasLessons: boolean, opts: { streak?: number; lessonDetail?: string; goal?: number } = {}): MissionTask[] {
  const { streak = 0, lessonDetail = 'Pick up where you left off', goal = MISSION_QUESTIONS } = opts;
  const lessons = today?.lessons ?? 0;
  const questions = Math.min(today?.questions ?? 0, goal);
  const left = goal - questions;
  const lessonDone = lessons >= 1;
  const lesson: MissionTask[] = hasLessons
    ? [
        {
          id: 'lesson',
          icon: 'menu_book',
          title: 'Complete 1 lesson',
          detail: lessonDone ? 'Lesson complete! ✨' : lessonDetail,
          status: lessonDone ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: 0, total: 1 },
        },
      ]
    : [];
  return [
    ...lesson,
    {
      id: 'questions',
      icon: 'rocket_launch',
      title: `Answer ${goal} practice questions`,
      detail: left === 0 ? 'All answered! ⚡' : questions === 0 ? 'Mixed practice from your subjects' : questions >= goal / 2 ? `Almost there! Only ${left} left ⚡` : `${left} to go ⚡`,
      status: left === 0 ? { kind: 'done', statusLabel: 'Done' } : { kind: 'progress', current: questions, total: goal },
    },
    {
      id: 'streak',
      icon: 'shield',
      title: streak > 0 ? `Protect ${streak}-day flame` : 'Start a streak',
      detail: activeToday ? 'Flame protected today! 🔥' : 'Any lesson or question counts',
      flame: true,
      status: activeToday ? { kind: 'done', statusLabel: 'Locked in' } : { kind: 'progress', current: 0, total: 1 },
    },
  ];
}

export type HeroMood = 'new' | 'atRisk' | 'lapsed' | 'going' | 'done';
/** Which of Ollie's poses suits the mood (keys of `images` in `@/assets`). */
export type HeroPose = 'reading' | 'sleepy' | 'mascot' | 'streak' | 'trophy';

export interface Hero {
  mood: HeroMood;
  pose: HeroPose;
  /** The short label on the yellow badge above Ollie's words. */
  badge: string;
  /** One short sentence about where the student stands today. */
  message: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * What Ollie says at the top of Home: one sentence that fits the student's day (their first visit, a streak about
 * to break, a mission half done, a mission finished), the badge that goes with it, and the pose he takes.
 */
export function heroFor(input: { streak: number; longestStreak: number; activeToday: boolean; hasLessons: boolean; tasks: MissionTask[] }): Hero {
  const { streak, longestStreak, activeToday, hasLessons, tasks } = input;
  const left = tasks.filter((t) => t.status.kind !== 'done').length;
  if (longestStreak === 0 && !activeToday) {
    return {
      mood: 'new',
      pose: 'reading',
      badge: 'Welcome',
      message: hasLessons ? 'Your first lesson takes just a few minutes. Ready?' : 'A quick practice quiz is the best way to start.',
    };
  }
  if (left === 0) return { mood: 'done', pose: 'trophy', badge: 'Quests done', message: `Mission complete! Come back tomorrow to make it a ${streak + 1}-day streak.` };
  if (!activeToday && streak > 0) return { mood: 'atRisk', pose: 'sleepy', badge: 'Streak at risk', message: `Your ${streak}-day streak is at risk. One task keeps it alive!` };
  if (!activeToday) return { mood: 'lapsed', pose: 'mascot', badge: 'Welcome back', message: 'One short session starts a new streak.' };
  return { mood: 'going', pose: 'streak', badge: 'On a roll', message: `Nice start! ${plural(left, 'quest')} left on today's board.` };
}

/** The title that goes with a level: a little rank to climb, shown on the level card and the rank tile. */
const LEVEL_TITLES: readonly { from: number; title: string; emoji: string }[] = [
  { from: 1, title: 'Rookie', emoji: '🌱' },
  { from: 3, title: 'Learner', emoji: '📘' },
  { from: 5, title: 'Scholar', emoji: '🎓' },
  { from: 8, title: 'Knight', emoji: '🛡️' },
  { from: 12, title: 'Champion', emoji: '🏆' },
  { from: 18, title: 'Master', emoji: '👑' },
  { from: 25, title: 'Legend', emoji: '🌟' },
];

export function levelTitle(level: number): { title: string; emoji: string } {
  const tier = [...LEVEL_TITLES].reverse().find((t) => level >= t.from) ?? LEVEL_TITLES[0];
  return { title: tier.title, emoji: tier.emoji };
}

/** The line under the streak count: it says what the streak needs, not just how long it is. */
export function streakNote(streak: number, activeToday: boolean): string {
  if (streak === 0) return 'Start today';
  if (!activeToday) return 'Keep it alive';
  return streak >= 3 ? 'Blazing! 🔥' : 'Nice start!';
}

/** Hours and minutes until the daily quests reset, for example "4h 32m". */
export function resetLabel(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Days until the target exam, or null when none is set or it has passed. */
export function examDaysLeft(examDate: string | undefined, now: Date = new Date()): number | null {
  if (!examDate) return null;
  const days = daysUntil(examDate, now);
  return days > 0 ? days : null;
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
  /** Ollie's tip: the lesson's own key idea, when the lesson has one. */
  tip?: string;
}

/** The first sentence of a text, cut at a word boundary if even that is long, so a tip never stops mid-word. */
export function firstSentence(text: string, max = 130): string {
  const first = text.trim().split(/(?<=[.!?])\s+/)[0] ?? '';
  if (first.length <= max) return first;
  return `${first.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

/** The "Next Story Quest" card for a path that has a course: the lesson the student is up to. */
export function resumeFor(course: Course, doneIds: string[]): Resume {
  const stats = courseStats(course, doneIds, {});
  const next = currentLesson(course, doneIds);
  const ref = findLesson(course.academicPath, next?.id);
  const base = { subjectLabel: `${course.subject} · ${course.levelTag}`, icon: course.icon, accent: course.theme.accent, tintBg: '#e8ebff', tintText: course.theme.ink, progress: stats.percent };
  if (!ref) return { ...base, title: `${course.subject} complete`, subtitle: 'You finished every lesson. Revise with practice quizzes.', minutesLeft: 0, cta: 'Browse', href: { pathname: '/learn' } };
  const takeaway = ref.lesson.blocks.find((b) => b.type === 'takeaway');
  return {
    ...base,
    title: ref.lesson.title,
    subtitle: `${ref.unit.title} · Lesson ${ref.number} of ${stats.total}`,
    minutesLeft: ref.lesson.minutes,
    cta: 'Continue',
    href: { pathname: '/lesson', params: { id: ref.lesson.id } },
    tip: takeaway?.type === 'takeaway' ? firstSentence(takeaway.text.replace(/\*\*/g, '')) : undefined,
  };
}

/** Papers the student studies: their subjects' papers, or every paper of the path when they have not picked any with papers. */
export function studentPapers(path: AcademicPath, subjectIds: readonly string[]): PastPaper[] {
  const all = getPastPapers(path);
  const mine = all.filter((p) => subjectIds.includes(p.subjectId));
  return mine.length ? mine : all;
}

/** The "Next Story Quest" card for a path with no lessons yet: the paper in progress, or the next paper to try. */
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
  /** A lesson the student scored poorly on, worth another look. */
  weak?: boolean;
}

/** Two links that open the same screen with the same data, however their params are ordered. */
export const hrefKey = (href: HomeHref) => `${href.pathname}?${Object.entries(href.params ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('&')}`;

const REC_PALETTE = { bg: '#e8ebff', fg: '#183ce6' };

/**
 * Mistakes to fix and weak lessons to revisit first, then the next lesson, then past papers from the student's subjects.
 * Everything comes from the student's own academic path. Anything already offered elsewhere on Home
 * (`exclude`) is left out, so no two cards open the same thing. The generic mixed-practice quiz is not
 * listed: the Daily Challenge card is that.
 */
export function recommendationsFor(opts: {
  path: AcademicPath;
  course?: Course;
  doneIds: string[];
  scores: Record<string, Score>;
  subjectIds: readonly string[];
  best: Record<string, PaperResult>;
  /** How many mistakes the student has to fix; when there are some, fixing them comes first. */
  mistakeCount?: number;
  exclude?: HomeHref[];
}): Recommendation[] {
  const { path, course, doneIds, scores, subjectIds, best, mistakeCount = 0, exclude = [] } = opts;
  const palette = course ? { bg: '#e8ebff', fg: course.theme.ink } : REC_PALETTE;
  const weak = course
    ? courseLessons(course)
        .filter((l) => doneIds.includes(l.id) && (scorePct(scores[lessonScoreKey(l.id)]) ?? 100) < 70)
        .slice(0, 2)
        .map<Recommendation>((l) => ({ id: `review-${l.id}`, subject: 'Review', tag: 'Weak area', ...palette, xp: 0, title: l.title, minutes: l.minutes, href: { pathname: '/lesson', params: { id: l.id } }, weak: true }))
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
  const batch = Math.min(mistakeCount, 10);
  const fix: Recommendation[] =
    mistakeCount > 0
      ? [
          {
            id: 'mistakes',
            subject: 'Mistakes',
            tag: 'Weak spots',
            ...palette,
            xp: batch * 10,
            title: `Fix your ${plural(mistakeCount, 'mistake')}`,
            minutes: Math.max(2, Math.round(batch * 0.7)),
            href: { pathname: '/quiz', params: { mode: 'mistakes' } },
            weak: true,
          },
        ]
      : [];
  const taken = new Set(exclude.map(hrefKey));
  return [...fix, ...weak, ...upNext, ...papers].filter((r) => !taken.has(hrefKey(r.href)));
}

/** Seconds until the next local midnight, when the day's challenge changes (it is chosen per day on the device). */
export function secondsUntilMidnight(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, Math.round((next.getTime() - now.getTime()) / 1000));
}

/**
 * The daily boss quiz card, worded for the student's academic path. One round is `DAILY_ROUND` questions, and `xp` is
 * the most a round can pay: each correct answer earns 10. When the student's daily goal is more than one round, the
 * card says each round counts toward it.
 */
export function dailyChallengeFor(profile: AcademicProfile, goal: number = MISSION_QUESTIONS) {
  const info = pathInfo(profile.path);
  const rounds = goal > DAILY_ROUND ? ` Every round counts toward today's ${goal} questions.` : '';
  return {
    title: `${DAILY_ROUND} Questions · Mixed Practice`,
    description: `${info.short} questions drawn from your subjects.${rounds} Beat the boss to keep your streak burning!`,
    xp: DAILY_ROUND * 10,
  };
}
