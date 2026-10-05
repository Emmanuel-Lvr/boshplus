import { brand, subjects as subjectColors, type SubjectKey } from '@/theme';

import { getContentForAcademicPath } from './filter';
import type { AcademicPath, PathScoped } from './types';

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
  /** HND / BTS programmes that study this subject. Absent means every programme. */
  programs?: string[];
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
  { id: 'hnd-cs', name: 'Computer Science', blurb: 'Databases, networks & software process', key: 'compsci', icon: 'terminal', glyph: '</>', programs: ['software-engineering', 'networks-telecoms'] },
  { id: 'hnd-db', name: 'Database Systems', blurb: 'SQL, normalisation & transactions', key: 'compsci', icon: 'storage', programs: ['software-engineering'] },
  { id: 'hnd-network', name: 'Computer Networks', blurb: 'Protocols, addressing & security', key: 'compsci', icon: 'lan', programs: ['networks-telecoms'] },
  { id: 'hnd-accounting', name: 'Financial Accounting', blurb: 'Ledgers, statements & costing', key: 'economics', icon: 'calculate', programs: ['accounting', 'banking-finance'] },
  { id: 'hnd-marketing', name: 'Marketing Principles', blurb: 'Markets, branding & consumers', key: 'english', icon: 'campaign', programs: ['marketing', 'management'] },
  { id: 'hnd-management', name: 'Management Principles', blurb: 'Planning, people & operations', key: 'physics', icon: 'groups', programs: ['management', 'marketing'] },
  { id: 'hnd-stats', name: 'Business Mathematics & Statistics', blurb: 'Quantitative methods for business', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'hnd-comm', name: 'Communication Skills', blurb: 'Reports, presentations & writing', key: 'english', icon: 'translate' },
]);

const BTS = forPath('BTS', [
  { id: 'bts-cs', name: 'Computer Science', blurb: 'Information systems, networks & algorithms', key: 'compsci', icon: 'terminal', glyph: '</>', programs: ['software-engineering', 'information-management', 'networks-telecoms'] },
  { id: 'bts-accounting', name: 'Accounting & Finance', blurb: 'Bookkeeping, statements & analysis', key: 'economics', icon: 'calculate', programs: ['accounting-management', 'banking-finance', 'information-management'] },
  { id: 'bts-law', name: 'Business Law', blurb: 'Contracts, companies & commercial law', key: 'chemistry', icon: 'gavel', programs: ['accounting-management', 'banking-finance', 'international-trade'] },
  { id: 'bts-trade', name: 'International Trade', blurb: 'Import, export & logistics', key: 'biology', icon: 'public', programs: ['international-trade'] },
  { id: 'bts-marketing', name: 'Marketing', blurb: 'Market studies & sales techniques', key: 'english', icon: 'campaign', programs: ['international-trade'] },
  { id: 'bts-math', name: 'Applied Mathematics', blurb: 'Financial & statistical mathematics', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'bts-english', name: 'English for Professionals', blurb: 'Workplace communication', key: 'physics', icon: 'translate' },
]);

const CATALOGUE: readonly Subject[] = [...GCE_OL, ...GCE_AL, ...HND, ...BTS];

export interface Specialization {
  id: string;
  title: string;
  blurb: string;
  icon: string;
}

const SPECIALIZATIONS: Partial<Record<AcademicPath, Specialization[]>> = {
  HND: [
    { id: 'software-engineering', title: 'Software Engineering', blurb: 'Programming, databases & systems design', icon: 'terminal' },
    { id: 'networks-telecoms', title: 'Networks & Telecommunications', blurb: 'Networking, security & infrastructure', icon: 'lan' },
    { id: 'accounting', title: 'Accounting', blurb: 'Financial accounting, costing & audit', icon: 'calculate' },
    { id: 'banking-finance', title: 'Banking & Finance', blurb: 'Banking operations & financial markets', icon: 'account_balance' },
    { id: 'marketing', title: 'Marketing', blurb: 'Consumer behaviour, branding & sales', icon: 'campaign' },
    { id: 'management', title: 'Management', blurb: 'Organisations, people & operations', icon: 'groups' },
  ],
  BTS: [
    { id: 'software-engineering', title: 'Software Engineering', blurb: 'Génie logiciel: development & testing', icon: 'terminal' },
    { id: 'information-management', title: 'Information Management Systems', blurb: 'Informatique de gestion: business software', icon: 'storage' },
    { id: 'networks-telecoms', title: 'Networks & Telecommunications', blurb: 'Réseaux et télécoms', icon: 'lan' },
    { id: 'accounting-management', title: 'Accounting & Management', blurb: 'Comptabilité et gestion', icon: 'calculate' },
    { id: 'banking-finance', title: 'Banking & Finance', blurb: 'Banque et finance', icon: 'account_balance' },
    { id: 'international-trade', title: 'International Trade', blurb: 'Commerce international', icon: 'public' },
  ],
};

/** Programmes a student can pick on HND / BTS. Empty for GCE. */
export const getSpecializations = (path: AcademicPath): Specialization[] => SPECIALIZATIONS[path] ?? [];

export const getSpecialization = (path: AcademicPath, id?: string): Specialization | undefined => (id ? getSpecializations(path).find((s) => s.id === id) : undefined);

/**
 * The subjects a student on `path` can choose from. When `specialization` is given, subjects that
 * belong only to other programmes are left out.
 */
export function getSubjectsForAcademicPath(path: AcademicPath, specialization?: string): Subject[] {
  return getContentForAcademicPath(CATALOGUE, path).filter((s) => !specialization || !s.programs || s.programs.includes(specialization));
}

/** Looks a subject up by id. Ids are globally unique, and each carries its own `academicPath`. */
export const getSubject = (id: string): Subject | undefined => CATALOGUE.find((s) => s.id === id);

/** Keeps only ids that are real subjects of `path` (and `specialization`), in catalogue order, without duplicates. */
export function sanitizeSubjects(path: AcademicPath, ids: readonly string[], specialization?: string): string[] {
  const allowed = new Set(getSubjectsForAcademicPath(path, specialization).map((s) => s.id));
  return [...new Set(ids)].filter((id) => allowed.has(id));
}

/** Picker colours for a subject, taken from the fixed subject colour mapping. */
export function subjectTheme(key: SubjectKey) {
  const tints = {
    math: brand.primaryTint,
    physics: brand.purpleTint,
    chemistry: brand.chemTint,
    english: brand.engTint,
    compsci: brand.csTint,
    biology: brand.bioTint,
    economics: brand.econTint,
  } satisfies Record<SubjectKey, string>;
  return { color: subjectColors[key].color, edge: subjectColors[key].edge, tint: tints[key] };
}
