import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic/types';
import { setPreferredCourse } from '@/content';
import { WEEKLY_GOALS } from '@/data/learn';
import { appStorage } from '@/store/storage';

/**
 * The student's choices on Learn, kept on this phone: which of their courses they are studying (per path, so changing path
 * and back keeps it), and an optional weekly lesson goal. Choices only, never progress: nothing here can lower XP or finished
 * lessons. Wiped on sign-out with the rest of the student's data.
 */
interface LearnState {
  courseByPath: Partial<Record<AcademicPath, string>>;
  /** Lessons a week the student aims for (one of WEEKLY_GOALS), or 0 when they have not set one. */
  weeklyGoal: number;
  chooseCourse: (path: AcademicPath, courseId: string) => void;
  setWeeklyGoal: (lessons: number) => void;
  reset: () => void;
}

export const useLearnStore = create<LearnState>()(
  persist(
    (set) => ({
      courseByPath: {},
      weeklyGoal: 0,
      chooseCourse: (path, courseId) => {
        setPreferredCourse(path, courseId);
        set((s) => ({ courseByPath: { ...s.courseByPath, [path]: courseId } }));
      },
      setWeeklyGoal: (lessons) => set({ weeklyGoal: (WEEKLY_GOALS as readonly number[]).includes(lessons) ? lessons : 0 }),
      reset: () => {
        for (const path of Object.keys(useLearnStore.getState().courseByPath) as AcademicPath[]) setPreferredCourse(path, null);
        set({ courseByPath: {}, weeklyGoal: 0 });
      },
    }),
    {
      name: 'boshplus-learn',
      storage: createJSONStorage(() => appStorage),
      partialize: ({ courseByPath, weeklyGoal }) => ({ courseByPath, weeklyGoal }),
      onRehydrateStorage: () => (state) => {
        for (const [path, id] of Object.entries(state?.courseByPath ?? {})) if (typeof id === 'string') setPreferredCourse(path as AcademicPath, id);
      },
    },
  ),
);
