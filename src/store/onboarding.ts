import { appStorage } from './storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { resolveAcademicPath, SETUP_STEP_XP, type ExamFamily, type ExamHorizon, type GceLevel, type JourneyScreen, type JourneyStep, type LevelStatus, type OnboardingDraft } from '@/data/onboarding';

/**
 * The onboarding wizard's answers. This is a DRAFT: it only lives until the account screen turns it
 * into the academic profile (see `draftToProfile`), after which nothing outside onboarding reads it.
 * The app never reads the student's path from here. It is saved on the phone, so a student who leaves part-way
 * through comes back to their answers and the screen they were on; finishing sign-up or signing out clears it.
 */
interface OnboardingState extends OnboardingDraft {
  /** Setup screens already paid out, so going back and forth cannot farm XP. */
  earnedSteps: JourneyStep[];
  /** The profile picture picked before account creation (an `AvatarId`); copied to the student's profile when sign-up finishes. */
  avatar: string | null;
  /** True once the setup XP has been added to the learner's total. */
  granted: boolean;
  /** The journey screen the student last had open, so the intro can bring them back to it. */
  at: JourneyScreen | null;
  /** True after the saved draft has been read, so the intro never offers a fresh start over a pending resume. */
  hydrated: boolean;
  setFamily: (family: ExamFamily) => void;
  setLevel: (level: GceLevel) => void;
  setStatus: (status: LevelStatus) => void;
  setYear: (year: string) => void;
  setSpecialization: (specialization: string) => void;
  setSubjects: (subjects: string[]) => void;
  setAvatar: (avatar: string) => void;
  setExam: (exam: { horizon: ExamHorizon; month?: number; year?: number | null }) => void;
  /** Marks a setup screen as answered; pays out once per screen. */
  earn: (step: JourneyStep) => void;
  markGranted: () => void;
  setAt: (at: JourneyScreen) => void;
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
  avatar: null as string | null,
  at: null as JourneyScreen | null,
};

/** Answers that only made sense on the branch the student has just left. */
const BRANCH_RESET = { level: null, status: null, year: null, specialization: null, examHorizon: null, examYear: null, subjects: [] as string[] };

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...INITIAL,
      hydrated: false,
      setFamily: (family) => set((s) => (s.family === family ? s : { family, ...BRANCH_RESET })),
      setLevel: (level) => set((s) => (s.level === level ? s : { level, status: null, examHorizon: null, examYear: null, subjects: [] })),
      setStatus: (status) => set({ status }),
      setYear: (year) => set({ year }),
      setSpecialization: (specialization) => set((s) => (s.specialization === specialization ? s : { specialization, subjects: [] })),
      setSubjects: (subjects) => set({ subjects }),
      setAvatar: (avatar) => set({ avatar }),
      setExam: ({ horizon, month, year }) =>
        set((s) => ({ examHorizon: horizon, examMonth: month ?? s.examMonth, examYear: year === undefined ? s.examYear : year })),
      earn: (step) => set((s) => (s.earnedSteps.includes(step) ? s : { earnedSteps: [...s.earnedSteps, step] })),
      markGranted: () => set({ granted: true }),
      setAt: (at) => set((s) => (s.at === at ? s : { at })),
      reset: () => set((s) => ({ ...INITIAL, hydrated: s.hydrated })),
      clearAnswers: () => set((s) => ({ ...INITIAL, earnedSteps: s.earnedSteps, granted: s.granted })),
    }),
    {
      name: 'boshplus-onboarding',
      version: 2,
      storage: createJSONStorage(() => appStorage),
      // v1 stored a five-way `path` plus a separate `level`; those answers cannot be mapped safely, so start fresh.
      migrate: (old) => ({ ...INITIAL, granted: !!(old as { granted?: boolean } | null)?.granted }),
      onRehydrateStorage: () => () => useOnboardingStore.setState({ hydrated: true }),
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
        avatar: s.avatar,
        at: s.at,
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
