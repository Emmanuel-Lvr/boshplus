import type { AcademicProfile } from '@/academic/types';
import { resolveSpecialtyId } from '@/academic/syllabus';
import { courseLessons, type Course, type Lesson, type LessonRef, type Unit } from '@/content';
import { dailyPractice, DAILY_ROUND } from '@/content/questions';
import type { QuizQuestion } from '@/data/quiz';
import { useQuestionBank } from '@/store/question-bank';

import { bankKey, pick, toQuiz, type BankEntry } from './bank';
import { ensureBank, type EnsureStatus } from './service';
import type { BankScope } from './scope';

/** Where a quiz question came from, so a wrong answer can be remembered with the question itself. */
export interface Origin {
  bankKey: string;
  /** What the student is told it came from, for example the lesson's title. */
  label: string;
  subjectId?: string;
}

export interface PreparedSet {
  questions: QuizQuestion[];
  /** Origins of the AI-written questions, by question id. Built-in backup questions have none. */
  origins: Record<string, Origin>;
  /** All AI-written, a mix with the built-in backup set, or only the backup set. */
  source: 'ai' | 'mixed' | 'backup';
  /** Why the AI could not supply every question, when it could not. */
  status: EnsureStatus;
}

export interface SessionDeps {
  ensure: typeof ensureBank;
  banks: () => Record<string, BankEntry>;
  random: () => number;
}

const defaultDeps = (): SessionDeps => ({ ensure: ensureBank, banks: () => useQuestionBank.getState().banks, random: Math.random });

/** Questions in a lesson quiz, per lesson in a unit test, and the bank size the lesson needs so a retake still has fresh ones. */
export const LESSON_QUIZ = 6;
export const UNIT_TEST_PER_LESSON = 3;
/** Most questions daily practice takes from any one lesson, so a round covers several things. */
const PER_LESSON_CAP = 4;

const sourceOf = (ai: number, total: number): PreparedSet['source'] => (ai === 0 ? 'backup' : ai >= total ? 'ai' : 'mixed');

/** Worst status wins: if any bank could not be filled, say so. */
const worst = (statuses: EnsureStatus[]): EnsureStatus => (['offline', 'no-consent', 'failed', 'partial', 'filled', 'ready'] as const).find((s) => statuses.includes(s)) ?? 'ready';

const lessonScope = (id: string): BankScope => ({ kind: 'lesson', id });

/** The quiz at the end of a lesson: six questions written from that lesson, asked unseen-first, and backed up by the built-in six. */
export async function prepareLessonQuiz(
  profile: AcademicProfile,
  ref: LessonRef,
  language: 'en' | 'fr',
  consented: () => boolean,
  deps: SessionDeps = defaultDeps(),
): Promise<PreparedSet> {
  const scope = lessonScope(ref.lesson.id);
  const key = bankKey(profile.path, language, scope);
  const status = await deps.ensure(profile, scope, language, LESSON_QUIZ, consented);
  const chosen = pick(deps.banks()[key], LESSON_QUIZ, deps.random);
  const origin: Origin = { bankKey: key, label: ref.lesson.title, subjectId: ref.course.subjectId };

  const taken = new Set(chosen.map((q) => q.prompt));
  const backup = ref.lesson.questions.filter((q) => !taken.has(q.prompt)).slice(0, LESSON_QUIZ - chosen.length);
  return {
    questions: [...chosen.map(toQuiz), ...backup],
    origins: Object.fromEntries(chosen.map((q) => [q.id, origin])),
    source: sourceOf(chosen.length, LESSON_QUIZ),
    status,
  };
}

/** The test at the end of a unit: three questions from each lesson's bank, the ones the student has not met yet first. */
export async function prepareUnitTest(
  profile: AcademicProfile,
  ref: { course: Course; unit: Unit },
  language: 'en' | 'fr',
  consented: () => boolean,
  deps: SessionDeps = defaultDeps(),
): Promise<PreparedSet> {
  const lessons = ref.unit.lessons;
  const statuses = await Promise.all(lessons.map((l) => deps.ensure(profile, lessonScope(l.id), language, UNIT_TEST_PER_LESSON, consented)));
  const questions: QuizQuestion[] = [];
  const origins: Record<string, Origin> = {};
  let ai = 0;
  for (const lesson of lessons) {
    const key = bankKey(profile.path, language, lessonScope(lesson.id));
    const chosen = pick(deps.banks()[key], UNIT_TEST_PER_LESSON, deps.random);
    for (const q of chosen) origins[q.id] = { bankKey: key, label: lesson.title, subjectId: ref.course.subjectId };
    ai += chosen.length;
    questions.push(...chosen.map(toQuiz));
    // The built-in test used these three; they fill any gap in this lesson's share.
    const taken = new Set(chosen.map((q) => q.prompt));
    const builtIn = [2, 4, 5].map((i) => lesson.questions[i]).filter((q): q is QuizQuestion => !!q && !taken.has(q.prompt));
    questions.push(...builtIn.slice(0, UNIT_TEST_PER_LESSON - chosen.length));
  }
  return { questions, origins, source: sourceOf(ai, questions.length), status: worst(statuses) };
}

