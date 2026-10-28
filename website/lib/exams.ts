import 'server-only';

import { getDict } from '@/content';
import examsJson from '@/generated/exams.json';

import type { Lang } from './i18n';

/**
 * What the app has for each exam (generated/exams.json, rebuilt by scripts/website/export-app-data.mjs at the repo root),
 * with names in the page's language. The website's own words about each exam are in content/en.ts (pages.exams).
 */
type Raw = (typeof examsJson)[number];

export interface ExamData {
  slug: string;
  /** Subjects a student can choose, in the page's language. */
  subjects: string[];
  /** Courses that have full lessons today (GCE only so far). */
  courses: { subject: string; lessons: number }[];
  programmes: number;
  fields: string[];
}

const RAW = examsJson as Raw[];

export const examSlugs = () => RAW.map((e) => e.slug);

/** A name from the app, translated when the language has it (English names are the keys), otherwise left as it is. */
const translated = (names: Record<string, string>, name: string) => names[name] ?? name;

export function examData(slug: string, lang: Lang): ExamData | undefined {
  const raw = RAW.find((e) => e.slug === slug);
  if (!raw) return undefined;
  const { subjectNames, fieldNames } = getDict(lang).pages.exams;
  return {
    slug: raw.slug,
    subjects: raw.subjects.map((n) => translated(subjectNames, n)),
    courses: raw.courses.map((c) => ({ subject: translated(subjectNames, c.subject), lessons: c.lessons })),
    programmes: raw.programmes,
    fields: raw.fields.map((n) => translated(fieldNames, n)).sort((a, b) => a.localeCompare(b, lang)),
  };
}
