import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { dueCelebration } from '@/lib/goal-celebration';
import { dayKey } from '@/lib/progress';
import { sendGoalReached } from '@/notifications/milestones';
import { minutesByDay, useStudyLog } from '@/store/studyLog';

/** Home waits this long after it appears, so the celebration rises over a screen the student has already seen. */
const DELAY_MS = 900;

/**
 * Shows the goal / best-day celebration when the student is back on Home and one is due. It is claimed before it opens, so it
 * is never shown twice (a second phone sees the claim through sync). Used by Home only: never in the middle of a lesson or quiz.
 */
export function useGoalCelebration(): void {
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        const { days, weeklyGoal, celebrated, claim } = useStudyLog.getState();
        const due = dueCelebration({ today: dayKey(), minutesByDay: minutesByDay(days), weeklyGoal, celebrated });
        if (!due) return;
        claim(due);
        sendGoalReached(due.week, due.minutes, due.goal);
        const params = { kind: 'goal', minutes: String(due.minutes), goal: String(due.goal) };
        router.push({ pathname: '/goal-celebration', params } as never);
      }, DELAY_MS);
      return () => clearTimeout(timer);
    }, [router]),
  );
}
