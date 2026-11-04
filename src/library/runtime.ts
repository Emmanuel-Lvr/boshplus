import { useEffect, useState } from 'react';
import { create } from 'zustand';

import type { AcademicPath } from '@/academic/types';
import { t } from '@/i18n';

import { libraryApi } from './api';
import { libraryDb, type LocalPaper, type QueueItem } from './db';
import { createDownloadManager, type DownloadManager, type DownloadProgress } from './manager';
import { openLibraryDb } from './openDb';

/**
 * The library as the app uses it: one download manager on expo-sqlite and the documents folder, started once, plus a small
 * in-memory store so screens show live progress. expo-sqlite (openDb.ts) and expo-file-system are only loaded when the library is first
 * used, so code that merely wipes or switches paths (and the tests that cover it) never opens a database it does not need.
 */

interface LiveState {
  /** Bumped whenever the library or the queue changed: lists read again. */
  version: number;
  /** Bytes received so far, by paper id, while it downloads. */
  progress: Record<string, DownloadProgress>;
}

export const useLibraryLive = create<LiveState>()(() => ({ version: 0, progress: {} }));

const bump = () => useLibraryLive.setState((s) => ({ version: s.version + 1 }));
let lastProgressAt = 0;
const setProgress = (paperId: string, p: DownloadProgress | null) => {
  // At most a few updates a second: a slow phone must not spend its time redrawing a progress bar.
  const t = Date.now();
  if (p && p.bytesWritten < p.totalBytes && t - lastProgressAt < 200) return;
  lastProgressAt = t;
  useLibraryLive.setState((s) => {
    const { [paperId]: _old, ...rest } = s.progress;
    return { progress: p ? { ...rest, [paperId]: p } : rest };
  });
};

let starting: Promise<DownloadManager> | null = null;

/** The one download manager, recovered and running. */
export function libraryManager(): Promise<DownloadManager> {
  if (!starting) {
    starting = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, see above
      const { expoLibraryFiles } = require('./files') as typeof import('./files');
      const manager = createDownloadManager({ db: libraryDb(await openLibraryDb()), files: expoLibraryFiles, api: libraryApi, onChange: bump, onProgress: setProgress });
      await manager.recover();
      return manager;
    })();
    starting.catch((error) => {
      console.warn('[library] could not start', error instanceof Error ? error.message : error);
      starting = null;
    });
  }
  return starting;
}

/** Free space on the phone, in bytes, or null when the phone does not say (loads the file system on first use, as above). */
export function freeSpace(): number | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, see above
    return (require('./files') as typeof import('./files')).expoLibraryFiles.freeBytes();
  } catch {
    return null;
  }
}

/** Signing out or another student signing in: every downloaded paper and the queue leave this phone. */
export function wipeLibrary(): void {
  // Delete the files at once even if the database cannot be opened; `recover` drops rows whose file has gone.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, see above
    (require('./files') as typeof import('./files')).expoLibraryFiles.removeAll();
  } catch {
    // Nothing on this phone.
  }
  libraryManager().then((m) => m.clearAll(), () => undefined);
}

/** The academic path changed: other paths' downloads go, like the rest of the old path's content. */
export function keepLibraryPath(path: AcademicPath): void {
  libraryManager().then((m) => m.keepOnly(path), () => undefined);
}

/** This path's downloaded papers and download queue, kept current. `ready` is false until the first read. */
export function useLocalLibrary(path: AcademicPath): { ready: boolean; papers: LocalPaper[]; queue: QueueItem[]; error: string | null } {
  const version = useLibraryLive((s) => s.version);
  const [state, setState] = useState<{ ready: boolean; papers: LocalPaper[]; queue: QueueItem[]; error: string | null }>({ ready: false, papers: [], queue: [], error: null });
  useEffect(() => {
    let live = true;
    libraryManager()
      .then(async (m) => {
        const [papers, queue] = await Promise.all([m.listLocal(path), m.queue(path)]);
        if (live) setState({ ready: true, papers, queue, error: null });
      })
      .catch(() => live && setState((s) => ({ ...s, ready: true, error: t('library.downloadsBroken') })));
    return () => {
      live = false;
    };
  }, [path, version]);
  return state;
}
