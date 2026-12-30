import { daysUntil, pathInfo, type AcademicPath, type AcademicProfile } from '@/academic';
import { courseLessons, courseStats, currentLesson, findLesson, lessonScoreKey, scorePct, type Course, type Score } from '@/content';
import { DAILY_ROUND } from '@/content/questions';
import { getPastPapers, getPaperSubject, type PastPaper } from '@/data/past-questions';
import type { PaperResult, PaperSession } from '@/store/papers';
import type { PlanItem, PlanItemKind } from '@/lib/exam-plan';
import type { DayLog } from '@/store/user';
import { english, type Translate } from '@/i18n';

/** Where a quest stands: done (with the word for it) or counted. */
export type TaskStatus = { kind: 'done'; statusLabel: string } | { kind: 'progress'; current: number; total: number };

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
 * the student is up to; `streak` is their live streak, which the last quest protects. `t` words the quests.
 */
export function missionTasks(today: DayLog | undefined, activeToday: boolean, hasLessons: boolean, opts: { streak?: number; lessonDetail?: string; goal?: number; t?: Translate } = {}): MissionTask[] {
  const { streak = 0, t = english, lessonDetail = t('quest.lessonDetail'), goal = MISSION_QUESTIONS } = opts;
  const lessons = today?.lessons ?? 0;
  const questions = Math.min(today?.questions ?? 0, goal);
  const left = goal - questions;
  const lessonDone = lessons >= 1;
  const lesson: MissionTask[] = hasLessons
    ? [
        {
          id: 'lesson',
          icon: 'menu_book',
          title: t('quest.lesson'),
          detail: lessonDone ? t('quest.lessonDone') : lessonDetail,
          status: lessonDone ? { kind: 'done', statusLabel: t('quest.done') } : { kind: 'progress', current: 0, total: 1 },
        },
      ]
    : [];
  return [
    ...lesson,
    {
      id: 'questions',
      icon: 'rocket_launch',
      title: t('quest.questions', { n: goal }),
      detail: left === 0 ? t('quest.allAnswered') : questions === 0 ? t('quest.mixed') : questions >= goal / 2 ? t('quest.almost', { n: left }) : t('quest.toGo', { n: left }),
      status: left === 0 ? { kind: 'done', statusLabel: t('quest.done') } : { kind: 'progress', current: questions, total: goal },
    },
    {
      id: 'streak',
      icon: 'shield',
      title: streak > 0 ? t('quest.protect', { n: streak }) : t('quest.startStreak'),
      detail: activeToday ? t('quest.protected') : t('quest.anyCounts'),
      flame: true,
      status: activeToday ? { kind: 'done', statusLabel: t('quest.lockedIn') } : { kind: 'progress', current: 0, total: 1 },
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

/**
 * What Ollie says at the top of Home: one sentence that fits the student's day (their first visit, a streak about
 * to break, a mission half done, a mission finished), the badge that goes with it, and the pose he takes.
 */
export function heroFor(input: { streak: number; longestStreak: number; activeToday: boolean; hasLessons: boolean; tasks: MissionTask[] }, t: Translate = english): Hero {
  const { streak, longestStreak, activeToday, hasLessons, tasks } = input;
  const left = tasks.filter((t) => t.status.kind !== 'done').length;
  if (longestStreak === 0 && !activeToday) {
    return {
      mood: 'new',
      pose: 'reading',
      badge: t('hero.welcome'),
      message: hasLessons ? t('hero.newLesson') : t('hero.newQuiz'),
    };
  }
  if (left === 0) return { mood: 'done', pose: 'trophy', badge: t('hero.doneBadge'), message: t('hero.done', { n: streak + 1 }) };
  if (!activeToday && streak > 0) return { mood: 'atRisk', pose: 'sleepy', badge: t('hero.riskBadge'), message: t('hero.risk', { n: streak }) };
  if (!activeToday) return { mood: 'lapsed', pose: 'mascot', badge: t('hero.backBadge'), message: t('hero.back') };
  return { mood: 'going', pose: 'streak', badge: t('hero.goingBadge'), message: left === 1 ? t('hero.goingOne') : t('hero.going', { n: left }) };
}

/** The title that goes with a level: a little rank to climb, shown on the level card and the rank tile. The title is also
 * the rank's id (its emblem in src/ranks.ts); its words are `rank.<title>` in src/i18n/strings.ts. */
export const LEVEL_TITLES: readonly { from: number; title: string; icon: string }[] = [
  { from: 1, title: 'Rookie', icon: 'eco' },
  { from: 3, title: 'Learner', icon: 'menu_book' },
  { from: 5, title: 'Scholar', icon: 'school' },
  { from: 8, title: 'Knight', icon: 'shield' },
  { from: 12, title: 'Champion', icon: 'trophy' },
  { from: 18, title: 'Master', icon: 'crown' },
  { from: 25, title: 'Legend', icon: 'stars' },
];

export function levelTitle(level: number): { title: string; icon: string } {
  const tier = [...LEVEL_TITLES].reverse().find((t) => level >= t.from) ?? LEVEL_TITLES[0];
  return { title: tier.title, icon: tier.icon };
}

/** The line under the streak count: it says what the streak needs, not just how long it is. */
export function streakNote(streak: number, activeToday: boolean, t: Translate = english): string {
  if (streak === 0) return t('streak.start');
  if (!activeToday) return t('streak.keep');
  return streak >= 3 ? t('streak.blazing') : t('streak.nice');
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
/** Any screen a Home card can open (the study plan's items go further than lessons and quizzes). */
export type AnyHref = { pathname: string; params?: Record<string, string> };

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
  /** XP the lesson pays the first time it is finished. */
  xp?: number;
  /** A paper the student has already started (the card says Continue). */
  started?: boolean;
}

/** The first sentence of a text, cut at a word boundary if even that is long, so a tip never stops mid-word. */
export function firstSentence(text: string, max = 130): string {
  const first = text.trim().split(/(?<=[.!?])\s+/)[0] ?? '';
  if (first.length <= max) return first;
  return `${first.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

/** The "Next Story Quest" card for a path that has a course: the lesson the student is up to. */
export function resumeFor(course: Course, doneIds: string[], t: Translate = english): Resume {
  const stats = courseStats(course, doneIds, {});
  const next = currentLesson(course, doneIds);
  const ref = findLesson(course.academicPath, next?.id);
  const base = { subjectLabel: `${course.subject} · ${course.levelTag}`, icon: course.icon, accent: course.theme.accent, tintBg: '#e8ebff', tintText: course.theme.ink, progress: stats.percent };
  if (!ref) return { ...base, title: t('resume.complete', { subject: course.subject }), subtitle: t('resume.completeBody'), minutesLeft: 0, cta: t('resume.browse'), href: { pathname: '/learn' } };
  const takeaway = ref.lesson.blocks.find((b) => b.type === 'takeaway');
  return {
    ...base,
    title: ref.lesson.title,
    subtitle: t('resume.lessonOf', { unit: ref.unit.title, n: ref.number, total: stats.total }),
    minutesLeft: ref.lesson.minutes,
    cta: t('resume.continue'),
    href: { pathname: '/lesson', params: { id: ref.lesson.id } },
    xp: ref.lesson.xp,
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
export function resumeFromPapers(path: AcademicPath, subjectIds: readonly string[], sessions: Record<string, PaperSession>, best: Record<string, PaperResult>, t: Translate = english): Resume | null {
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
    title: `${subject.name} · ${paper.label}`,
    subtitle: t('resume.paper', { n: paper.questions.length }),
    minutesLeft: paper.durationMin,
    cta: started ? t('resume.continue') : t('resume.start'),
    started: !!started,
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
export const hrefKey = (href: AnyHref) => `${href.pathname}?${Object.entries(href.params ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('&')}`;

const REC_PALETTE = { bg: '#e8ebff', fg: '#183ce6' };

const fixTitle = (mistakes: number, t: Translate) => (mistakes === 1 ? t('rec.fixOne') : t('rec.fixMany', { n: mistakes }));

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
  exclude?: AnyHref[];
  t?: Translate;
}): Recommendation[] {
  const { path, course, doneIds, scores, subjectIds, best, mistakeCount = 0, exclude = [], t = english } = opts;
  const palette = course ? { bg: '#e8ebff', fg: course.theme.ink } : REC_PALETTE;
  const weak = course
    ? courseLessons(course)
        .filter((l) => doneIds.includes(l.id) && (scorePct(scores[lessonScoreKey(l.id)]) ?? 100) < 70)
        .slice(0, 2)
        .map<Recommendation>((l) => ({ id: `review-${l.id}`, subject: t('rec.review'), tag: t('rec.weakArea'), ...palette, xp: 0, title: l.title, minutes: l.minutes, href: { pathname: '/lesson', params: { id: l.id } }, weak: true }))
    : [];
  const next = course ? currentLesson(course, doneIds) : undefined;
  const upNext: Recommendation[] = course && next ? [{ id: `next-${next.id}`, subject: course.subject, tag: t('rec.upNext'), ...palette, xp: next.xp, title: next.title, minutes: next.minutes, href: { pathname: '/lesson', params: { id: next.id } } }] : [];
  const papers = studentPapers(path, subjectIds)
    .filter((p) => p.free && !best[p.id])
    .slice(0, course ? 1 : 2)
    .map<Recommendation>((p) => ({
      id: `paper-${p.id}`,
      subject: getPaperSubject(p).name,
      tag: t('rec.paper'),
      ...palette,
      xp: p.questions.length * 10,
      title: p.label,
      minutes: p.durationMin,
      href: { pathname: '/quiz', params: { paper: p.id } },
    }));
  const batch = Math.min(mistakeCount, 10);
  const fix: Recommendation[] =
    mistakeCount > 0
      ? [
          {
            id: 'mistakes',
            subject: t('rec.mistakes'),
            tag: t('home.weakSpots'),
            ...palette,
            xp: batch * 10,
            title: fixTitle(mistakeCount, t),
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
export function dailyChallengeFor(profile: AcademicProfile, goal: number = MISSION_QUESTIONS, t: Translate = english) {
  const info = pathInfo(profile.path);
  return {
    title: t('boss.title', { n: DAILY_ROUND }),
    description: goal > DAILY_ROUND ? t('boss.descriptionRounds', { short: info.short, goal }) : t('boss.description', { short: info.short }),
    xp: DAILY_ROUND * 10,
  };
}

/** What the "Up next" card at the top of Home asks the student to do. */
export interface NextStep {
  kind: 'plan' | 'lesson' | 'questions' | 'review' | 'mistakes' | 'practice';
  /** Material Symbols name for the chip above the title. */
  icon: string;
  /** The chip: which subject or kind of study this is. */
  tag: string;
  title: string;
  subtitle: string;
  /** 0 to 100 for the bar, or null when there is nothing to measure. */
  progress: number | null;
  /** The words at the right under the bar, such as "8% of course". */
  progressLabel?: string;
  /** About how long it takes, or null when that is not known. */
  minutes: number | null;
  /** What it pays, such as "+50 XP" or "Up to +120 XP", or null. */
  reward: string | null;
  /** Ollie's tip for a lesson. */
  tip?: string;
  cta: string;
  href: AnyHref;
}

const PLAN_ICONS: Record<PlanItemKind, string> = {
  lesson: 'menu_book',
  practice: 'rocket_launch',
  catchup: 'history',
  review: 'style',
  mistakes: 'replay',
  paper: 'description',
  exam: 'event',
};

/**
 * The one thing Home asks the student to do next. In order: the next item of today's study plan (when the student has an
 * exam date), the lesson they are up to while the lesson quest is open, the rest of today's questions, review cards that
 * are due, the mistakes to fix, and then more practice. The caller resolves the plan item's words and link.
 */
export function nextStepFor(input: {
  tasks: MissionTask[];
  /** The lesson the student is up to, for a path with lessons. */
  lesson: Resume | null;
  /** Lessons finished on this path, so a first lesson says Start rather than Continue. */
  lessonsDone: number;
  goal: number;
  /** Questions answered today on this path. */
  answered: number;
  pathShort: string;
  plan: { item: PlanItem; label: string; href: AnyHref; studied: number; target: number } | null;
  due: number;
  mistakeCount: number;
}, t: Translate = english): NextStep {
  const { tasks, lesson, lessonsDone, goal, pathShort, plan, due, mistakeCount } = input;
  const open = (id: MissionTask['id']) => tasks.some((t) => t.id === id && t.status.kind !== 'done');

  if (plan) {
    const { item } = plan;
    return {
      kind: 'plan',
      icon: PLAN_ICONS[item.kind],
      tag: item.subject ? t('next.planTag', { subject: item.subject }) : t('plan.title'),
      title: plan.label,
      subtitle: t('next.planSub', { n: item.minutes }),
      progress: plan.target > 0 ? Math.min(100, Math.round((plan.studied / plan.target) * 100)) : null,
      progressLabel: t('next.planProgress', { done: plan.studied, target: plan.target }),
      minutes: item.minutes,
      reward: null,
      cta: t('plan.start'),
      href: plan.href,
    };
  }

  // A finished course has no next lesson (its resume says "Browse"): the questions come next instead.
  if (lesson && lesson.minutesLeft > 0 && open('lesson')) {
    return {
      kind: 'lesson',
      icon: lesson.icon,
      tag: lesson.subjectLabel,
      title: lesson.title,
      subtitle: lesson.subtitle,
      progress: lesson.progress,
      progressLabel: lessonsDone === 0 ? t('next.firstLesson') : t('next.ofCourse', { n: lesson.progress }),
      minutes: lesson.minutesLeft,
      reward: lesson.xp ? `+${lesson.xp} XP` : null,
      tip: lesson.tip,
      cta: lessonsDone === 0 ? t('next.startLesson') : t('next.continueLesson'),
      href: lesson.href,
    };
  }

  if (open('questions')) {
    const answered = Math.min(input.answered, goal);
    const left = goal - answered;
    return {
      kind: 'questions',
      icon: 'rocket_launch',
      tag: t('next.dailyTag', { short: pathShort }),
      title: answered === 0 ? t('quest.questions', { n: goal }) : left === 1 ? t('next.moreOne') : t('next.more', { n: left }),
      subtitle: t('next.mixedSub', { done: answered, goal }),
      progress: Math.round((answered / goal) * 100),
      progressLabel: `${answered} / ${goal}`,
      minutes: null,
      reward: t('next.upTo', { n: left * 10 }),
      cta: t('next.answer'),
      href: { pathname: '/quiz' },
    };
  }

  if (due > 0) {
    return {
      kind: 'review',
      icon: 'style',
      tag: t('next.revision'),
      title: due === 1 ? t('today.reviewOne') : t('today.reviewMany', { n: due }),
      subtitle: t('next.reviewSub'),
      progress: null,
      minutes: null,
      reward: null,
      cta: t('next.startReview'),
      href: { pathname: '/revise' },
    };
  }

  if (mistakeCount > 0) {
    const batch = Math.min(mistakeCount, 10);
    return {
      kind: 'mistakes',
      icon: 'replay',
      tag: t('next.bonusWeak'),
      title: fixTitle(mistakeCount, t),
      subtitle: t('next.mistakesSub'),
      progress: null,
      minutes: Math.max(2, Math.round(batch * 0.7)),
      reward: t('next.upTo', { n: batch * 10 }),
      cta: t('next.fixMistakes'),
      href: { pathname: '/quiz', params: { mode: 'mistakes' } },
    };
  }

  return {
    kind: 'practice',
    icon: 'bolt',
    tag: t('next.bonus'),
    title: t('next.keepTitle'),
    subtitle: t('next.keepSub'),
    progress: null,
    minutes: null,
    reward: null,
    cta: t('next.openPractice'),
    href: { pathname: '/(tabs)/practice' },
  };
}
