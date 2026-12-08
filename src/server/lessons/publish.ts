/**
 * Approved lessons, as students' phones download them (/api/lessons). This is what lets a lesson reach students as soon as
 * the owner approves it, with no app update:
 *
 *   - `publishedIndex` lists every live lesson of one academic path: its id, course, unit, place and size, in the
 *     student's language when that version exists (the other language otherwise). The phone keeps this small list and
 *     shows the lessons on the Learn path at once;
 *   - `publishedLesson` gives one lesson's full text (app format, content/types.ts), which the phone saves for offline.
 *
 * A lesson keeps the same id across versions (gen-<subject>-<topic>[-fr]), so a student's progress survives a rewrite.
 * It goes into the app's course for its subject, or into a new course when the app has none for that subject yet. A
 * withdrawn lesson (approved, then rejected) simply stops being listed.
 */

import type { AcademicPath } from '@/academic/types';
import { getSubject } from '@/academic/subjects';
import { getCourses, type Lesson } from '@/content';
import type { PathTheme } from '@/components/game/PathNode';

import { disciplineOf } from '@/server/knowledge/wiki';
import { getProgramme } from '@/server/programmes';

import type { GeneratedLesson } from './engine';
import { slug, toAppLesson } from '@/content/from-generated';

/** One kb_lessons row as kb_lessons_list returns it. */
export interface LessonRow {
  id: number;
  subjectId: string;
  topic: string;
  lang: 'en' | 'fr';
  version: number;
  status: string;
  content: GeneratedLesson;
}

export interface PublishedLesson {
  id: string;
  courseId: string;
  subjectId: string;
  path: AcademicPath;
  unitId: string;
  unitTitle: string;
  /** Place in its course (from the plan); lessons without one come after, by title. */
  order: number;
  title: string;
  minutes: number;
  xp: number;
  lang: 'en' | 'fr';
  version: number;
  /** About how many bytes the full lesson is, for the "Save · 1.4 MB" label (pictures not counted). */
  bytes: number;
  /** How many pictures it shows, so the phone can say how much more saving it offline takes. */
  pictures: number;
}

/** A course for a subject the app has no course for yet; the phone builds it around the downloaded lessons. */
export interface PublishedCourse {
  id: string;
  subjectId: string;
  path: AcademicPath;
  subject: string;
  level: string;
  levelTag: string;
  icon: string;
  theme: PathTheme;
  /** For an HND/BTS programme: its specialty id, so only that programme's students get it. */
  specialty?: string;
}

export interface PublishedIndex {
  lessons: PublishedLesson[];
  courses: PublishedCourse[];
}

const LEVEL: Record<AcademicPath, { level: string; tag: string }> = {
  GCE_OL: { level: 'GCE Ordinary Level', tag: 'GCE O-Level' },
  GCE_AL: { level: 'GCE Advanced Level', tag: 'GCE A-Level' },
  HND: { level: 'Higher National Diploma', tag: 'HND' },
  BTS: { level: 'Brevet de Technicien Supérieur', tag: 'BTS' },
};

/** Path colours by subject colour key, the same as the app's own courses use. */
const THEME: Record<string, PathTheme> = {
  math: { accent: '#3D5AFE', edge: '#2741D9', light: '#8FA0FF', ink: '#183CE6' },
  physics: { accent: '#EA580C', edge: '#C2410C', light: '#FDBA74', ink: '#C2410C' },
  chemistry: { accent: '#DB2777', edge: '#BE185D', light: '#F9A8D4', ink: '#BE185D' },
  compsci: { accent: '#0891B2', edge: '#0E7490', light: '#67E8F9', ink: '#0E7490' },
  biology: { accent: '#16A34A', edge: '#15803D', light: '#86EFAC', ink: '#15803D' },
  english: { accent: '#D97706', edge: '#B45309', light: '#FCD34D', ink: '#B45309' },
  economics: { accent: '#0D9488', edge: '#0F766E', light: '#5EEAD4', ink: '#0F766E' },
};

export const publishedId = (row: Pick<LessonRow, 'subjectId' | 'topic' | 'lang'>) => `gen-${row.subjectId}-${slug(row.topic)}${row.lang === 'fr' ? '-fr' : ''}`;

/** The newest approved version of each subject + topic + language. */
function newestApproved(rows: LessonRow[]): LessonRow[] {
  const newest = new Map<string, LessonRow>();
  for (const r of rows) {
    if (r.status !== 'approved' || !r.content || typeof r.content !== 'object') continue;
    const key = `${r.subjectId}:${r.lang}:${r.topic.toLowerCase()}`;
    const have = newest.get(key);
    if (!have || have.version < r.version) newest.set(key, r);
  }
  return [...newest.values()];
}

