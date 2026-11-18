/**
 * The course map of every HND and BTS programme: the courses of each official MINESUP specialty with their chapters, read
 * from the harmonised programme digests the app already holds (src/academic/syllabus/digests.json, lines such as
 * "- SWE114 Introduction to algorithms: 1. Introduction to algorithms; 2. Algorithm approaches: greedy, ...").
 *
 * In the app a programme is one course (its id is the specialty id): each of its courses is a unit and each chapter a
 * lesson, so the Learn path and its unit list show the whole programme with no new screen. Server only: the digests are
 * about 2 MB.
 */

import digests from '@/academic/syllabus/digests.json';
import { getOfficialSpecialty, specialtyTitle, type OfficialSpecialty } from '@/academic/syllabus';

export interface ProgrammeCourse {
  /** "SWE114". */
  code: string;
  /** "Introduction to algorithms". */
  name: string;
  /** Chapter titles, in the programme's order; empty when the programme lists none. */
  chapters: string[];
}

export interface Programme {
  id: string;
  path: 'HND' | 'BTS';
  /** "Computer Engineering — Software Engineering". */
  title: string;
  field: string;
  /** What the specialty trains students to do (the digest's first line). */
  objective: string;
  /** French for BTS programmes (the ministry writes them in French), English for HND. */
  lang: 'en' | 'fr';
  courses: ProgrammeCourse[];
}

const DIGESTS = digests as Record<string, string>;
const COURSE_LINE = /^-\s*([A-Z]{2,6}\s?\d{2,4}[A-Z]?)\s+(.+?)(?::\s*(.*))?$/;

/** "6. Numerical functions of a real variable:" -> "Numerical functions of a real variable". */
const cleanChapter = (c: string) =>
  c
    .replace(/^\s*(\d+|[A-Z]|[ivx]+)[.)]\s*/i, '')
    .replace(/[\s:;,.–-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** The courses in one digest, each with its chapters (two numbered lists in one course are two parts: both kept). */
export function parseCourses(digest: string): ProgrammeCourse[] {
  const out: ProgrammeCourse[] = [];
  for (const line of digest.split('\n')) {
    const m = line.trim().match(COURSE_LINE);
    if (!m) continue;
    const seen = new Set<string>();
    const chapters = (m[3] ?? '')
      .split(';')
      .map(cleanChapter)
      .filter((c) => c.length >= 3 && c.length <= 160 && !seen.has(c.toLowerCase()) && seen.add(c.toLowerCase()));
    out.push({ code: m[1].replace(/\s+/g, ''), name: m[2].trim().replace(/[:\s]+$/, ''), chapters });
  }
  return out;
}

const cache = new Map<string, Programme | null>();

/** One programme by its specialty id, or undefined when it is not an official HND/BTS specialty with a digest. */
export function getProgramme(id: string): Programme | undefined {
  if (cache.has(id)) return cache.get(id) ?? undefined;
  const s: OfficialSpecialty | undefined = getOfficialSpecialty(id);
  const digest = DIGESTS[id];
  let programme: Programme | null = null;
  if (s && digest) {
    const objective = (digest.split('\n')[0] ?? '').replace(/^Objective:\s*/i, '').trim();
    const courses = parseCourses(digest);
    if (courses.length) programme = { id, path: s.path, title: specialtyTitle(s), field: s.field, objective, lang: s.path === 'BTS' ? 'fr' : 'en', courses };
  }
  cache.set(id, programme);
  return programme ?? undefined;
}

/** "SWE114 Introduction to algorithms": a course as a unit title. */
export const courseUnit = (c: ProgrammeCourse) => `${c.code} ${c.name}`;
