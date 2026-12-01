import { useEffect, useState } from 'react';

import { getActiveCourse, findLesson, findUnit, lessonIdsForPath, lessonScoreKey, unitScoreKey } from '@/content';
import { practiceRound } from '@/content/questions';
import type { QuizQuestion } from '@/data/quiz';
import { ensureAiConsent } from '@/lib/consent';
import { pathInfo } from '@/academic';
import { dayKey } from '@/lib/progress';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

import type { EnsureStatus } from './service';
import { prepareDaily, prepareLessonQuiz, prepareUnitTest, type Origin, type PreparedSet, type SessionDeps } from './session';
import { weakLessonIds } from './weak';
import { ensureBank } from './service';
import { useQuestionBank } from '@/store/question-bank';

/** A lesson quiz, a unit test or a round of daily practice, ready to ask. */
export interface Study {
  title: string;
  label: string;
  questions: QuizQuestion[];
  scoreKey?: string;
  returnTo: string;
  /** Origins of the AI-written questions, by question id. */
  origins: Record<string, Origin>;
  source: PreparedSet['source'];
  status: EnsureStatus;
}

/** How long a student waits for new questions before the quiz starts with what is already saved. The writing carries on and is kept. */
export const WAIT_MS = 35_000;

/** Asked once per app run: a student who said no is not asked again at every quiz. */
let declined = false;

const savedOnly = (): SessionDeps => ({
  ensure: (async () => 'failed') as typeof ensureBank,
  banks: () => useQuestionBank.getState().banks,
  random: Math.random,
});

/** Runs `prepare` with the real service; if it takes longer than `WAIT_MS`, runs it again with only what is saved. */
async function withinWait(prepare: (deps?: SessionDeps) => Promise<PreparedSet>): Promise<PreparedSet> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<'slow'>((resolve) => {
    timer = setTimeout(() => resolve('slow'), WAIT_MS);
  });
  const result = await Promise.race([prepare(), slow]);
  clearTimeout(timer);
  return result === 'slow' ? prepare(savedOnly()) : result;
}

/**
 * Prepares the questions for a lesson quiz (`lessonParam`), a unit test (`unitParam`) or, with neither, a round of daily
 * practice. Asks the student's agreement to use AI the first time, then uses saved AI-written questions, writing more when
 * it has to, and the built-in ones only for what is missing. While it works, `loading` is true.
 */
export function useStudySet(opts: { enabled: boolean; lessonParam?: string; unitParam?: string; quick?: number }): { study: Study | null; loading: boolean } {
  const profile = useAcademicProfile();
  const [state, setState] = useState<{ study: Study | null; loading: boolean }>({ study: null, loading: opts.enabled });

  useEffect(() => {
    if (!opts.enabled) return;
    let cancelled = false;
    (async () => {
      const settings = useSettingsStore.getState();
      if (!settings.aiConsent && !declined) declined = !(await ensureAiConsent());
      const consented = () => useSettingsStore.getState().aiConsent;
      const language = useSettingsStore.getState().language;
      const path = profile.path;
      const user = useUserStore.getState();

      let study: Study;
      const lessonRef = findLesson(path, opts.lessonParam);
      const unitRef = findUnit(path, opts.unitParam);
      if (lessonRef) {
        const set = await withinWait((deps) => prepareLessonQuiz(profile, lessonRef, language, consented, deps));
        study = { ...set, title: 'Lesson Quiz', label: `${lessonRef.course.subject} · ${lessonRef.lesson.title}`, scoreKey: lessonScoreKey(lessonRef.lesson.id), returnTo: '/(tabs)/learn' };
      } else if (unitRef) {
        const set = await withinWait((deps) => prepareUnitTest(profile, unitRef, language, consented, deps));
        // A few quick questions from the unit (Learn's "Short on time?"): practice only, never the unit test's score.
        if (opts.quick) study = { ...set, questions: set.questions.slice(0, opts.quick), title: 'Quick Questions', label: `${unitRef.course.subject} · ${unitRef.unit.title}`, returnTo: '/(tabs)/learn' };
        else study = { ...set, title: 'Unit Test', label: `${unitRef.course.subject} · ${unitRef.unit.title}`, scoreKey: unitScoreKey(unitRef.unit.id), returnTo: '/(tabs)/learn' };
      } else {
        const course = getActiveCourse(path, profile.subjects, profile.specialization);
        const answeredToday = user.daily[dayKey()]?.paths?.[path]?.questions ?? 0;
        const input = {
          profile,
          course,
          doneLessonIds: lessonIdsForPath(path, user.lessonsDone),
          weakLessonIds: course ? weakLessonIds(course, user.scores, useMistakesStore.getState().items) : new Set<string>(),
          round: practiceRound(answeredToday),
          language,
          seed: dayKey(),
          consented,
        };
        const set = await withinWait((deps) => prepareDaily(input, deps));
        study = { ...set, title: 'Daily Practice', label: `${pathInfo(path).short} · Mixed practice`, returnTo: '/(tabs)' };
      }
      if (!cancelled) setState({ study, loading: false });
    })().catch(() => {
      if (!cancelled) setState({ study: null, loading: false });
    });
    return () => {
      cancelled = true;
    };
    // The set is fixed when the quiz opens, so that it cannot reshuffle mid-quiz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return state;
}