export interface DailyInput {
  profile: AcademicProfile;
  course?: Course;
  /** Ids of the finished lessons on this path. */
  doneLessonIds: readonly string[];
  /** Lessons the student scored poorly on or keeps getting wrong: they come up first. */
  weakLessonIds: ReadonlySet<string>;
  /** Questions answered today on this path, which says which round of the day this is. */
  round: number;
  language: 'en' | 'fr';
  /** The built-in questions' seed, for the backup set. */
  seed: string;
  consented: () => boolean;
}

/** The lessons daily practice draws from, weakest first, then the lesson in progress, then the most recently finished. */
export function dailyLessons(course: Course, doneLessonIds: readonly string[], weak: ReadonlySet<string>): Lesson[] {
  const all = courseLessons(course);
  const recentFirst = all.filter((l) => doneLessonIds.includes(l.id)).reverse();
  const current = all.find((l) => !doneLessonIds.includes(l.id));
  return [...recentFirst.filter((l) => weak.has(l.id)), ...(current ? [current] : []), ...recentFirst.filter((l) => !weak.has(l.id))];
}

/**
 * One round of daily practice (and the Daily Boss Quiz). On a path with lessons it draws from what the student has learned,
 * weak lessons first; elsewhere it draws from a mixed bank across their subject's syllabus. The built-in questions only fill gaps.
 */
export async function prepareDaily(input: DailyInput, deps: SessionDeps = defaultDeps()): Promise<PreparedSet> {
  const { profile, course, doneLessonIds, weakLessonIds, round, language, seed, consented } = input;
  const statuses: EnsureStatus[] = [];
  const origins: Record<string, Origin> = {};
  const picked: { q: ReturnType<typeof pick>[number]; key: string; label: string; subjectId?: string; weak: boolean }[] = [];

  if (course) {
    const lessons = dailyLessons(course, doneLessonIds, weakLessonIds);
    // Make sure the lessons that matter most have fresh questions saved; the rest are used as they are.
    statuses.push(...(await Promise.all(lessons.slice(0, 3).map((l) => deps.ensure(profile, lessonScope(l.id), language, 4, consented)))));
    const banks = deps.banks();
    for (const lesson of lessons) {
      const key = bankKey(profile.path, language, lessonScope(lesson.id));
      for (const q of pick(banks[key], PER_LESSON_CAP, deps.random)) picked.push({ q, key, label: lesson.title, subjectId: course.subjectId, weak: weakLessonIds.has(lesson.id) });
    }
  } else {
    const groups = profile.path === 'HND' || profile.path === 'BTS' ? [resolveSpecialtyId(profile.path, profile.specialization)].filter((g): g is string => !!g) : profile.subjects;
    const group = groups.length ? groups[round % groups.length] : undefined;
    if (group) {
      const scope: BankScope = { kind: 'mixed', group, round: 0 };
      statuses.push(await deps.ensure(profile, scope, language, DAILY_ROUND, consented));
      const key = bankKey(profile.path, language, scope);
      for (const q of pick(deps.banks()[key], DAILY_ROUND, deps.random)) picked.push({ q, key, label: 'Mixed practice', subjectId: profile.path.startsWith('GCE') ? group : undefined, weak: false });
    }
  }

  // Weak lessons first (that is what makes them weak lessons: they come up ahead of the rest, per lesson capped so a round still
  // covers several things), then the least asked, then the longest ago. `pick` already ordered each bank that way.
  const banks = deps.banks();
  const asked = (p: (typeof picked)[number]) => banks[p.key]?.asked[p.q.id];
  const ranked = [...picked].sort((a, b) => Number(b.weak) - Number(a.weak) || (asked(a)?.n ?? 0) - (asked(b)?.n ?? 0) || (asked(a)?.at ?? 0) - (asked(b)?.at ?? 0));
  const chosen = ranked.slice(0, DAILY_ROUND);
  for (const p of chosen) origins[p.q.id] = { bankKey: p.key, label: p.label, subjectId: p.subjectId };
  const questions = chosen.map((p) => toQuiz(p.q));

  if (questions.length < DAILY_ROUND) {
    const have = new Set(chosen.map((p) => p.q.prompt));
    const builtIn = dailyPractice({ academicPath: profile.path, subjects: profile.subjects, doneLessonIds, seed, batch: round }).filter((q) => !have.has(q.prompt));
    questions.push(...builtIn.slice(0, DAILY_ROUND - questions.length));
  }
  return { questions, origins, source: sourceOf(chosen.length, questions.length), status: worst(statuses.length ? statuses : ['failed']) };
}
