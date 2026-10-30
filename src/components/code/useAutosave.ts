import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { clampFile } from '@/studytools/code/edit';
import type { CodeFile } from '@/studytools/code/examples';
import { useCodeStore } from '@/studytools/code/store';

const SAVE_DELAY_MS = 600;
const STEP_GAP_MS = 900;
const MAX_STEPS = 100;

interface History {
  past: string[];
  future: string[];
  /** When the last undo step was recorded, so a burst of typing is one step. */
  at: number;
}

/**
 * The text of a program's files while the student edits them. The screen works on drafts (fast, no storage write per
 * keystroke); the store gets the text 0.6 s after typing stops, when the app goes to the background, and when the screen closes.
 * Each file has its own undo history, and a burst of typing is one step.
 */
export function useAutosave(programId: string) {
  const stored = useCodeStore((s) => s.programs[programId]?.files);
  const updateFile = useCodeStore((s) => s.updateFile);
  const replaceFiles = useCodeStore((s) => s.replaceFiles);

  const [drafts, setDrafts] = useState<Record<string, string>>(() => Object.fromEntries((stored ?? []).map((f) => [f.name, f.content])));
  const draftsRef = useRef(drafts);
  const dirty = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const history = useRef<Record<string, History>>({});
  const [saved, setSaved] = useState(true);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    dirty.current.forEach((name) => {
      const text = draftsRef.current[name];
      if (text !== undefined) updateFile(programId, name, text);
    });
    dirty.current.clear();
    setSaved(true);
  }, [programId, updateFile]);

  const write = useCallback(
    (name: string, text: string) => {
      draftsRef.current = { ...draftsRef.current, [name]: text };
      setDrafts(draftsRef.current);
      dirty.current.add(name);
      setSaved(false);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  const edit = useCallback(
    (name: string, text: string) => {
      const clamped = clampFile(text);
      const current = draftsRef.current[name] ?? '';
      if (current === clamped) return;
      const h = (history.current[name] ??= { past: [], future: [], at: 0 });
      const now = Date.now();
      if (now - h.at > STEP_GAP_MS || h.past.length === 0) {
        h.past.push(current);
        if (h.past.length > MAX_STEPS) h.past.shift();
      }
      h.at = now;
      h.future = [];
      write(name, clamped);
    },
    [write],
  );

  const undo = useCallback(
    (name: string) => {
      const h = history.current[name];
      if (!h || h.past.length === 0) return;
      h.future.push(draftsRef.current[name] ?? '');
      h.at = 0;
      write(name, h.past.pop() as string);
    },
    [write],
  );

  const redo = useCallback(
    (name: string) => {
      const h = history.current[name];
      if (!h || h.future.length === 0) return;
      h.past.push(draftsRef.current[name] ?? '');
      h.at = 0;
      write(name, h.future.pop() as string);
    },
    [write],
  );

  /** Swaps every file for new ones (an example) and saves at once. */
  const load = useCallback(
    (files: CodeFile[], input?: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      dirty.current.clear();
      history.current = {};
      draftsRef.current = Object.fromEntries(files.map((f) => [f.name, clampFile(f.content)]));
      setDrafts(draftsRef.current);
      replaceFiles(programId, files, input);
      setSaved(true);
    },
    [programId, replaceFiles],
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  return {
    drafts,
    saved,
    edit,
    undo,
    redo,
    canUndo: (name: string) => (history.current[name]?.past.length ?? 0) > 0,
    canRedo: (name: string) => (history.current[name]?.future.length ?? 0) > 0,
    load,
    flush,
  };
}
