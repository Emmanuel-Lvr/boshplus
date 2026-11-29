import { useMemo } from 'react';

import { getSubject, getSubjectsForAcademicPath } from '@/academic/subjects';
import { courseLessons, getActiveCourse, getCourses } from '@/content';
import { getPastPapers } from '@/data/past-questions';
import { resolveMistakes } from '@/data/mistakes';
import { subjectProgress } from '@/data/profile';
import { buildExamPlan, type ExamPlan, type PlanItem, type PlanSubject } from '@/lib/exam-plan';
import { dayKey } from '@/lib/progress';
import { useRevisionSummary } from '@/srs/summary';
import { useAcademicProfile } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { minutesByDay, useStudyLog } from '@/store/studyLog';
import { useProgress, useUserStore } from '@/store/user';

/**
 * The student's exam plan, built from the real stores: their exam date, subjects, lesson progress, weak subjects (low quiz and
 * paper scores, open mistakes), review cards due, study time so far this week and weekly goal. Null without an exam date.
 */
export function useExamPlan(): ExamPlan | null {
  const profile = useAcademicProfile();
  const progress = useProgress();
  const best = usePapersStore((s) => s.best);
  const mistakeItems = useMistakesStore((s) => s.items);
  // Review cards due on this path (the count Home and Practice show), not schedules kept from another path.
  const due = useRevisionSummary().due;
  const days = useStudyLog((s) => s.days);
  const weeklyGoal = useStudyLog((s) => s.weeklyGoal);
  const today = dayKey();
  // The first day with anything logged (signing up grants XP, so it is logged): the plan does not count earlier days as missed.
  const xpDays = useUserStore((s) => s.daily);
  const startedOn = useMemo(() => [...Object.keys(xpDays), ...Object.keys(days)].sort()[0] ?? today, [xpDays, days, today]);

  return useMemo(() => {
    if (!profile.examDate) return null;
    const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
    const { progress: bySubject, weak } = subjectProgress(profile.path, best, mistakeItems, course, progress.lessonIds, progress.scores);
    const chosen = profile.subjects.length > 0 ? profile.subjects : getSubjectsForAcademicPath(profile.path, profile.specialization).map((s) => s.id);
    const subjects: PlanSubject[] = chosen.flatMap((id) => {
      const subject = getSubject(id);
      if (!subject) return [];
      const lessons = getCourses(profile.path)
        .filter((c) => c.subjectId === id)
        .flatMap(courseLessons)
        .filter((l) => !progress.lessonIds.includes(l.id))
        .map((l) => ({ id: l.id, title: l.title, minutes: l.minutes }));
      return [{ id, name: subject.name, progress: bySubject[id] ?? 0, weak: weak.includes(id), lessons }];
    });
    return buildExamPlan({
      today,
      examDate: profile.examDate,
      weeklyGoal,
      minutesByDay: minutesByDay(days),
      subjects,
      dueCards: due,
      mistakeCount: resolveMistakes(profile.path, mistakeItems).length,
      hasPapers: getPastPapers(profile.path).length > 0,
      startedOn,
    });
  }, [profile, best, mistakeItems, due, days, weeklyGoal, progress.lessonIds, progress.scores, today, startedOn]);
}

/** Where an item of the plan opens. Null for items with nowhere to go (the exam itself). */
export function planItemHref(item: PlanItem): { pathname: string; params?: Record<string, string> } | null {
  switch (item.kind) {
    case 'lesson':
      return item.lessonId ? { pathname: '/lesson', params: { id: item.lessonId } } : { pathname: '/learn' };
    case 'catchup':
      return item.lessonId ? { pathname: '/lesson', params: { id: item.lessonId } } : { pathname: '/(tabs)/practice' };
    case 'practice':
      return item.subjectId ? { pathname: '/(tabs)/practice' } : { pathname: '/quiz' };
    case 'review':
      return { pathname: '/revise' };
    case 'mistakes':
      return { pathname: '/mistakes' };
    case 'paper':
      return { pathname: '/(tabs)/past-questions' };
    case 'exam':
      return null;
  }
}
