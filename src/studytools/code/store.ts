import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import { clampFile } from './edit';
import { getChallenge, getExercise } from './challenges';
import { getLanguage, type LanguageId } from './languages';
import { getTemplate, type CodeFile } from './templates';

/** What the Code Playground keeps between visits, on this phone only. */

export interface Project {
  id: string;
  name: string;
  language: LanguageId;
  files: CodeFile[];
  /** Text the program reads with input(). */
  stdin: string;
  createdAt: number;
  updatedAt: number;
  /** The template it started from. */
  templateId?: string;
  /** The practice exercise this project is the attempt at. */
  exerciseId?: string;
}

export const MAX_PROJECTS = 40;
export const MIN_FONT = 11;
export const MAX_FONT = 18;
export const DEFAULT_FONT = 13;

/** A file name a student may use: letters, digits, dot, dash, underscore. */
export const validFileName = (name: string): boolean => /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(name);

interface CodeState {
  projects: Record<string, Project>;
  fontSize: number;
  /** Exercises whose tests have all passed. */
  exercisesDone: string[];
  /** Challenges whose XP was paid (once, ever). */
  challengesPaid: string[];
  /** The student has been told Python is downloaded the first time. */
  pythonNoticeSeen: boolean;

  /** Starts a project; null when the phone already holds `MAX_PROJECTS`. */
  createProject: (input: { language: LanguageId; name?: string; files: CodeFile[]; stdin?: string; templateId?: string; exerciseId?: string }) => string | null;
  /** The project for an exercise: the existing attempt, or a new one from the exercise's starter. Null when full. */
  openExercise: (exerciseId: string) => string | null;
  updateFile: (projectId: string, fileName: string, content: string) => void;
  renameFile: (projectId: string, from: string, to: string) => boolean;
  renameProject: (projectId: string, name: string) => void;
  setStdin: (projectId: string, stdin: string) => void;
  /** Puts an exercise back to its starter code. */
  resetExercise: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  setFontSize: (size: number) => void;
  markExerciseDone: (exerciseId: string) => void;
  /** True the first time every exercise of a challenge is done (the caller pays the XP). */
  claimChallenge: (challengeId: string) => boolean;
  acknowledgePython: () => void;
  reset: () => void;
}

const initial = {
  projects: {} as Record<string, Project>,
  fontSize: DEFAULT_FONT,
  exercisesDone: [] as string[],
  challengesPaid: [] as string[],
  pythonNoticeSeen: false,
};

let counter = 0;
const newId = () => {
  counter += 1;
  return `p${Date.now().toString(36)}${counter.toString(36)}`;
};

