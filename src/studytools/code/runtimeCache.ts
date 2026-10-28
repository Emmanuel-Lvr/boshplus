import { Directory, File, FileMode, Paths } from 'expo-file-system';

import type { PackEngine } from './runner';
import { RUNTIME_PACKS, toBase64, type RuntimePack } from './runtimes';

/**
 * The phone's own copy of each language runtime. A language is downloaded once (when it is first run), checked against the exact
 * sizes in `runtimes.ts`, and kept in the app's document folder. After that it runs with no network.
 */

const ROOT = 'boshplus-runtimes';

const dirOf = (pack: RuntimePack) => new Directory(Paths.document, ROOT, `${pack.engine}-${pack.version}`);

const fileOf = (pack: RuntimePack, name: string) => new File(dirOf(pack), name);

/** Whether every file of a language is on the phone, whole. */
export function packReady(engine: PackEngine): boolean {
  const pack = RUNTIME_PACKS[engine];
  try {
    return pack.files.every((f) => {
      const file = fileOf(pack, f.name);
      return file.exists && file.size === f.size;
    });
  } catch {
    return false;
  }
}

export interface PackProgress {
  /** Bytes of the files that are finished. */
  done: number;
  total: number;
  /** The file being fetched. */
  file: string;
}

const running = new Map<PackEngine, Promise<boolean>>();

/**
 * Makes sure every file of a language is on the phone, fetching the ones that are not. Resolves true when it is all there and
 * false when something could not be fetched (no network, a short download). Never throws. Two callers share one download.
 */
export function ensurePack(engine: PackEngine, onProgress?: (p: PackProgress) => void): Promise<boolean> {
  const existing = running.get(engine);
  if (existing) return existing;
  const job = (async () => {
    const pack = RUNTIME_PACKS[engine];
    try {
      const dir = dirOf(pack);
      dir.create({ intermediates: true, idempotent: true });
      const total = pack.files.reduce((n, f) => n + f.size, 0);
      let done = 0;
      for (const f of pack.files) {
        onProgress?.({ done, total, file: f.name });
        const target = fileOf(pack, f.name);
        if (!(target.exists && target.size === f.size)) {
          if (target.exists) target.delete();
          const saved = await File.downloadFileAsync(f.url, dir);
          // The download is named after the end of its address, which is the file's own name.
          const got = saved.uri === target.uri ? target : new File(saved.uri);
          if (!got.exists || got.size !== f.size) {
            try {
              got.delete();
            } catch {
              // Already gone.
            }
            return false;
          }
        }
        done += f.size;
      }
      onProgress?.({ done, total, file: '' });
      return packReady(engine);
    } catch (error) {
      console.warn('[runtime] could not fetch', engine, error instanceof Error ? error.message : error);
      return false;
    }
  })().finally(() => running.delete(engine));
  running.set(engine, job);
  return job;
}

/** What the web side asks for: the file's size, and (when `length` > 0) that many bytes from `offset`, as base64. */
export interface RuntimeChunk {
  size: number;
  data: string;
}

/** Reads a piece of a saved runtime file for the page. Null when the file is not whole on the phone. */
export function readRuntime(engine: string, name: string, offset: number, length: number): RuntimeChunk | null {
  const pack = RUNTIME_PACKS[engine as PackEngine];
  const entry = pack?.files.find((f) => f.name === name);
  if (!pack || !entry) return null;
  try {
    const file = fileOf(pack, name);
    if (!file.exists || file.size !== entry.size) return null;
    if (length <= 0) return { size: entry.size, data: '' };
    const start = Math.max(0, Math.min(entry.size, Math.floor(offset)));
    const count = Math.max(0, Math.min(length, entry.size - start));
    if (count === 0) return { size: entry.size, data: '' };
    const handle = file.open(FileMode.ReadOnly);
    try {
      handle.offset = start;
      return { size: entry.size, data: toBase64(handle.readBytesSync(count)) };
    } finally {
      handle.close();
    }
  } catch {
    return null;
  }
}

/** Removes every saved runtime (the student can free the space; the next run fetches it again). */
export function clearPacks(): void {
  try {
    const root = new Directory(Paths.document, ROOT);
    if (root.exists) root.delete();
  } catch {
    // Nothing to remove.
  }
}
