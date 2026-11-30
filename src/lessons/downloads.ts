import { Image } from 'expo-image';
import * as Network from 'expo-network';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AcademicPath } from '@/academic/types';
import { setDownloadedLessons, type DownloadedCourse, type DownloadedLesson, type Lesson } from '@/content';
import { appStorage } from '@/store/storage';

import { fetchLesson, fetchLessonIndex, LessonsError, type PublishedCourse, type PublishedLesson } from './api';
import { lessonFiles, type LessonFiles } from './files';

/**
 * Lessons the owner approved after this app was built. The phone keeps a small list of every live lesson of the
 * student's level (titles, units, sizes), so they appear on the Learn path at once, and saves the full text of the ones
 * it needs as files, so they work offline like the lessons that came with the app.
 *
 *   - The list is refreshed when Learn opens, at most every 30 minutes (or on demand).
 *   - With "Save new lessons by themselves" on, the lessons of the student's subjects are saved as soon as they arrive
 *     (only on Wi-Fi when "Only on Wi-Fi" is on). Otherwise a unit is saved from the unit list, or a lesson when it is opened.
 *   - A withdrawn lesson leaves the list and its file is deleted; a rewritten one is saved again. Progress and XP are kept
 *     by lesson id, so removing or rewriting a lesson never loses them.
 */

const SYNC_EVERY_MS = 30 * 60 * 1000;
/** After a failed check, the next one waits this long (opening Learn again does not hammer a server that is down). */
const RETRY_AFTER_MS = 2 * 60 * 1000;

interface Saved {
  version: number;
  bytes: number;
}

interface DownloadsState {
  path: AcademicPath | null;
  lang: 'en' | 'fr';
  /** The HND/BTS programme the list was asked for (null for GCE). */
  specialty: string | null;
  index: PublishedLesson[];
  courses: PublishedCourse[];
  /** Lessons whose text is saved on the phone, by id. */
  saved: Record<string, Saved>;
  /** Lessons the student has already been told about (the "new lessons" card closed, or the lesson opened). */
  seen: string[];
  syncedAt: number;
  /** Why the last check for new lessons failed ('offline': no connection; 'server': it answered wrongly), or null. */
  lastError: 'offline' | 'server' | null;
  /** When the list was last asked for, successful or not (not kept between launches). */
  triedAt: number;
  autoSave: boolean;
  wifiOnly: boolean;
  /** Units being saved right now, 0 to 1 (not kept between launches). */
  saving: Record<string, number>;
  /** Goes up whenever the courses change, so screens that read them redraw (not kept between launches). */
  version: number;
  setAutoSave: (on: boolean) => void;
  setWifiOnly: (on: boolean) => void;
  markSeen: (ids: string[]) => void;
}

export const useDownloadsStore = create<DownloadsState>()(
  persist(
    (set) => ({
      path: null,
      lang: 'en',
      specialty: null,
      index: [],
      courses: [],
      saved: {},
      seen: [],
      syncedAt: 0,
      lastError: null,
      triedAt: 0,
      autoSave: true,
      wifiOnly: true,
      saving: {},
      version: 0,
      setAutoSave: (on) => set({ autoSave: on }),
      setWifiOnly: (on) => set({ wifiOnly: on }),
      markSeen: (ids) => set((s) => ({ seen: [...new Set([...s.seen, ...ids])].slice(-2000) })),
    }),
    {
      name: 'boshplus-downloaded-lessons',
      storage: createJSONStorage(() => appStorage),
      partialize: ({ saving: _saving, version: _version, triedAt: _t, setAutoSave: _a, setWifiOnly: _w, markSeen: _m, ...kept }) => kept,
      onRehydrateStorage: () => () => loadSavedLessons(),
    },
  ),
);

/* ------------------------------------------------------------------ the lessons' text, in memory */

let files: LessonFiles = lessonFiles;
const bodies = new Map<string, Lesson>();

/** For tests. */
export function setLessonFilesForTests(f: LessonFiles): void {
  files = f;
  bodies.clear();
}

const stub = (l: PublishedLesson): Lesson => ({ id: l.id, title: l.title, minutes: l.minutes, xp: l.xp, blocks: [], questions: [], remote: true });

