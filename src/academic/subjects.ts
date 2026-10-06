import type { SubjectKey } from '@/theme';

import { getContentForAcademicPath } from './filter';
import { officialSpecialtiesFor, resolveSpecialtyId, specialtyTitle } from './syllabus';
import { pathInfo, type AcademicPath, type PathScoped } from './types';

/**
 * The subject catalogue. Every subject belongs to exactly one academic path, so "Mathematics" for
 * O/L and "Mathematics" for A/L are two different subjects with their own ids.
 */
export interface Subject extends PathScoped {
  id: string;
  name: string;
  blurb: string;
  /** Fixed subject colour token (same everywhere in the app). */
  key: SubjectKey;
  /** Material Symbols name. */
  icon: string;
  /** Text glyph used instead of the icon on the picker tile (maths / computing). */
  glyph?: string;
}

type Seed = Omit<Subject, 'academicPath'>;
const forPath = (academicPath: AcademicPath, seeds: Seed[]): Subject[] => seeds.map((s) => ({ ...s, academicPath }));

const GCE_OL = forPath('GCE_OL', [
  { id: 'ol-math', name: 'Mathematics', blurb: 'Algebra, geometry & statistics', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'ol-english', name: 'English Language', blurb: 'Grammar, comprehension & essays', key: 'english', icon: 'menu_book' },
  { id: 'ol-french', name: 'French', blurb: 'Grammar, reading & writing', key: 'english', icon: 'translate' },
  { id: 'ol-physics', name: 'Physics', blurb: 'Mechanics, heat & electricity', key: 'physics', icon: 'wifi_tethering' },
  { id: 'ol-chem', name: 'Chemistry', blurb: 'Matter, reactions & the periodic table', key: 'chemistry', icon: 'science' },
  { id: 'ol-bio', name: 'Biology', blurb: 'Cells, plants & human body', key: 'biology', icon: 'mood' },
  { id: 'ol-cs', name: 'Computer Science', blurb: 'Computing basics & programming', key: 'compsci', icon: 'terminal', glyph: '</>' },
  { id: 'ol-econ', name: 'Economics', blurb: 'Demand, supply & money', key: 'economics', icon: 'trending_up' },
  { id: 'ol-geo', name: 'Geography', blurb: 'Physical & human geography', key: 'biology', icon: 'public' },
]);

const GCE_AL = forPath('GCE_AL', [
  { id: 'al-math', name: 'Mathematics', blurb: 'Pure maths: calculus, vectors & series', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'al-physics', name: 'Physics', blurb: 'Mechanics, waves & fields', key: 'physics', icon: 'wifi_tethering' },
  { id: 'al-chem', name: 'Chemistry', blurb: 'Organic & physical chemistry', key: 'chemistry', icon: 'science' },
  { id: 'al-bio', name: 'Biology', blurb: 'Genetics, ecology & physiology', key: 'biology', icon: 'mood' },
  { id: 'al-cs', name: 'Computer Science', blurb: 'Algorithms, data & OOP', key: 'compsci', icon: 'terminal', glyph: '</>' },
  { id: 'al-econ', name: 'Economics', blurb: 'Micro & macro economics', key: 'economics', icon: 'trending_up' },
  { id: 'al-english', name: 'Literature in English', blurb: 'Prose, poetry & drama', key: 'english', icon: 'menu_book' },
  { id: 'al-geo', name: 'Geography', blurb: 'Physical, human & regional geography', key: 'biology', icon: 'public' },
]);

const HND = forPath('HND', [
  { id: 'hnd-cs', name: 'Computer Science', blurb: 'Databases, networks & software process', key: 'compsci', icon: 'terminal', glyph: '</>' },
  { id: 'hnd-db', name: 'Database Systems', blurb: 'SQL, normalisation & transactions', key: 'compsci', icon: 'storage' },
  { id: 'hnd-network', name: 'Computer Networks', blurb: 'Protocols, addressing & security', key: 'compsci', icon: 'lan' },
  { id: 'hnd-accounting', name: 'Financial Accounting', blurb: 'Ledgers, statements & costing', key: 'economics', icon: 'calculate' },
  { id: 'hnd-marketing', name: 'Marketing Principles', blurb: 'Markets, branding & consumers', key: 'english', icon: 'campaign' },
  { id: 'hnd-management', name: 'Management Principles', blurb: 'Planning, people & operations', key: 'physics', icon: 'groups' },
  { id: 'hnd-stats', name: 'Business Mathematics & Statistics', blurb: 'Quantitative methods for business', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'hnd-comm', name: 'Communication Skills', blurb: 'Reports, presentations & writing', key: 'english', icon: 'translate' },
]);

const BTS = forPath('BTS', [
  { id: 'bts-cs', name: 'Computer Science', blurb: 'Information systems, networks & algorithms', key: 'compsci', icon: 'terminal', glyph: '</>' },
  { id: 'bts-accounting', name: 'Accounting & Finance', blurb: 'Bookkeeping, statements & analysis', key: 'economics', icon: 'calculate' },
  { id: 'bts-law', name: 'Business Law', blurb: 'Contracts, companies & commercial law', key: 'chemistry', icon: 'gavel' },
  { id: 'bts-trade', name: 'International Trade', blurb: 'Import, export & logistics', key: 'biology', icon: 'public' },
  { id: 'bts-marketing', name: 'Marketing', blurb: 'Market studies & sales techniques', key: 'english', icon: 'campaign' },
  { id: 'bts-math', name: 'Applied Mathematics', blurb: 'Financial & statistical mathematics', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'bts-english', name: 'English for Professionals', blurb: 'Workplace communication', key: 'physics', icon: 'translate' },
]);

const CATALOGUE: readonly Subject[] = [...GCE_OL, ...GCE_AL, ...HND, ...BTS];

export interface Specialization {
  id: string;
  /** "Name" or "Name \u2014 Option". */
  title: string;
  /** The ministry's field of study, shown under the title and used to group the list. */
  blurb: string;
  icon: string;
}

/** HND / BTS: the official MINESUP specialties (see `./syllabus`). Empty for GCE. */
export const getSpecializations = (path: AcademicPath): Specialization[] =>
  officialSpecialtiesFor(path).map((s) => ({ id: s.id, title: specialtyTitle(s), blurb: s.field, icon: pathInfo(path).icon }));

/** Accepts ids saved before the official lists existed. */
export const getSpecialization = (path: AcademicPath, id?: string): Specialization | undefined => {
  const resolved = resolveSpecialtyId(path, id);
  return resolved ? getSpecializations(path).find((s) => s.id === resolved) : undefined;
};

/** The subjects a student on `path` can choose from. */
export function getSubjectsForAcademicPath(path: AcademicPath, _specialization?: string): Subject[] {
  return getContentForAcademicPath(CATALOGUE, path);
}

/** Looks a subject up by id. Ids are globally unique, and each carries its own `academicPath`. */
export const getSubject = (id: string): Subject | undefined => CATALOGUE.find((s) => s.id === id);

/** Keeps only ids that are real subjects of `path` (and `specialization`), in catalogue order, without duplicates. */
export function sanitizeSubjects(path: AcademicPath, ids: readonly string[], specialization?: string): string[] {
  const allowed = new Set(getSubjectsForAcademicPath(path, specialization).map((s) => s.id));
  return [...new Set(ids)].filter((id) => allowed.has(id));
}
