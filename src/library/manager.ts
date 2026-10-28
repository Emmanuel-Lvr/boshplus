import type { AcademicPath } from '@/academic/types';

import { LibraryError, type LibraryApi, type LibraryPaper } from './api';
import type { LibraryDb, LocalPaper, QueueItem } from './db';

/**
 * Downloads past-paper PDFs one at a time, so they can be read with no connection.
 *
 * The rules that keep a phone's library sound, whatever happens (no signal, app killed, phone full):
 *   - A file is downloaded under a temporary name in a separate folder. Only when it is complete AND its size and md5 match
 *     what the server said is it renamed into the library (same folder tree, so the rename is atomic) and recorded in
 *     SQLite, and the queue entry removed in the same transaction. A `local_papers` row therefore never points at half a file.
 *   - A newer version gets a new file name; the old file is deleted only after the database points at the new one.
 *   - On start (`recover`), interrupted downloads go back in the queue, temporary files are deleted, files no row points at
 *     are deleted, and rows whose file has gone are dropped.
 *   - Network and server trouble is retried by itself after 5 s, 15 s, 45 s, 2 min 15 s; then the paper waits for the
 *     student to press Retry. Things only the student can fix (Premium, space, a removed paper) are not retried.
 *
 * Everything that touches the phone is passed in (`ManagerDeps`), so the rules are tested without a phone.
 */

export interface DownloadProgress {
  bytesWritten: number;
  totalBytes: number;
}

export interface LibraryFiles {
  /** Creates the library and temporary folders if they are missing. */
  ensureDirs(): void;
  /** The library file name for a version of a paper. */
  finalName(paperId: string, version: number): string;
  /** A fresh temporary file name for one download attempt. */
  tempName(paperId: string): string;
  exists(name: string): boolean;
  size(name: string): number | null;
  md5(name: string): Promise<string | null>;
  remove(name: string): void;
  /** Renames a finished temporary file into the library, replacing a file of the same name. */
  promote(tempName: string, finalName: string): void;
  /** Library file names (not temporary ones). */
  list(): string[];
  /** Temporary file names. */
  listTemp(): string[];
  /** Free space on the phone in bytes, or null when it cannot be told. */
  freeBytes(): number | null;
  download(url: string, tempName: string, options: { onProgress: (p: DownloadProgress) => void; signal: AbortSignal }): Promise<void>;
  /** A URI the PDF reader can open. */
  uri(name: string): string;
  /** Deletes every library and temporary file. */
  removeAll(): void;
}

export interface ManagerDeps {
  db: LibraryDb;
  files: LibraryFiles;
  api: Pick<LibraryApi, 'link'>;
  now?: () => number;
  /** Runs `fn` after `ms`; returns a cancel function. */
  later?: (fn: () => void, ms: number) => () => void;
  /** Something changed: a list on screen should read again. */
  onChange?: () => void;
  onProgress?: (paperId: string, progress: DownloadProgress | null) => void;
}

export const RETRY_DELAYS_MS = [5_000, 15_000, 45_000, 135_000];
/** Room left free on the phone besides the PDF itself. */
export const SPACE_MARGIN_BYTES = 25 * 1024 * 1024;

class DownloadFailure extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/** Turns anything that went wrong into a message for the student, and whether waiting and trying again could help. */
export function describeFailure(error: unknown): { message: string; retryable: boolean } {
  if (error instanceof DownloadFailure) return { message: error.message, retryable: error.retryable };
  if (error instanceof LibraryError) {
    switch (error.code) {
      case 'premium_required':
        return { message: 'This paper is part of Premium.', retryable: false };
      case 'not_found':
        return { message: 'This paper is no longer in the library.', retryable: false };
      case 'unauthorized':
        return { message: 'Please sign in again, then retry.', retryable: false };
      case 'offline':
        return { message: 'Waiting for a connection.', retryable: true };
      case 'rate_limited':
        return { message: 'Too many downloads at once. It will try again shortly.', retryable: true };
      default:
        return { message: error.status >= 500 ? 'The library is busy. It will try again shortly.' : error.message, retryable: error.status >= 500 };
    }
  }
  if (error instanceof Error && error.name === 'AbortError') return { message: 'Cancelled.', retryable: false };
  return { message: 'The download stopped. It will try again shortly.', retryable: true };
}