/** Puts the list (with the saved text where there is one) into the courses every screen reads. */
export function publishToCourses(): void {
  const { index, courses, path } = useDownloadsStore.getState();
  const lessons: DownloadedLesson[] = index.map((l) => ({ courseId: l.courseId, unitId: l.unitId, unitTitle: l.unitTitle, order: l.order, lesson: bodies.get(l.id) ?? stub(l) }));
  const newCourses: DownloadedCourse[] = courses.map((c) => ({ id: c.id, academicPath: c.path ?? path ?? 'GCE_OL', subjectId: c.subjectId, subject: c.subject, level: c.level, levelTag: c.levelTag, icon: c.icon, theme: c.theme, ...(c.specialty ? { specialty: c.specialty } : {}) }));
  setDownloadedLessons(lessons, newCourses);
  useDownloadsStore.setState((s) => ({ version: s.version + 1 })); // screens that read the courses redraw
}

/** Reads the saved lessons' files into memory (once the saved list is loaded at launch). */
export function loadSavedLessons(): void {
  const { saved } = useDownloadsStore.getState();
  for (const id of Object.keys(saved)) {
    const lesson = files.read(id);
    if (lesson) bodies.set(id, lesson);
  }
  publishToCourses();
}

/* ------------------------------------------------------------------ network */

/** Whether saving may start now: connected, and on Wi-Fi when "Only on Wi-Fi" is on. */
export async function canSaveNow(wifiOnly = useDownloadsStore.getState().wifiOnly): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    if (state.isConnected === false || state.isInternetReachable === false) return false;
    return !wifiOnly || state.type === Network.NetworkStateType.WIFI || state.type === Network.NetworkStateType.ETHERNET;
  } catch {
    return !wifiOnly;
  }
}

/* ------------------------------------------------------------------ saving */

function keep(lesson: Lesson, version: number): void {
  try {
    files.write(lesson.id, lesson);
  } catch {
    // The phone is full or files are not available (web): the lesson still works while the app is open.
  }
  bodies.set(lesson.id, lesson);
  useDownloadsStore.setState((s) => ({ saved: { ...s.saved, [lesson.id]: { version, bytes: JSON.stringify(lesson).length } } }));
  // Its pictures go into the picture cache, so they show offline too.
  const pictures = lesson.blocks.flatMap((b) => (b.type === 'figure' ? [b.uri] : []));
  if (pictures.length) void Image.prefetch(pictures, 'disk').catch(() => undefined);
}

/** Saves these lessons for offline, reporting progress under `unitId` when given. Stops at the first lost connection. */
export async function saveLessons(ids: string[], unitId?: string, fetchImpl?: typeof fetch): Promise<number> {
  const { index, saved } = useDownloadsStore.getState();
  const todo = ids.map((id) => index.find((l) => l.id === id)).filter((l): l is PublishedLesson => !!l && saved[l.id]?.version !== l.version);
  let done = 0;
  const report = (n: number) => unitId && useDownloadsStore.setState((s) => ({ saving: { ...s.saving, [unitId]: n } }));
  report(0);
  try {
    for (const entry of todo) {
      try {
        keep(await fetchLesson(entry.id, fetchImpl), entry.version);
        done++;
      } catch (error) {
        if (error instanceof LessonsError && error.code === 'offline') break;
      }
      report(todo.length ? done / todo.length : 1);
    }
  } finally {
    if (unitId) useDownloadsStore.setState((s) => {
      const { [unitId]: _done, ...rest } = s.saving;
      return { saving: rest };
    });
    if (done) publishToCourses();
  }
  return done;
}

/** The full text of a downloaded lesson: from the phone, or fetched now and saved. Throws LessonsError when offline. */
export async function ensureLesson(id: string, fetchImpl?: typeof fetch): Promise<Lesson> {
  const have = bodies.get(id);
  const entry = useDownloadsStore.getState().index.find((l) => l.id === id);
  if (have && (!entry || useDownloadsStore.getState().saved[id]?.version === entry.version)) return have;
  const lesson = await fetchLesson(id, fetchImpl);
  keep(lesson, entry?.version ?? 1);
  publishToCourses();
  return lesson;
}

/** Deletes the saved text of one subject's downloaded lessons. The lessons stay listed, and progress is kept. */
export function removeSubject(subjectId: string): void {
  const { index, saved } = useDownloadsStore.getState();
  const ids = index.filter((l) => l.subjectId === subjectId).map((l) => l.id);
  const next = { ...saved };
  for (const id of ids) {
    files.remove(id);
    bodies.delete(id);
    delete next[id];
  }
  useDownloadsStore.setState({ saved: next });
  publishToCourses();
}

/* ------------------------------------------------------------------ the list */

