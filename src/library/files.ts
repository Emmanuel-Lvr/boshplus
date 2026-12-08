import { Directory, File, Paths } from 'expo-file-system';

import type { LibraryFiles } from './manager';

/**
 * Where downloaded past papers live: `<documents>/library/` (private to the app, kept until the student deletes them or
 * the app), with unfinished downloads in `<documents>/library/.partial/`. Both are inside the same folder, so moving a
 * finished file into the library is a rename, not a copy.
 *
 * Locations are rebuilt from the names every time, because iOS changes the app's folder path on updates.
 */

const ROOT = 'library';
const PARTIAL = '.partial';
const SAFE = /^[a-z0-9][a-z0-9_.-]{2,200}$/;

const root = () => new Directory(Paths.document, ROOT);
const partial = () => new Directory(Paths.document, ROOT, PARTIAL);
/** A library file, or a temporary one when the name starts with `.partial/`. Names never come from outside the app. */
const fileOf = (name: string) => {
  const [dir, base] = name.startsWith(`${PARTIAL}/`) ? [partial(), name.slice(PARTIAL.length + 1)] : [root(), name];
  if (!SAFE.test(base)) throw new Error('Unsafe library file name');
  return new File(dir, base);
};

const random = () => Math.random().toString(36).slice(2, 10);

/**
 * A size or byte count from the native file system as an ordinary number. Some builds hand 64-bit values to JavaScript as
 * BigInt, which cannot be mixed with numbers (`bytes * 100` throws) and never equals one (`1000n !== 1000`).
 */
export function toCount(v: unknown): number | null {
  const n = typeof v === 'bigint' ? Number(v) : typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

export const expoLibraryFiles: LibraryFiles = {
  ensureDirs() {
    const r = root();
    if (!r.exists) r.create({ intermediates: true });
    const p = partial();
    if (!p.exists) p.create({ intermediates: true });
  },
  finalName: (paperId, version) => `${paperId}.v${version}.pdf`,
  tempName: (paperId) => `${PARTIAL}/${paperId}.${Date.now().toString(36)}${random()}.part`,
  exists: (name) => {
    try {
      return fileOf(name).exists;
    } catch {
      return false;
    }
  },
  size: (name) => {
    const f = fileOf(name);
    return f.exists ? toCount(f.size) : null;
  },
  md5: async (name) => {
    const f = fileOf(name);
    return f.exists ? (await f.digest('MD5')).toLowerCase() : null;
  },
  remove: (name) => {
    const f = fileOf(name);
    if (f.exists) f.delete();
  },
  promote: async (tempName, finalName) => {
    const target = fileOf(finalName);
    await fileOf(tempName).move(target, { overwrite: true });
  },
  list: () => (root().exists ? root().list().filter((e): e is File => e instanceof File).map((f) => f.name).filter((n) => SAFE.test(n)) : []),
  listTemp: () => (partial().exists ? partial().list().filter((e): e is File => e instanceof File).map((f) => `${PARTIAL}/${f.name}`) : []),
  freeBytes: () => {
    try {
      const n = toCount(Paths.availableDiskSpace);
      return n !== null && n > 0 ? n : null;
    } catch {
      return null;
    }
  },
  async download(url, tempName, { onProgress, signal }) {
    const target = fileOf(tempName);
    // Foreground session: the download belongs to this run of the app. If the app is killed, `recover` starts it again.
    const task = File.createDownloadTask(url, target, {
      onProgress: onProgress && ((p) => onProgress({ bytesWritten: toCount(p.bytesWritten) ?? 0, totalBytes: toCount(p.totalBytes) ?? 0 })),
      signal,
      sessionType: 'foreground',
    });
    try {
      const file = await task.downloadAsync();
      if (!file) throw new Error('The download was paused.');
    } finally {
      task.release();
    }
  },
  uri: (name) => fileOf(name).uri,
  removeAll: () => {
    const r = root();
    if (r.exists) r.delete();
  },
};
