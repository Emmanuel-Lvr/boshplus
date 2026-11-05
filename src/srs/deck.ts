import type { AcademicPath } from '@/academic/types';
import { courseLessons, type Course, type Lesson } from '@/content';
import { bankKey, type BankEntry } from '@/questions/bank';

import { cardsForLesson, type Card } from './cards';

/** The cards the student has already answered, by card id (the revision store's `cards`). Only the keys matter here. */
export type Scheduled = Readonly<Record<string, unknown>>;

/** Most AI-written questions one lesson puts in the deck, so a lesson with a full bank does not crowd out the others. */
export const MAX_AI_PER_LESSON = 12;

/**
 * The saved AI questions of one lesson as cards. Every question that is already on the student's schedule stays (a card that is
 * being learned must not drop out of the deck because quizzes have since met other questions); after those come up to
 * `MAX_AI_PER_LESSON` that are not yet scheduled, the ones the student has already met first (most recent first).
 */
export function aiCardsForLesson(lesson: Lesson, key: string, entry: BankEntry | undefined, scheduled: Scheduled = {}): Card[] {
  if (!entry || entry.questions.length === 0) return [];
  const rank = (id: string) => entry.asked[id]?.at ?? -1;
  const idOf = (id: string) => `${key}#${id}`;
  const byRecency = (a: { id: string }, b: { id: string }) => rank(b.id) - rank(a.id);
  const kept = entry.questions.filter((q) => idOf(q.id) in scheduled).sort(byRecency);
  const fresh = entry.questions.filter((q) => !(idOf(q.id) in scheduled)).sort(byRecency).slice(0, MAX_AI_PER_LESSON);
  return [...kept, ...fresh].map<Card>((q) => ({
      id: idOf(q.id),
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      kind: 'question',
      front: q.prompt,
      back: `${q.options[q.correct]}\n${q.explanation}`,
      ai: { bankKey: key, question: q },
    }));
}

/** One card from each list in turn, so new cards of different lessons are mixed rather than a lesson at a time. */
export function interleave<T>(lists: readonly (readonly T[])[]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i += 1) for (const list of lists) if (i < list.length) out.push(list[i]);
  return out;
}

/**
 * The deck: for every finished lesson, its AI-written questions when some are saved (the writer checks each one twice), and the
 * lesson's own definitions, formulae and key ideas when none are (AI off, offline, or not written yet). Lessons are mixed.
 * When questions arrive for a lesson whose own cards the student had already been learning, those cards stay in the deck so
 * their schedule is not abandoned (`scheduled` says which cards have one).
 */
export function revisionDeck(input: { course: Course; path: AcademicPath; language: 'en' | 'fr'; doneLessonIds: readonly string[]; banks: Record<string, BankEntry>; scheduled?: Scheduled; saved?: readonly Card[] }): Card[] {
  const scheduled = input.scheduled ?? {};
  const done = new Set(input.doneLessonIds);
  const perLesson = courseLessons(input.course)
    .filter((l) => done.has(l.id))
    .map((lesson) => {
      const key = bankKey(input.path, input.language, { kind: 'lesson', id: lesson.id });
      const ai = aiCardsForLesson(lesson, key, input.banks[key], scheduled);
      if (ai.length === 0) return cardsForLesson(lesson);
      return [...ai, ...cardsForLesson(lesson).filter((c) => c.id in scheduled)];
    });
  // Cards the student saved from Professor Ollie take turns with the lessons' cards.
  return interleave(input.saved?.length ? [...perLesson, [...input.saved]] : perLesson);
}