/**
 * Refreshes the list of live lessons for the student's level and language, drops withdrawn ones, and (with automatic
 * saving on and the right connection) saves the new lessons of the student's subjects. Quiet on failure: the phone keeps
 * what it had.
 */
let running: Promise<void> | null = null;

export function syncLessons(opts: { path: AcademicPath; lang: 'en' | 'fr'; subjects: readonly string[]; specialty?: string; force?: boolean; fetchImpl?: typeof fetch }): Promise<void> {
  // One check at a time: Learn, Home and a pull to refresh asking together share it.
  if (running) return running;
  running = runSync(opts).finally(() => {
    running = null;
  });
  return running;
}

async function runSync(opts: { path: AcademicPath; lang: 'en' | 'fr'; subjects: readonly string[]; specialty?: string; force?: boolean; fetchImpl?: typeof fetch }): Promise<void> {
  const s = useDownloadsStore.getState();
  const same = s.path === opts.path && s.lang === opts.lang && s.specialty === (opts.specialty ?? null);
  if (!opts.force && same && Date.now() - s.syncedAt < SYNC_EVERY_MS) return;
  if (!opts.force && same && s.lastError && Date.now() - s.triedAt < RETRY_AFTER_MS) return;
  useDownloadsStore.setState({ triedAt: Date.now() });
  let fresh: { lessons: PublishedLesson[]; courses: PublishedCourse[] };
  try {
    fresh = await fetchLessonIndex(opts.path, opts.lang, opts.fetchImpl, opts.specialty);
  } catch (error) {
    // The phone keeps what it had; Learn says so only when it matters (see `lastError`).
    useDownloadsStore.setState({ lastError: error instanceof LessonsError && error.code === 'server' ? 'server' : 'offline' });
    return;
  }
  // Withdrawn lessons (and those of another level) lose their saved text.
  const live = new Set(fresh.lessons.map((l) => l.id));
  const saved = { ...useDownloadsStore.getState().saved };
  for (const id of Object.keys(saved)) {
    if (live.has(id)) continue;
    files.remove(id);
    bodies.delete(id);
    delete saved[id];
  }
  useDownloadsStore.setState({ path: opts.path, lang: opts.lang, specialty: opts.specialty ?? null, index: fresh.lessons, courses: fresh.courses, saved, syncedAt: Date.now(), lastError: null });
  publishToCourses();

  const after = useDownloadsStore.getState();
  if (!after.autoSave) return;
  // The student's subjects, and their programme (an HND/BTS programme's lessons carry its specialty id).
  const wanted = fresh.lessons
    .filter((l) => opts.subjects.length === 0 || opts.subjects.includes(l.subjectId) || l.subjectId === opts.specialty)
    .filter((l) => after.saved[l.id]?.version !== l.version);
  if (wanted.length && (await canSaveNow())) await saveLessons(wanted.map((l) => l.id), undefined, opts.fetchImpl);
}

/* ------------------------------------------------------------------ for screens */

/** The downloaded lessons of one unit, with how many are saved. Null for a unit with none (everything came with the app). */
export function unitDownloads(unitId: string, state: Pick<DownloadsState, 'index' | 'saved'> = useDownloadsStore.getState()) {
  const lessons = state.index.filter((l) => l.unitId === unitId);
  if (lessons.length === 0) return null;
  const savedCount = lessons.filter((l) => state.saved[l.id]?.version === l.version).length;
  return { ids: lessons.map((l) => l.id), total: lessons.length, saved: savedCount, bytes: lessons.reduce((n, l) => n + l.bytes + l.pictures * 120_000, 0) };
}

/**
 * Whether a lesson can be read with no connection: 'app' (came with the app), 'saved' (downloaded and saved on the phone, at
 * its current version or an older one), or 'online' (its text is not on the phone yet: one connection is needed).
 */
export type Availability = 'app' | 'saved' | 'online';

export function availability(lesson: Pick<Lesson, 'id' | 'remote'>, state: Pick<DownloadsState, 'index'> = useDownloadsStore.getState()): Availability {
  if (lesson.remote) return 'online';
  return state.index.some((l) => l.id === lesson.id) ? 'saved' : 'app';
}

/** Lessons that arrived since the student last looked, among `ids`. */
export const newLessonIds = (ids: readonly string[], state: Pick<DownloadsState, 'index' | 'seen'> = useDownloadsStore.getState()): string[] =>
  ids.filter((id) => state.index.some((l) => l.id === id) && !state.seen.includes(id));

/** "1.4 MB", "320 KB". */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