export function createDownloadManager(deps: ManagerDeps) {
  const { db, files, api } = deps;
  const now = deps.now ?? Date.now;
  const later = deps.later ?? ((fn, ms) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  });
  const changed = () => deps.onChange?.();

  let active: { paperId: string; controller: AbortController; temp: string | null } | null = null;
  let pumping: Promise<void> | null = null;
  let cancelWake: (() => void) | null = null;
  let stopped = false;

  const safeRemove = (name: string | null) => {
    if (!name) return;
    try {
      files.remove(name);
    } catch {
      // Already gone.
    }
  };

  /** One download, start to finish. Throws on failure; the caller decides about retrying. */
  async function downloadOne(item: QueueItem, controller: AbortController): Promise<void> {
    // A fresh signed link, and the server's current idea of the file (it may have a newer version than the list had).
    const link = await api.link(item.academicPath, item.paper.id);
    if (controller.signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    const paper: LibraryPaper = link.paper;
    await db.markDownloading(item.paper.id, paper);

    const free = files.freeBytes();
    if (free !== null && free < paper.bytes + SPACE_MARGIN_BYTES) {
      throw new DownloadFailure('Not enough space on this phone. Delete some downloads and try again.', false);
    }

    files.ensureDirs();
    const temp = files.tempName(paper.id);
    if (active) active.temp = temp;
    try {
      deps.onProgress?.(paper.id, { bytesWritten: 0, totalBytes: paper.bytes });
      await files.download(link.url, temp, {
        signal: controller.signal,
        onProgress: (p) => deps.onProgress?.(paper.id, { bytesWritten: p.bytesWritten, totalBytes: p.totalBytes > 0 ? p.totalBytes : paper.bytes }),
      });
      if (controller.signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
      // Only a complete, unchanged file goes into the library.
      if (files.size(temp) !== paper.bytes || (await files.md5(temp)) !== paper.md5) {
        throw new DownloadFailure('The file arrived damaged. It will try again shortly.', true);
      }
      const finalName = files.finalName(paper.id, paper.version);
      files.promote(temp, finalName);
      const replaced = await db.promote({ paper, academicPath: item.academicPath }, finalName, now());
      // The database now points at the new file, so the old one can go.
      safeRemove(replaced);
    } finally {
      // After a successful promote the temporary file no longer exists; otherwise it is half a file.
      if (files.exists(temp)) safeRemove(temp);
    }
  }

  async function runQueue(): Promise<void> {
    while (!stopped) {
      const item = await db.nextReady(now());
      if (!item) break;
      const controller = new AbortController();
      active = { paperId: item.paper.id, controller, temp: null };
      changed();
      try {
        await downloadOne(item, controller);
      } catch (error) {
        if (controller.signal.aborted) {
          // Cancelled by the student (the queue entry is already gone) or by a wipe.
        } else {
          const { message, retryable } = describeFailure(error);
          const delay = RETRY_DELAYS_MS[item.attempts];
          const retryAt = retryable && delay !== undefined ? now() + delay : null;
          await db.markFailed(item.paper.id, retryable && retryAt === null ? 'Could not download. Check your connection and retry.' : message, retryable, retryAt);
        }
      } finally {
        active = null;
        deps.onProgress?.(item.paper.id, null);
        changed();
      }
    }
    // Wake up for the earliest retry that is waiting.
    cancelWake?.();
    cancelWake = null;
    const next = stopped ? null : await db.nextWake();
    if (next !== null) cancelWake = later(() => void pump(), Math.max(0, next - now()));
  }

  /** Starts working through the queue if it is not already. Resolves when the queue has nothing ready. */
  function pump(): Promise<void> {
    if (stopped) return Promise.resolve();
    if (!pumping) {
      pumping = runQueue().finally(() => {
        pumping = null;
      });
    }
    return pumping;
  }

  return {
    /** Puts the library back in order after the app was closed or killed, then carries on downloading. */
    async recover(): Promise<{ requeued: number; strayFiles: number; missingFiles: number }> {
      await db.migrate();
      files.ensureDirs();
      const requeued = await db.requeueInterrupted();
      // No download is running yet, so every temporary file is left over from one that died.
      for (const t of files.listTemp()) safeRemove(t);
      const known = await db.allFiles();
      const knownNames = new Set(known.map((k) => k.fileName));
      let strayFiles = 0;
      for (const f of files.list()) {
        if (!knownNames.has(f)) {
          safeRemove(f);
          strayFiles += 1;
        }
      }
      let missingFiles = 0;
      for (const k of known) {
        if (!files.exists(k.fileName)) {
          await db.deleteLocal(k.paperId);
          missingFiles += 1;
        }
      }
      changed();
      void pump();
      return { requeued, strayFiles, missingFiles };
    },

    /** Asks for a paper to be downloaded. Returns false when that version is already here or it is already in line. */
    async enqueue(paper: LibraryPaper, path: AcademicPath): Promise<boolean> {
      if (paper.academicPath !== path) return false;
      const here = await db.local(path, paper.id);
      if (here && here.paper.version >= paper.version && files.exists(here.fileName)) return false;
      const added = await db.enqueue(paper, path, now());
      changed();
      void pump();
      return added;
    },

    /** Stops a download (or takes it out of the line) and throws away what was downloaded of it. */
    async cancel(paperId: string): Promise<void> {
      await db.dequeue(paperId);
      if (active?.paperId === paperId) {
        active.controller.abort();
        safeRemove(active.temp);
      }
      changed();
    },

    /** A failed paper goes back in line now. */
    async retry(paper: LibraryPaper, path: AcademicPath): Promise<void> {
      await db.enqueue(paper, path, now());
      changed();
      void pump();
    },

    /** Deletes a downloaded paper from this phone. */
    async remove(paperId: string): Promise<void> {
      const file = await db.deleteLocal(paperId);
      safeRemove(file);
      changed();
    },

    /** The student changed academic path: other paths' papers and downloads go (see docs/academic-context.md). */
    async keepOnly(path: AcademicPath): Promise<void> {
      if (active) {
        const q = await db.queue(path);
        if (!q.some((i) => i.paper.id === active!.paperId)) {
          active.controller.abort();
          safeRemove(active.temp);
        }
      }
      for (const f of await db.keepOnly(path)) safeRemove(f);
      changed();
    },

    /** Signing out, or another student signing in: everything goes from this phone. */
    async clearAll(): Promise<void> {
      active?.controller.abort();
      await db.clear();
      files.removeAll();
      changed();
    },

    pump,
    /** The paper being downloaded right now, if any. */
    activeId: () => active?.paperId ?? null,
    local: (path: AcademicPath, paperId: string): Promise<LocalPaper | null> => db.local(path, paperId),
    listLocal: (path: AcademicPath) => db.listLocal(path),
    queue: (path: AcademicPath) => db.queue(path),
    uri: (fileName: string) => files.uri(fileName),
    fileExists: (fileName: string) => files.exists(fileName),
    async opened(paperId: string): Promise<void> {
      await db.opened(paperId, now());
      changed();
    },
    savePage: (paperId: string, page: number, pageCount: number | null) => db.savePage(paperId, page, pageCount),
    stop() {
      stopped = true;
      cancelWake?.();
      active?.controller.abort();
    },
  };
}

export type DownloadManager = ReturnType<typeof createDownloadManager>;
