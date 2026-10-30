import 'server-only';

import { getDict } from '@/content';
import readinessJson from '@/generated/readiness.json';

import type { Lang } from './i18n';

/**
 * The GCE readiness check's questions: the app's O Level and A Level lesson questions, by unit (generated/readiness.json,
 * rebuilt by scripts/website/export-app-data.mjs at the repo root). Questions, units and lesson names are English only;
 * the subject and level names are in the page's language.
 */
type RawSubject = (typeof readinessJson)[number];
export type ReadinessUnit = RawSubject['units'][number];
export type ReadinessQuestion = ReadinessUnit['questions'][number];

/** One subject of the check, ready for the page: names in the page's language plus its units and questions. */
export interface ReadinessSubject {
  slug: string;
  academicPath: string;
  subjectId: string;
  /** "Physics" / "Physique". */
  name: string;
  /** "O Level". */
  level: string;
  units: ReadinessUnit[];
  questionCount: number;
}

const RAW = readinessJson as RawSubject[];

function named(raw: RawSubject, lang: Lang): ReadinessSubject {
  const words = getDict(lang).tools.readiness;
  return {
    slug: raw.slug,
    academicPath: raw.academicPath,
    subjectId: raw.subjectId,
    name: words.subjectNames[raw.subjectId] ?? raw.subject,
    level: words.levels[raw.academicPath] ?? raw.academicPath,
    units: raw.units,
    questionCount: raw.units.reduce((n, u) => n + u.questions.length, 0),
  };
}

export const readinessSlugs = () => RAW.map((s) => s.slug);

export const readinessSubjects = (lang: Lang) => RAW.map((s) => named(s, lang));

export function readinessSubject(slug: string, lang: Lang): ReadinessSubject | undefined {
  const raw = RAW.find((s) => s.slug === slug);
  return raw ? named(raw, lang) : undefined;
}
