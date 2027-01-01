import { useCallback, useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic/types';
import { t } from '@/i18n';
import { appStorage } from '@/store/storage';

import { libraryApi, LibraryError, type LibraryPaper } from './api';

/**
 * Every paper of the student's path for the shelf, and the last list we were given, kept on the phone so that the shelf still
 * stands with no connection. Holds only what the library already shows to anyone on that path: nothing about the student.
 */

const PAGE = 50;
/** Asked for at once; past this the shelf shows "More papers". */
const PAGES = 4;

interface ShelfCache {
  path: AcademicPath | null;
  specialty: string | null;
  items: LibraryPaper[];
  keep: (path: AcademicPath, specialty: string | null, items: LibraryPaper[]) => void;
}

export const useShelfCache = create<ShelfCache>()(
  persist(
    (set) => ({
      path: null,
      specialty: null,
      items: [],
      keep: (path, specialty, items) => set({ path, specialty, items: items.slice(0, PAGE * PAGES) }),
    }),
    { name: 'boshplus-paper-shelf', version: 1, storage: createJSONStorage(() => appStorage), partialize: (s) => ({ path: s.path, specialty: s.specialty, items: s.items }) },
  ),
);

export interface Shelf {
  loading: boolean;
  papers: LibraryPaper[];
  error: { code: string; message: string } | null;
  /** The list is the one remembered from last time, because the library could not be reached. */
  remembered: boolean;
  more: (() => void) | null;
  moreBusy: boolean;
  reload: () => void;
}

interface Loaded {
  key: string;
  items: LibraryPaper[];
  next: string | null;
  error: Shelf['error'];
}

const asError = (e: unknown) => (e instanceof LibraryError ? { code: e.code, message: e.message } : { code: 'server', message: t('library.loadFailed') });

async function load(path: AcademicPath, specialty: string | null, from: string | null) {
  const items: LibraryPaper[] = [];
  let next = from;
  for (let i = 0; i < PAGES; i++) {
    const page = await libraryApi.papers(path, specialty ? { specialty } : {}, next, PAGE);
    items.push(...page.items);
    next = page.next;
    if (!next) break;
  }
  return { items, next };
}

export function useShelf(path: AcademicPath, specialty: string | null): Shelf {
  const [retry, setRetry] = useState(0);
  const [list, setList] = useState<Loaded>({ key: '', items: [], next: null, error: null });
  const [moreBusy, setMoreBusy] = useState(false);
  const cache = useShelfCache();
  const key = `${path}|${specialty ?? ''}#${retry}`;
  const loading = list.key !== key;

  useEffect(() => {
    let live = true;
    load(path, specialty, null).then(
      (r) => {
        if (!live) return;
        useShelfCache.getState().keep(path, specialty, r.items);
        setList({ key, ...r, error: null });
      },
      (e) => live && setList({ key, items: [], next: null, error: asError(e) }),
    );
    return () => {
      live = false;
    };
  }, [path, specialty, key]);

  const reload = useCallback(() => setRetry((n) => n + 1), []);
  const more = async () => {
    if (!list.next || moreBusy) return;
    setMoreBusy(true);
    try {
      const r = await load(path, specialty, list.next);
      setList((l) => (l.key === key ? { ...l, items: [...l.items, ...r.items], next: r.next } : l));
    } catch {
      // The button stays, to be tried again.
    } finally {
      setMoreBusy(false);
    }
  };

  // While the library is asked, and when it cannot be reached, the shelf stands as it was last time.
  const known = cache.path === path && cache.specialty === specialty ? cache.items : [];
  const stale = loading || !!list.error;
  return { loading, papers: stale ? known : list.items, error: loading ? null : list.error, remembered: !!list.error && known.length > 0, more: !stale && list.next ? () => void more() : null, moreBusy, reload };
}
