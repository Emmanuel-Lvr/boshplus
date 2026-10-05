import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { resolveAcademicPath, SETUP_STEP_XP, type ExamFamily, type ExamHorizon, type GceLevel, type JourneyStep, type LevelStatus, type OnboardingDraft } from '@/data/onboarding';

/**
 * The onboarding wizard's answers. This is a DRAFT: it only lives until the account screen turns it
 * into the academic profile (see `draftToProfile`), after which nothing outside onboarding reads it.
 * The app never reads the student's path from here.
 */
interface OnboardingState extends OnboardingDraft {
  /** Setup screens already paid out, so going back and forth cannot farm XP. */
  earnedSteps: JourneyStep[];
  /** True once the setup XP has been added to the learner's total. */
  granted: boolean;
  setFamily: (family: ExamFamily) => void;
  setLevel: (level: GceLevel) => void;
  setStatus: (status: LevelStatus) => void;
  setYear: (year: string) => void;
  setSpecialization: (specialization: string) => void;
  setSubjects: (subjects: string[]) => void;
  setExam: (exam: { horizon: ExamHorizon; month?: number; year?: number | null }) => void;
  /** Marks a setup screen as answered; pays out once per screen. */
  earn: (step: JourneyStep) => void;
  markGranted: () => void;
  /** Starts personalisation from scratch. */
  reset: () => void;
  /** Forgets the answers once they have become the academic profile. The XP bookkeeping stays, so setup XP is never paid twice. */
  clearAnswers: () => void;
}

const INITIAL = {
  family: null,
  level: null,
  status: null,
  year: null,
  specialization: null,
  examHorizon: null,
  examMonth: 5,
  examYear: null,
  subjects: [] as string[],
  earnedSteps: [] as JourneyStep[],
  granted: false,
};

/** Answers that only made sense on the branch the student has just left. */
const BRANCH_RESET = { level: null, status: null, year: null, specialization: null, examHorizon: null, examYear: null, subjects: [] as string[] };

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...INITIAL,
      setFamily: (family) => set((s) => (s.family === family ? s : { family, ...BRANCH_RESET })),
      setLevel: (level) => set((s) => (s.level === level ? s : { level, status: null, examHorizon: null, examYear: null, subjects: [] })),
      setStatus: (status) => set({ status }),
      setYear: (year) => set({ year }),
      setSpecialization: (specialization) => set((s) => (s.specialization === specialization ? s : { specialization, subjects: [] })),
      setSubjects: (subjects) => set({ subjects }),
      setExam: ({ horizon, month, year }) =>
        set((s) => ({ examHorizon: horizon, examMonth: month ?? s.examMonth, examYear: year === undefined ? s.examYear : year })),
      earn: (step) => set((s) => (s.earnedSteps.includes(step) ? s : { earnedSteps: [...s.earnedSteps, step] })),
      markGranted: () => set({ granted: true }),
      reset: () => set(INITIAL),
      clearAnswers: () => set((s) => ({ ...INITIAL, earnedSteps: s.earnedSteps, granted: s.granted })),
    }),
    {
      name: 'boshplus-onboarding',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      // v1 stored a five-way `path` plus a separate `level`; those answers cannot be mapped safely, so start fresh.
      migrate: (old) => ({ ...INITIAL, granted: !!(old as { granted?: boolean } | null)?.granted }),
      partialize: (s) => ({
        family: s.family,
        level: s.level,
        status: s.status,
        year: s.year,
        specialization: s.specialization,
        examHorizon: s.examHorizon,
        examMonth: s.examMonth,
        examYear: s.examYear,
        subjects: s.subjects,
        earnedSteps: s.earnedSteps,
        granted: s.granted,
      }),
    },
  ),
);

/** XP collected so far on the setup screens. */
export const useSetupXp = () => useOnboardingStore((s) => s.earnedSteps.length * SETUP_STEP_XP);

/** The path the wizard's answers lead to so far (null until it is decided). Only for onboarding screens. */
export const useDraftPath = () => useOnboardingStore((s) => resolveAcademicPath(s));

/** The wizard's answers as a plain draft object. */
export const getOnboardingDraft = (): OnboardingDraft => {
  const s = useOnboardingStore.getState();
  return { family: s.family, level: s.level, status: s.status, year: s.year, specialization: s.specialization, examHorizon: s.examHorizon, examMonth: s.examMonth, examYear: s.examYear, subjects: s.subjects };
};
