import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { SETUP_STEP_XP, type ExamHorizon, type GceLevel, type JourneyStep, type LearningPath, type LevelStatus } from '@/data/onboarding';

interface OnboardingState {
  path: LearningPath | null;
  level: GceLevel | null;
  status: LevelStatus | null;
  /** Year / form id from the "Which year are you in?" screen. */
  year: string | null;
  examHorizon: ExamHorizon | null;
  /** 0-based month of the target exam session. */
  examMonth: number;
  examYear: number | null;
  /** Setup screens already paid out, so going back and forth cannot farm XP. */
  earnedSteps: JourneyStep[];
  /** True once the setup XP has been added to the learner's total. */
  granted: boolean;
  setPath: (path: LearningPath) => void;
  setLevel: (level: GceLevel) => void;
  setStatus: (status: LevelStatus) => void;
  setYear: (year: string) => void;
  setExam: (exam: { horizon: ExamHorizon; month?: number; year?: number | null }) => void;
  /** Marks a setup screen as answered; pays out once per screen. */
  earn: (step: JourneyStep) => void;
  markGranted: () => void;
  /** Starts personalisation from scratch (a new account on this device). */
  reset: () => void;
}

const INITIAL = {
  path: null,
  level: null,
  status: null,
  year: null,
  examHorizon: null,
  examMonth: 5,
  examYear: null,
  earnedSteps: [] as JourneyStep[],
  granted: false,
};

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      path: null,
      level: null,
      status: null,
      year: null,
      examHorizon: null,
      examMonth: 5,
      examYear: null,
      earnedSteps: [],
      granted: false,
      // Changing the path clears answers that only made sense on the old branch.
      setPath: (path) =>
        set((s) => (s.path === path ? s : { path, level: null, status: null, year: null, examHorizon: null, examYear: null })),
      setLevel: (level) => set((s) => (s.level === level ? s : { level, status: null, examHorizon: null, examYear: null })),
      setStatus: (status) => set({ status }),
      setYear: (year) => set({ year }),
      setExam: ({ horizon, month, year }) =>
        set((s) => ({ examHorizon: horizon, examMonth: month ?? s.examMonth, examYear: year === undefined ? s.examYear : year })),
      earn: (step) => set((s) => (s.earnedSteps.includes(step) ? s : { earnedSteps: [...s.earnedSteps, step] })),
      markGranted: () => set({ granted: true }),
      reset: () => set(INITIAL),
    }),
    {
      name: 'boshplus-onboarding',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ setPath: _a, setLevel: _b, setStatus: _c, setYear: _d, setExam: _e, earn: _f, markGranted: _g, reset: _h, ...rest }) => rest,
    },
  ),
);

/** XP collected so far on the setup screens. */
export const useSetupXp = () => useOnboardingStore((s) => s.earnedSteps.length * SETUP_STEP_XP);
