import { useMemo } from 'react';

import { getActiveCourse } from '@/content';
import { dayKey } from '@/lib/progress';
import { useAcademicProfile } from '@/store/academic';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { savedRevisionCards, useSavedCards } from '@/store/savedCards';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

import { revisionDeck } from './deck';
import { buildQueue } from './schedule';

export interface RevisionSummary {
  /** Cards in the student's current deck (from the lessons they finished on their path). */
  total: number;
  /** Of those, cards already scheduled and due today. */
  due: number;
  /** Of those, cards never reviewed yet. */
  fresh: number;
  /** Cards due today, by the lesson they come from (for the review stops on the Learn path). */
  dueByLesson: Record<string, number>;
}

/**
 * The review cards the student can actually open in Revise: their current path's deck, scheduled the way Revise schedules it.
 * Every screen that counts or suggests review cards uses this, so Home and Practice always agree. Schedules kept from another
 * path (after a change of path) stay in the store for when the student comes back, but are never counted here.
 */
export function useRevisionSummary(): RevisionSummary {
  const profile = useAcademicProfile();
  const lessonsDone = useUserStore((s) => s.lessonsDone);
  const cardStates = useRevisionStore((s) => s.cards);
  const banks = useQuestionBank((s) => s.banks);
  const language = useSettingsStore((s) => s.language);
  const savedCards = useSavedCards((s) => s.cards[profile.path]);
  const today = dayKey();
  return useMemo(() => {
    const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
    const cards = course ? revisionDeck({ course, path: profile.path, language, doneLessonIds: lessonsDone, banks, scheduled: cardStates, saved: savedRevisionCards(savedCards) }) : [];
    const q = buildQueue(cards, cardStates, today);
    const dueByLesson: Record<string, number> = {};
    for (const c of q.due) dueByLesson[c.lessonId] = (dueByLesson[c.lessonId] ?? 0) + 1;
    return { total: cards.length, due: q.dueTotal, fresh: q.fresh.length, dueByLesson };
  }, [profile.path, profile.subjects, profile.specialization, language, lessonsDone, cardStates, banks, today, savedCards]);
}
