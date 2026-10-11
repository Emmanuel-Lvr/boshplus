import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/store/storage';

import { clampFile } from './edit';
import type { CodeFile } from './examples';
import { getLanguage, isLanguageId, type LanguageId } from './languages';

/** What BoshPlus Codes keeps between visits, on this phone only. */

export interface Program {
  id: string;
  name: string;
  language: LanguageId;
  files: CodeFile[];
  /** What input() / prompt() reads, one answer per line. */
  input: string;
  createdAt: number;
  updatedAt: number;
}

export const MAX_PROGRAMS = 40;

export type TextSize = 'small' | 'medium' | 'large';
/** Code text size in points for each setting. */
export const TEXT_SIZES: Record<TextSize, number> = { small: 13, medium: 15, large: 18 };

interface CodeState {
  programs: Record<string, Program>;
  /** The student has been told Python is downloaded the first time they run it. */
  pythonNoticeSeen: boolean;
  /** How big the code is drawn. */
  textSize: TextSize;

  /** Starts a program; null when the phone already holds `MAX_PROGRAMS`. */
  create: (input: { language: LanguageId; name?: string; files: CodeFile[]; input?: string }) => string | null;
  updateFile: (id: string, fileName: string, content: string) => void;
  /** Replaces every file at once (loading an example into an open program). */
  replaceFiles: (id: string, files: CodeFile[], input?: string) => void;
  rename: (id: string, name: string) => void;
  setInput: (id: string, input: string) => void;
  remove: (id: string) => void;
  acknowledgePython: () => void;
  setTextSize: (size: TextSize) => void;
  reset: () => void;
}

let counter = 0;
const newId = () => {
  counter += 1;
  return `p${Date.now().toString(36)}${counter.toString(36)}`;
};

const cleanName = (name: string) => name.trim().slice(0, 40);

export const useCodeStore = create<CodeState>()(
  persist(
    (set, get) => ({
      programs: {},
      pythonNoticeSeen: false,
      textSize: 'medium',

      create: ({ language, name, files, input }) => {
        if (Object.keys(get().programs).length >= MAX_PROGRAMS) return null;
        const id = newId();
        const now = Date.now();
        // Two programs with the same name are hard to tell apart in the list: number the newer one ("Hello, C 2").
        const wanted = cleanName(name ?? '') || `My ${getLanguage(language)?.name ?? 'program'}`;
        const taken = new Set(Object.values(get().programs).map((p) => p.name));
        let unique = wanted;
        for (let n = 2; taken.has(unique); n += 1) unique = `${wanted.slice(0, 40 - String(n).length - 1)} ${n}`;
        const program: Program = {
          id,
          name: unique,
          language,
          files: files.map((f) => ({ name: f.name, content: clampFile(f.content) })),
          input: input ?? '',
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ programs: { ...s.programs, [id]: program } }));
        return id;
      },

      updateFile: (id, fileName, content) =>
        set((s) => {
          const p = s.programs[id];
          if (!p) return s;
          const text = clampFile(content);
          if (p.files.find((f) => f.name === fileName)?.content === text) return s;
          return { programs: { ...s.programs, [id]: { ...p, files: p.files.map((f) => (f.name === fileName ? { ...f, content: text } : f)), updatedAt: Date.now() } } };
        }),

      replaceFiles: (id, files, input) =>
        set((s) => {
          const p = s.programs[id];
          if (!p) return s;
          return {
            programs: {
              ...s.programs,
              [id]: { ...p, files: files.map((f) => ({ name: f.name, content: clampFile(f.content) })), input: input ?? p.input, updatedAt: Date.now() },
            },
          };
        }),

      rename: (id, name) =>
        set((s) => {
          const p = s.programs[id];
          const clean = cleanName(name);
          if (!p || clean === '') return s;
          return { programs: { ...s.programs, [id]: { ...p, name: clean, updatedAt: Date.now() } } };
        }),

      setInput: (id, input) =>
        set((s) => {
          const p = s.programs[id];
          if (!p || p.input === input) return s;
          return { programs: { ...s.programs, [id]: { ...p, input: input.slice(0, 2000) } } };
        }),

      remove: (id) =>
        set((s) => {
          if (!s.programs[id]) return s;
          const { [id]: _gone, ...rest } = s.programs;
          return { programs: rest };
        }),

      acknowledgePython: () => set({ pythonNoticeSeen: true }),

      setTextSize: (textSize) => set({ textSize }),

      reset: () => set({ programs: {}, pythonNoticeSeen: false, textSize: 'medium' }),
    }),
    {
      name: 'boshplus-code-playground',
      version: 2,
      storage: createJSONStorage(() => appStorage),
      partialize: (s) => ({ programs: s.programs, pythonNoticeSeen: s.pythonNoticeSeen, textSize: s.textSize }),
      // Version 1 called these "projects" and could hold languages that never ran: keep what still works.
      migrate: (old) => {
        const previous = (old ?? {}) as { projects?: Record<string, Record<string, unknown>>; programs?: Record<string, Program>; pythonNoticeSeen?: boolean; textSize?: TextSize };
        const programs: Record<string, Program> = { ...(previous.programs ?? {}) };
        Object.values(previous.projects ?? {}).forEach((p) => {
          if (!isLanguageId(p.language as string) || !Array.isArray(p.files) || typeof p.id !== 'string') return;
          programs[p.id] = {
            id: p.id,
            name: String(p.name ?? 'My program'),
            language: p.language as LanguageId,
            files: (p.files as CodeFile[]).map((f) => ({ name: String(f.name), content: String(f.content) })),
            input: typeof p.stdin === 'string' ? p.stdin : '',
            createdAt: Number(p.createdAt) || Date.now(),
            updatedAt: Number(p.updatedAt) || Date.now(),
          };
        });
        return { programs, pythonNoticeSeen: Boolean(previous.pythonNoticeSeen), textSize: previous.textSize ?? 'medium' } as never;
      },
    },
  ),
);

/** Programs, most recently changed first. */
export const sortedPrograms = (programs: Record<string, Program>): Program[] => Object.values(programs).sort((a, b) => b.updatedAt - a.updatedAt);
