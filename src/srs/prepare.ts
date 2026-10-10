import type { AcademicProfile } from '@/academic/types';
import { courseLessons, type Course } from '@/content';
import { bankKey, type BankEntry } from '@/questions/bank';
import { ensureBank, type EnsureStatus } from '@/questions/service';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';

import type { Card } from './cards';
import { revisionDeck, type Scheduled } from './deck';

/** A lesson with fewer saved questions than this gets more written before revision starts. */
export const MIN_AI_QUESTIONS = 6;
/** Most lessons written for in one go: three run side by side in a few seconds, more would just be a longer wait. */
export const MAX_LESSONS_WRITTEN = 3;

export interface PrepareDeps {
  ensure: typeof ensureBank;
  banks: () => Record<string, BankEntry>;
  /** The cards already on the student's schedule; they stay in the deck. */
  scheduled?: () => Scheduled;
}

const defaults: PrepareDeps = { ensure: ensureBank, banks: () => useQuestionBank.getState().banks, scheduled: () => useRevisionStore.getState().cards };

export interface RevisionSet {
  cards: Card[];
  /** Why the AI could not supply every lesson, when it could not (the lesson's own cards fill in). */
  status: EnsureStatus;
}

/**
 * Gets the deck ready: makes sure the first few finished lessons that have no AI questions saved get some written, then builds
 * the deck from everything saved. Writing never blocks revision: if it fails, those lessons simply use their own cards.
 */
export async function prepareRevision(
  input: { profile: AcademicProfile; course: Course; doneLessonIds: readonly string[]; language: 'en' | 'fr'; consented: () => boolean },
  deps: PrepareDeps = defaults,
): Promise<RevisionSet> {
  const { profile, course, doneLessonIds, language, consented } = input;
  const done = new Set(doneLessonIds);
  const lessons = courseLessons(course).filter((l) => done.has(l.id));
  const thin = lessons.filter((l) => (deps.banks()[bankKey(profile.path, language, { kind: 'lesson', id: l.id })]?.questions.length ?? 0) < MIN_AI_QUESTIONS).slice(0, MAX_LESSONS_WRITTEN);
  const statuses = await Promise.all(thin.map((l) => deps.ensure(profile, { kind: 'lesson', id: l.id }, language, MIN_AI_QUESTIONS, consented)));
  const worst = (['offline', 'no-consent', 'failed', 'partial', 'filled', 'ready'] as const).find((s) => statuses.includes(s)) ?? 'ready';
  return { cards: revisionDeck({ course, path: profile.path, language, doneLessonIds, banks: deps.banks(), scheduled: deps.scheduled?.() }), status: worst };
}
