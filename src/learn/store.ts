import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic/types';
import { setPreferredCourse } from '@/content';
import { WEEKLY_GOALS } from '@/data/learn';
import { appStorage } from '@/store/storage';

/** Where the student stopped reading a lesson: the block that starts the section on screen, and its name. */
export interface LessonPlace {
  block: number;
  title: string;
  at: number;
}

/** Places kept: the most recent ones. */
const MAX_PLACES = 50;

/**
 * The student's choices on Learn, kept on this phone: which of their courses they are studying (per path, so changing path
 * and back keeps it), an optional weekly lesson goal, and where they stopped in lessons they have not finished.
 * Choices only, never progress: nothing here can lower XP or finished lessons. Wiped on sign-out with the rest of the student's data.
 */
interface LearnState {
  courseByPath: Partial<Record<AcademicPath, string>>;
  /** Where the student stopped in lessons they have not finished, by lesson id. */
  places: Record<string, LessonPlace>;
  setPlace: (lessonId: string, block: number, title: string) => void;
  clearPlace: (lessonId: string) => void;
  /** Lessons a week the student aims for (one of WEEKLY_GOALS), or 0 when they have not set one. */
  weeklyGoal: number;
  chooseCourse: (path: AcademicPath, courseId: string) => void;
  setWeeklyGoal: (lessons: number) => void;
  /** A unit the student just finished, for Learn's "unit finished" moment (this run only: shown once, then cleared). */
  celebrate: string | null;
  setCelebrate: (unitId: string | null) => void;
  reset: () => void;
}

export const useLearnStore = create<LearnState>()(
  persist(
    (set) => ({
      courseByPath: {},
      places: {},
      setPlace: (lessonId, block, title) =>
        set((s) => {
          const have = s.places[lessonId];
          if (have && have.block === block) return s;
          const next = { ...s.places, [lessonId]: { block, title, at: Date.now() } };
          const ids = Object.keys(next);
          if (ids.length > MAX_PLACES) {
            ids.sort((a, b) => next[a].at - next[b].at)
              .slice(0, ids.length - MAX_PLACES)
              .forEach((id) => delete next[id]);
          }
          return { places: next };
        }),
      clearPlace: (lessonId) =>
        set((s) => {
          if (!s.places[lessonId]) return s;
          const { [lessonId]: _gone, ...rest } = s.places;
          return { places: rest };
        }),
      weeklyGoal: 0,
      celebrate: null,
      setCelebrate: (unitId) => set({ celebrate: unitId }),
      chooseCourse: (path, courseId) => {
        setPreferredCourse(path, courseId);
        set((s) => ({ courseByPath: { ...s.courseByPath, [path]: courseId } }));
      },
      setWeeklyGoal: (lessons) => set({ weeklyGoal: (WEEKLY_GOALS as readonly number[]).includes(lessons) ? lessons : 0 }),
      reset: () => {
        for (const path of Object.keys(useLearnStore.getState().courseByPath) as AcademicPath[]) setPreferredCourse(path, null);
        set({ courseByPath: {}, places: {}, weeklyGoal: 0, celebrate: null });
      },
    }),
    {
      name: 'boshplus-learn',
      storage: createJSONStorage(() => appStorage),
      partialize: ({ courseByPath, weeklyGoal, places }) => ({ courseByPath, weeklyGoal, places }),
      onRehydrateStorage: () => (state) => {
        for (const [path, id] of Object.entries(state?.courseByPath ?? {})) if (typeof id === 'string') setPreferredCourse(path as AcademicPath, id);
      },
    },
  ),
);
