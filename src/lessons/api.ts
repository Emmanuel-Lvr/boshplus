import type { AcademicPath } from '@/academic/types';
import type { Lesson, LessonBlock } from '@/content';
import type { PublishedCourse, PublishedLesson } from '@/server/lessons/publish';

export type { PublishedCourse, PublishedLesson };

/** Why a download failed: no connection (or the server did not answer), withdrawn, or anything else. */
export class LessonsError extends Error {
  constructor(
    readonly code: 'offline' | 'not_found' | 'server',
    message: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;

async function getJson(path: string, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(path, { signal: controller.signal });
  } catch {
    throw new LessonsError('offline', 'No connection.');
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 404) throw new LessonsError('not_found', 'This lesson is not available any more.');
  if (!response.ok) throw new LessonsError(response.status >= 500 ? 'offline' : 'server', 'The lessons could not be loaded.');
  try {
    return await response.json();
  } catch {
    throw new LessonsError('server', 'The lessons could not be loaded.');
  }
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 4000;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A count the screen shows or adds up: a whole number from `min` up, or `fallback` when it is missing or nonsense. */
const count = (v: unknown, min: number, fallback: number) => (isNum(v) && v >= min ? Math.round(v) : fallback);

/**
 * Keeps only well-formed index entries: what the phone stores and shows must not break the Learn path. Times, XP and sizes are
 * made whole and sensible; an id listed twice keeps its newest version (then its first place), so the path never shows a
 * lesson twice.
 */
export function readIndex(raw: unknown): { lessons: PublishedLesson[]; courses: PublishedCourse[] } {
  const data = (raw && typeof raw === 'object' ? raw : {}) as { lessons?: unknown; courses?: unknown };
  const wellFormed = (Array.isArray(data.lessons) ? data.lessons : []).filter(
    (l): l is PublishedLesson =>
      !!l &&
      typeof l === 'object' &&
      /^gen-[a-z0-9-]{3,140}$/.test((l as PublishedLesson).id) &&
      isStr((l as PublishedLesson).courseId) &&
      isStr((l as PublishedLesson).subjectId) &&
      isStr((l as PublishedLesson).unitId) &&
      isStr((l as PublishedLesson).unitTitle) &&
      isStr((l as PublishedLesson).title) &&
      isNum((l as PublishedLesson).order) &&
      isNum((l as PublishedLesson).version),
  );
  const byId = new Map<string, PublishedLesson>();
  for (const l of wellFormed) {
    const clean: PublishedLesson = { ...l, minutes: count(l.minutes, 1, 5), xp: count(l.xp, 0, 0), bytes: count(l.bytes, 0, 0), pictures: count(l.pictures, 0, 0) };
    const had = byId.get(l.id);
    if (!had || clean.version > had.version) byId.set(l.id, clean);
  }
  const lessons = [...byId.values()];
  const courses = (Array.isArray(data.courses) ? data.courses : []).filter(
    (c): c is PublishedCourse => !!c && isStr((c as PublishedCourse).id) && isStr((c as PublishedCourse).subjectId) && isStr((c as PublishedCourse).subject) && !!(c as PublishedCourse).theme,
  );
  return { lessons, courses };
}

/** What a drawn diagram must never contain: scripts, links or outside references (ours are plain shapes and text). */
const UNSAFE_SVG = /<script|javascript:|href\s*=|foreignObject|\son[a-z]+\s*=\s*["']/i;

const safeBlock = (b: LessonBlock): boolean => {
  if (!b || typeof b !== 'object' || typeof b.type !== 'string') return false;
  // Pictures only from https addresses; drawn diagrams never carry scripts or outside references.
  if (b.type === 'figure') return /^https:\/\//.test(b.uri) && isNum(b.width) && isNum(b.height);
  if (b.type === 'diagram') return typeof b.svg === 'string' && b.svg.length > 0 && !UNSAFE_SVG.test(b.svg);
  return true;
};

/** A downloaded lesson, checked before it is saved or shown. Null when it is not a usable lesson with the expected id. */
export function readLesson(raw: unknown, id: string): Lesson | null {
  const lesson = (raw as { lesson?: Lesson } | null)?.lesson;
  if (!lesson || lesson.id !== id || !isStr(lesson.title) || !Array.isArray(lesson.blocks) || !Array.isArray(lesson.questions)) return null;
  if (lesson.blocks.some((b) => b?.type === 'diagram' && UNSAFE_SVG.test(String((b as { svg?: string }).svg)))) return null;
  // Questions the quiz could not show (no prompt or no options) are left out rather than breaking it.
  const questions = lesson.questions.filter((q) => !!q && typeof q === 'object' && isStr((q as { prompt?: unknown }).prompt) && Array.isArray((q as { options?: unknown }).options));
  return { ...lesson, minutes: count(lesson.minutes, 1, 5), xp: count(lesson.xp, 0, 0), questions, blocks: lesson.blocks.filter(safeBlock), remote: undefined };
}

export async function fetchLessonIndex(path: AcademicPath, lang: 'en' | 'fr', fetchImpl: typeof fetch = fetch, specialty?: string) {
  return readIndex(await getJson(`/api/lessons?path=${path}&lang=${lang}${specialty ? `&specialty=${encodeURIComponent(specialty)}` : ''}`, fetchImpl));
}

export async function fetchLesson(id: string, fetchImpl: typeof fetch = fetch): Promise<Lesson> {
  const lesson = readLesson(await getJson(`/api/lessons?id=${encodeURIComponent(id)}`, fetchImpl), id);
  if (!lesson) throw new LessonsError('server', 'The lesson could not be loaded.');
  return lesson;
}
