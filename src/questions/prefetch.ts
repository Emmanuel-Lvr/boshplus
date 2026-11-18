import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { AcademicProfile } from '@/academic/types';
import { courseLessons, getActiveCourse, lessonIdsForPath, type Course } from '@/content';
import { resolveSpecialtyId } from '@/academic/syllabus';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

import { bankKey } from './bank';
import { ensureBank, type EnsureStatus } from './service';
import type { BankScope } from './scope';

/** How many unasked questions to keep ready: enough for the lesson quiz, the unit test and a few rounds of daily practice. */
export const LESSON_READY = 12;
/** The lesson after the one in progress needs just its quiz. */
export const NEXT_READY = 6;
/** For a path with no lessons: a mixed bank for the student's subject covers two rounds of daily practice. */
export const MIXED_READY = 20;
/** A bank that could not be written is not asked for again for this long (providers overload for moments, so it is short). */
export const RETRY_MS = 3 * 60_000;

export interface Target {
  scope: BankScope;
  need: number;
}

/** What to keep ready for this student: the lesson in progress and the next one, or a mixed bank for their subject. */
export function targetsFor(profile: AcademicProfile, course: Course | undefined, doneLessonIds: readonly string[]): Target[] {
  if (course) {
    const lessons = courseLessons(course);
    const at = lessons.findIndex((l) => !doneLessonIds.includes(l.id));
    if (at === -1) return [];
    const targets: Target[] = [{ scope: { kind: 'lesson', id: lessons[at].id }, need: LESSON_READY }];
    if (lessons[at + 1]) targets.push({ scope: { kind: 'lesson', id: lessons[at + 1].id }, need: NEXT_READY });
    return targets;
  }
  const group = profile.path === 'HND' || profile.path === 'BTS' ? resolveSpecialtyId(profile.path, profile.specialization) : profile.subjects[0];
  return group ? [{ scope: { kind: 'mixed', group, round: 0 }, need: MIXED_READY }] : [];
}

const tried = new Map<string, number>();

/**
 * Writes the questions a student is about to need, in the background and one bank at a time (so it stays inside the server's
 * limits). It never asks the student anything: without their agreement to use AI it does nothing. A bank that failed is
 * left alone for three minutes, and when the phone is offline the rest are skipped.
 */
export async function prefetchQuestions(
  profile: AcademicProfile,
  doneLessonIds: readonly string[],
  language: 'en' | 'fr',
  consented: () => boolean,
  deps: { ensure?: typeof ensureBank; now?: () => number } = {},
): Promise<EnsureStatus[]> {
  const ensure = deps.ensure ?? ensureBank;
  const now = deps.now ?? Date.now;
  const results: EnsureStatus[] = [];
  if (!consented()) return results;
  for (const { scope, need } of targetsFor(profile, getActiveCourse(profile.path, profile.subjects, profile.specialization), doneLessonIds)) {
    const key = bankKey(profile.path, language, scope);
    const last = tried.get(key);
    if (last !== undefined && now() - last < RETRY_MS) continue;
    tried.set(key, now());
    const status = await ensure(profile, scope, language, need, consented);
    results.push(status);
    if (status === 'offline' || status === 'no-consent') break;
  }
  return results;
}

/** Forgets what was tried, so tests (and a student who has just signed in) start fresh. */
export const resetPrefetch = () => tried.clear();

/**
 * Keeps the next questions ready while the app is open: a few seconds after the student's lessons or settings change, and
 * whenever the app comes back to the front. Mount it once, inside the signed-in app.
 */
export function useQuestionPrefetch(): void {
  const profile = useAcademicStore((s) => s.profile);
  const language = useSettingsStore((s) => s.language);
  const consent = useSettingsStore((s) => s.aiConsent);
  const done = useUserStore((s) => s.lessonsDone.length);

  useEffect(() => {
    if (!profile || !consent) return;
    const run = () => {
      const lessonIds = lessonIdsForPath(profile.path, useUserStore.getState().lessonsDone);
      prefetchQuestions(profile, lessonIds, language, () => useSettingsStore.getState().aiConsent).catch(() => {});
    };
    const timer = setTimeout(run, 4000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [profile, language, consent, done]);
}
