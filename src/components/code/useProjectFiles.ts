import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { clampFile } from '@/studytools/code/edit';
import { useCodeStore } from '@/studytools/code/store';

interface History {
  past: string[];
  future: string[];
  /** When the last undo step was recorded, so a burst of typing is one step. */
  at: number;
}

const MAX_STEPS = 100;
const STEP_GAP_MS = 900;
const SAVE_DELAY_MS = 600;

/**
 * The text of a project's files while the student edits them: the screen works on drafts (fast, no storage writes per
 * keystroke), the store gets the text half a second after typing stops, when the app goes to the background, and when the
 * screen closes. Each file has its own undo history.
 */
export function useProjectFiles(projectId: string) {
  const files = useCodeStore((s) => s.projects[projectId]?.files);
  const updateFile = useCodeStore((s) => s.updateFile);
  const renameInStore = useCodeStore((s) => s.renameFile);

  const [drafts, setDrafts] = useState<Record<string, string>>(() => Object.fromEntries((files ?? []).map((f) => [f.name, f.content])));
  const draftsRef = useRef(drafts);
  const dirty = useRef(new Set<string>());
  const history = useRef<Record<string, History>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saved, setSaved] = useState(true);
  // A counter so undo/redo availability re-renders even though the stacks live in a ref.
  const [, bump] = useState(0);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    dirty.current.forEach((name) => {
      const text = draftsRef.current[name];
      if (text !== undefined) updateFile(projectId, name, text);
    });
    dirty.current.clear();
    setSaved(true);
  }, [projectId, updateFile]);

  const write = useCallback(
    (name: string, text: string) => {
      const clamped = clampFile(text);
      draftsRef.current = { ...draftsRef.current, [name]: clamped };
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
      const current = draftsRef.current[name] ?? '';
      if (text === current) return;
      const h = (history.current[name] ??= { past: [], future: [], at: 0 });
      const now = Date.now();
      if (now - h.at > STEP_GAP_MS || h.past.length === 0) {
        h.past.push(current);
        if (h.past.length > MAX_STEPS) h.past.shift();
      }
      h.at = now;
      h.future = [];
      write(name, text);
      bump((n) => n + 1);
    },
    [write],
  );

  const undo = useCallback(
    (name: string) => {
      const h = history.current[name];
      if (!h || h.past.length === 0) return;
      h.future.push(draftsRef.current[name] ?? '');
      const previous = h.past.pop() as string;
      h.at = 0;
      write(name, previous);
      bump((n) => n + 1);
    },
    [write],
  );

  const redo = useCallback(
    (name: string) => {
      const h = history.current[name];
      if (!h || h.future.length === 0) return;
      h.past.push(draftsRef.current[name] ?? '');
      const next = h.future.pop() as string;
      h.at = 0;
      write(name, next);
      bump((n) => n + 1);
    },
    [write],
  );

  const rename = useCallback(
    (from: string, to: string): boolean => {
      flush();
      if (!renameInStore(projectId, from, to)) return false;
      const { [from]: text, ...rest } = draftsRef.current;
      draftsRef.current = { ...rest, [to.trim()]: text ?? '' };
      setDrafts(draftsRef.current);
      if (history.current[from]) {
        history.current[to.trim()] = history.current[from];
        delete history.current[from];
      }
      return true;
    },
    [flush, projectId, renameInStore],
  );

  /** Replaces a file with text from outside the editor (a reset), as one undoable step. */
  const replaceAll = useCallback(
    (next: Record<string, string>) => {
      Object.entries(next).forEach(([name, text]) => edit(name, text));
      flush();
    },
    [edit, flush],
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
    rename,
    replaceAll,
    flush,
  };
}