/** Path colours for a programme, by its field. */
const PROGRAMME_THEME: Record<string, string> = { computing: 'compsci', biology: 'biology', physics: 'physics', chemistry: 'chemistry', mathematics: 'math', business: 'economics', economics: 'economics' };

function placeOf(row: LessonRow): { path: AcademicPath; courseId: string; course?: PublishedCourse } | null {
  // An HND/BTS programme is one course: its courses are units, their chapters lessons.
  const programme = getProgramme(row.subjectId);
  if (programme) {
    const courseId = `gen-${programme.id}`;
    const key = PROGRAMME_THEME[disciplineOf(programme.id)] ?? 'math';
    return {
      path: programme.path,
      courseId,
      course: { id: courseId, subjectId: programme.id, path: programme.path, subject: programme.title, level: LEVEL[programme.path].level, levelTag: LEVEL[programme.path].tag, icon: programme.path === 'BTS' ? 'work' : 'school', theme: THEME[key], specialty: programme.id },
    };
  }
  const subject = getSubject(row.subjectId);
  if (!subject) return null;
  const path = subject.academicPath;
  const existing = getCourses(path).find((c) => c.subjectId === row.subjectId);
  if (existing) return { path, courseId: existing.id };
  const courseId = `gen-${row.subjectId}`;
  return {
    path,
    courseId,
    course: { id: courseId, subjectId: row.subjectId, path, subject: subject.name, level: LEVEL[path].level, levelTag: LEVEL[path].tag, icon: subject.icon, theme: THEME[subject.key] ?? THEME.math },
  };
}

function entryOf(row: LessonRow, courseId: string, path: AcademicPath, lesson: Lesson): PublishedLesson {
  const unitTitle = row.content.unit?.trim() || (row.lang === 'fr' ? 'Plus de leçons' : 'More lessons');
  return {
    id: lesson.id,
    courseId,
    subjectId: row.subjectId,
    path,
    unitId: `${courseId}-${row.content.unit ? slug(row.content.unit) : 'more'}`,
    unitTitle,
    order: Number.isInteger(row.content.order) ? (row.content.order as number) : 10_000,
    title: lesson.title,
    minutes: lesson.minutes,
    xp: lesson.xp,
    lang: row.lang,
    version: row.version,
    bytes: JSON.stringify(lesson).length,
    pictures: lesson.blocks.filter((b) => b.type === 'figure').length,
  };
}

/** Every live lesson of one path (and the student's HND/BTS programme), in the student's language where it exists, ordered for the Learn path. */
export function publishedIndex(rows: LessonRow[], path: AcademicPath, lang: 'en' | 'fr', specialty?: string): PublishedIndex {
  const live = newestApproved(rows);
  // One version per subject + topic: the student's language first. A lesson written only in the other language still shows.
  const byTopic = new Map<string, LessonRow>();
  for (const r of live) {
    const key = `${r.subjectId}:${r.topic.toLowerCase()}`;
    const have = byTopic.get(key);
    if (!have || (have.lang !== lang && r.lang === lang)) byTopic.set(key, r);
  }
  const lessons: PublishedLesson[] = [];
  const courses = new Map<string, PublishedCourse>();
  for (const row of byTopic.values()) {
    const place = placeOf(row);
    if (!place || place.path !== path) continue;
    // A programme's lessons go only to that programme's students.
    if (place.course?.specialty && place.course.specialty !== specialty) continue;
    try {
      lessons.push(entryOf(row, place.courseId, place.path, toAppLesson(row.content, publishedId(row))));
      if (place.course) courses.set(place.course.id, place.course);
    } catch {
      // A malformed lesson is left out rather than breaking the list.
    }
  }
  lessons.sort((a, b) => a.courseId.localeCompare(b.courseId) || a.order - b.order || a.title.localeCompare(b.title));
  return { lessons, courses: [...courses.values()] };
}

/** One live lesson in full, by its published id, or null when it is not (or no longer) live. */
export function publishedLesson(rows: LessonRow[], id: string): { entry: PublishedLesson; lesson: Lesson } | null {
  for (const row of newestApproved(rows)) {
    if (publishedId(row) !== id) continue;
    const place = placeOf(row);
    if (!place) return null;
    const lesson = toAppLesson(row.content, id);
    return { entry: entryOf(row, place.courseId, place.path, lesson), lesson };
  }
  return null;
}