export const useCodeStore = create<CodeState>()(
  persist(
    (set, get) => ({
      ...initial,

      createProject: ({ language, name, files, stdin, templateId, exerciseId }) => {
        if (Object.keys(get().projects).length >= MAX_PROJECTS) return null;
        const id = newId();
        const now = Date.now();
        const fallback = getTemplate(templateId ?? '')?.title ?? getLanguage(language)?.name ?? 'Project';
        const project: Project = {
          id,
          name: (name ?? fallback).trim().slice(0, 40) || 'Project',
          language,
          files: files.map((f) => ({ name: f.name, content: clampFile(f.content) })),
          stdin: stdin ?? '',
          createdAt: now,
          updatedAt: now,
          templateId,
          exerciseId,
        };
        set((s) => ({ projects: { ...s.projects, [id]: project } }));
        return id;
      },

      openExercise: (exerciseId) => {
        const found = getExercise(exerciseId);
        if (!found) return null;
        const existing = Object.values(get().projects).find((p) => p.exerciseId === exerciseId);
        if (existing) return existing.id;
        const { challenge, exercise } = found;
        return get().createProject({ language: challenge.language, name: exercise.title, files: exercise.starter, stdin: exercise.tests?.[0]?.stdin, exerciseId });
      },

      updateFile: (projectId, fileName, content) =>
        set((s) => {
          const p = s.projects[projectId];
          if (!p) return s;
          const text = clampFile(content);
          if (p.files.find((f) => f.name === fileName)?.content === text) return s;
          const files = p.files.map((f) => (f.name === fileName ? { ...f, content: text } : f));
          return { projects: { ...s.projects, [projectId]: { ...p, files, updatedAt: Date.now() } } };
        }),

      renameFile: (projectId, from, to) => {
        const p = get().projects[projectId];
        const name = to.trim();
        if (!p || !validFileName(name) || (name !== from && p.files.some((f) => f.name === name))) return false;
        set((s) => ({
          projects: { ...s.projects, [projectId]: { ...p, files: p.files.map((f) => (f.name === from ? { ...f, name } : f)), updatedAt: Date.now() } },
        }));
        return true;
      },

      renameProject: (projectId, name) =>
        set((s) => {
          const p = s.projects[projectId];
          const clean = name.trim().slice(0, 40);
          if (!p || clean === '') return s;
          return { projects: { ...s.projects, [projectId]: { ...p, name: clean, updatedAt: Date.now() } } };
        }),

      setStdin: (projectId, stdin) =>
        set((s) => {
          const p = s.projects[projectId];
          if (!p || p.stdin === stdin) return s;
          return { projects: { ...s.projects, [projectId]: { ...p, stdin: stdin.slice(0, 2000) } } };
        }),

      resetExercise: (projectId) =>
        set((s) => {
          const p = s.projects[projectId];
          const found = p?.exerciseId ? getExercise(p.exerciseId) : undefined;
          if (!p || !found) return s;
          return { projects: { ...s.projects, [projectId]: { ...p, files: found.exercise.starter.map((f) => ({ ...f })), updatedAt: Date.now() } } };
        }),

      deleteProject: (projectId) =>
        set((s) => {
          if (!s.projects[projectId]) return s;
          const { [projectId]: _gone, ...rest } = s.projects;
          return { projects: rest };
        }),

      setFontSize: (size) => set({ fontSize: Math.max(MIN_FONT, Math.min(MAX_FONT, Math.round(size))) }),

      markExerciseDone: (exerciseId) => set((s) => (s.exercisesDone.includes(exerciseId) ? s : { exercisesDone: [...s.exercisesDone, exerciseId] })),

      claimChallenge: (challengeId) => {
        const s = get();
        const challenge = getChallenge(challengeId);
        if (!challenge || s.challengesPaid.includes(challengeId)) return false;
        if (!challenge.exercises.every((e) => s.exercisesDone.includes(e.id))) return false;
        set({ challengesPaid: [...s.challengesPaid, challengeId] });
        return true;
      },

      acknowledgePython: () => set({ pythonNoticeSeen: true }),

      reset: () => set({ ...initial, projects: {}, exercisesDone: [], challengesPaid: [] }),
    }),
    {
      name: 'boshplus-code-playground',
      version: 1,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({
        projects: s.projects,
        fontSize: s.fontSize,
        exercisesDone: s.exercisesDone,
        challengesPaid: s.challengesPaid,
        pythonNoticeSeen: s.pythonNoticeSeen,
      }),
    },
  ),
);

/** Projects, most recently changed first. */
export const sortedProjects = (projects: Record<string, Project>): Project[] => Object.values(projects).sort((a, b) => b.updatedAt - a.updatedAt);

/** How many exercises of a challenge are done. */
export const challengeProgress = (challengeId: string, done: readonly string[]): { done: number; total: number } => {
  const c = getChallenge(challengeId);
  const total = c?.exercises.length ?? 0;
  return { done: c ? c.exercises.filter((e) => done.includes(e.id)).length : 0, total };
};

/** The first exercise of a challenge not yet passed (the last one when all are). */
export function nextExercise(challengeId: string, done: readonly string[]): string | null {
  const c = getChallenge(challengeId);
  if (!c) return null;
  return (c.exercises.find((e) => !done.includes(e.id)) ?? c.exercises[c.exercises.length - 1]).id;
}
