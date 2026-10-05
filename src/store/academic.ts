import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isAcademicPath, sanitizeSubjects, type AcademicPath, type AcademicProfile } from '@/academic';

interface AcademicState {
  /** The student's one academic profile. Null only before onboarding finishes. */
  profile: AcademicProfile | null;
  /** Counts committed path changes; screens use it as a cache epoch / React key. */
  epoch: number;
  hydrated: boolean;
  /** Replaces the whole profile. Prefer `changeAcademicPath` (academic/switch) for path changes: it also clears stale state. */
  commit: (profile: AcademicProfile) => void;
  setSubjects: (subjects: string[]) => void;
  setExamDate: (examDate: string | undefined) => void;
  setStudyGoal: (studyGoal: number | undefined) => void;
}

/** Drops anything that is not valid for the profile's own path, so a stored profile can never contradict itself. */
export function normaliseProfile(profile: AcademicProfile): AcademicProfile {
  return { ...profile, subjects: sanitizeSubjects(profile.path, profile.subjects, profile.specialization) };
}

export const useAcademicStore = create<AcademicState>()(
  persist(
    (set) => ({
      profile: null,
      epoch: 0,
      hydrated: false,
      commit: (profile) => set((s) => ({ profile: normaliseProfile(profile), epoch: s.epoch + 1 })),
      setSubjects: (subjects) => set((s) => (s.profile ? { profile: normaliseProfile({ ...s.profile, subjects }) } : s)),
      setExamDate: (examDate) => set((s) => (s.profile ? { profile: { ...s.profile, examDate } } : s)),
      setStudyGoal: (studyGoal) => set((s) => (s.profile ? { profile: { ...s.profile, studyGoal } } : s)),
    }),
    {
      name: 'boshplus-academic',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ profile: s.profile, epoch: s.epoch }),
      // A stored profile with an unknown path (an old build, a hand-edited value) is discarded rather than guessed at.
      merge: (persisted, current) => {
        const stored = (persisted as Partial<AcademicState> | undefined)?.profile;
        const valid = stored && isAcademicPath(stored.path) ? normaliseProfile(stored) : null;
        return { ...current, profile: valid, epoch: valid ? ((persisted as Partial<AcademicState>).epoch ?? 0) : 0 };
      },
      onRehydrateStorage: () => () => useAcademicStore.setState({ hydrated: true }),
    },
  ),
);

/** The student's academic profile. Every screen that shows content reads it from here. */
export function useAcademicProfile(): AcademicProfile {
  const profile = useAcademicStore((s) => s.profile);
  if (!profile) throw new Error('No academic profile: this screen is only reachable after onboarding');
  return profile;
}

/** Shortcut for `useAcademicProfile().path`. */
export const useAcademicPath = (): AcademicPath => useAcademicProfile().path;
