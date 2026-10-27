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
  /**
   * Cameroon GCE Board subject code (for example `570`), where one was confirmed. The codes come from third-party
   * listings of the Board's syllabuses (kamerpower.com, open-exam-prep.com), not from Board documents, so check them
   * against the official syllabus before relying on them. Subjects without a confirmed code have none.
   */
  code?: string;
  /** Fixed subject colour token (same everywhere in the app). */
  key: SubjectKey;
  /** Material Symbols name. */
  icon: string;
  /** Text glyph used instead of the icon on the picker tile (maths / computing). */
  glyph?: string;
  /**
   * Only for students of these specialties (official ids from `./syllabus`). A specialty that has its own subjects gets
   * exactly those; every other student of the path gets the path's general subjects (the ones without this field).
   */
  specialties?: readonly string[];
}

type Seed = Omit<Subject, 'academicPath'>;
const forPath = (academicPath: AcademicPath, seeds: Seed[]): Subject[] => seeds.map((s) => ({ ...s, academicPath }));

const GCE_OL = forPath('GCE_OL', [
  { id: 'ol-math', code: '570', name: 'Mathematics', blurb: 'Algebra, geometry & statistics', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'ol-english', code: '530', name: 'English Language', blurb: 'Grammar, comprehension & essays', key: 'english', icon: 'menu_book' },
  { id: 'ol-french', code: '545', name: 'French', blurb: 'Grammar, reading & writing', key: 'english', icon: 'translate' },
  { id: 'ol-physics', code: '580', name: 'Physics', blurb: 'Mechanics, heat & electricity', key: 'physics', icon: 'wifi_tethering' },
  { id: 'ol-chem', code: '515', name: 'Chemistry', blurb: 'Matter, reactions & the periodic table', key: 'chemistry', icon: 'science' },
  { id: 'ol-bio', code: '510', name: 'Biology', blurb: 'Cells, plants & human body', key: 'biology', icon: 'mood' },
  { id: 'ol-cs', code: '595', name: 'Computer Science', blurb: 'Computing basics & programming', key: 'compsci', icon: 'terminal', glyph: '</>' },
  { id: 'ol-econ', code: '525', name: 'Economics', blurb: 'Demand, supply & money', key: 'economics', icon: 'trending_up' },
  { id: 'ol-geo', code: '550', name: 'Geography', blurb: 'Physical & human geography', key: 'biology', icon: 'public' },
  { id: 'ol-addmath', code: '575', name: 'Additional Mathematics', blurb: 'Calculus, algebra, trigonometry & kinematics', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'ol-logic', code: '590', name: 'Logic', blurb: 'Reasoning & argument', key: 'math', icon: 'psychology' },
  { id: 'ol-food', code: '540', name: 'Food and Nutrition', blurb: 'Nutrition, food & health', key: 'biology', icon: 'restaurant' },
  { id: 'ol-commerce', code: '520', name: 'Commerce', blurb: 'Trade, transport, banking & insurance', key: 'economics', icon: 'storefront' },
  { id: 'ol-citizenship', code: '562', name: 'Citizenship Education', blurb: 'Rights, duties & society', key: 'english', icon: 'volunteer_activism' },
]);

const GCE_AL = forPath('GCE_AL', [
  { id: 'al-math', code: '765', name: 'Pure Mathematics with Mechanics', blurb: 'Calculus, vectors & series (mechanics on the way)', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'al-math-stats', code: '770', name: 'Pure Mathematics with Statistics', blurb: 'Calculus, vectors & statistics', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'al-further-math', code: '775', name: 'Further Mathematics', blurb: 'Complex numbers, matrices & further calculus', key: 'math', icon: 'functions', glyph: '∑ √' },
  { id: 'al-physics', code: '780', name: 'Physics', blurb: 'Mechanics, waves & fields', key: 'physics', icon: 'wifi_tethering' },
  { id: 'al-chem', code: '715', name: 'Chemistry', blurb: 'Organic & physical chemistry', key: 'chemistry', icon: 'science' },
  { id: 'al-bio', code: '710', name: 'Biology', blurb: 'Genetics, ecology & physiology', key: 'biology', icon: 'mood' },
  { id: 'al-cs', code: '795', name: 'Computer Science', blurb: 'Algorithms, data & OOP', key: 'compsci', icon: 'terminal', glyph: '</>' },
  { id: 'al-ict', code: '796', name: 'Information and Communication Technology', blurb: 'Computers, networks, databases & the web', key: 'compsci', icon: 'computer' },
  { id: 'al-econ', code: '725', name: 'Economics', blurb: 'Micro & macro economics', key: 'economics', icon: 'trending_up' },
  { id: 'al-english', code: '735', name: 'Literature in English', blurb: 'Prose, poetry & drama', key: 'english', icon: 'menu_book' },
  { id: 'al-geo', code: '750', name: 'Geography', blurb: 'Physical, human & regional geography', key: 'biology', icon: 'public' },
  { id: 'al-geology', code: '755', name: 'Geology', blurb: 'Rocks, minerals, tectonics & hazards', key: 'biology', icon: 'landscape' },
  { id: 'al-food', code: '740', name: 'Food Science and Nutrition', blurb: 'Nutrition, food science & community health', key: 'biology', icon: 'restaurant' },
  { id: 'al-accounting', code: '705', name: 'Accounting', blurb: 'Ledgers, statements & analysis', key: 'economics', icon: 'calculate' },
  { id: 'al-english-lang', code: '730', name: 'English Language', blurb: 'Language, comprehension & essays', key: 'english', icon: 'menu_book' },
  { id: 'al-french', code: '745', name: 'French', blurb: 'Grammar, reading & writing', key: 'english', icon: 'translate' },
  { id: 'al-philosophy', code: '790', name: 'Philosophy', blurb: 'Ideas, ethics & argument', key: 'english', icon: 'psychology' },
  { id: 'al-religious', code: '785', name: 'Religious Studies', blurb: 'Belief, texts & ethics', key: 'english', icon: 'church' },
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

/**
 * HND Computer Engineering, option Software Engineering (SWE): the 12 papers actually set at the national HND exam,
 * taken from the paper headers of the 2020 to 2025 past papers (services/hnd-bank). Names follow the papers.
 */
export const HND_SWE_SPECIALTY = 'hnd-computer-engineering-software-engineering';
const SWE = [HND_SWE_SPECIALTY];
const HND_SWE = forPath('HND', [
  { id: 'hnd-swe-computer-technology', name: 'Computer Technology', blurb: 'Programming, web, databases & networks', key: 'compsci', icon: 'terminal', glyph: '</>', specialties: SWE },
  { id: 'hnd-swe-information-systems', name: 'Information Systems', blurb: 'System architecture, data & management', key: 'compsci', icon: 'account_tree', specialties: SWE },
  { id: 'hnd-swe-system-analysis', name: 'System Analysis and Design', blurb: 'Modelling, UML & database design', key: 'compsci', icon: 'schema', specialties: SWE },
  { id: 'hnd-swe-discrete-math', name: 'Discrete Mathematics', blurb: 'Logic, sets, graphs, calculus & probability', key: 'math', icon: 'functions', glyph: '∑ √', specialties: SWE },
  { id: 'hnd-swe-digital-electronics', name: 'Digital Electronics', blurb: 'Number systems, logic gates & circuits', key: 'physics', icon: 'memory', specialties: SWE },
  { id: 'hnd-swe-digital-literacy', name: 'Digital Literacy', blurb: 'Computer basics, office tools & the web', key: 'compsci', icon: 'computer', specialties: SWE },
  { id: 'hnd-swe-case-study', name: 'Case Study', blurb: 'Algorithms, databases & networking in practice', key: 'compsci', icon: 'work', specialties: SWE },
  { id: 'hnd-swe-practice', name: 'Practice of Computer', blurb: 'Hands-on programming & projects', key: 'compsci', icon: 'code', glyph: '</>', specialties: SWE },
  { id: 'hnd-swe-english', name: 'English Language', blurb: 'Comprehension, vocabulary & writing', key: 'english', icon: 'menu_book', specialties: SWE },
  { id: 'hnd-swe-french', name: 'French Language', blurb: 'Grammaire, compréhension & expression écrite', key: 'english', icon: 'translate', specialties: SWE },
  { id: 'hnd-swe-entrepreneurship', name: 'Enterprise Creation and Entrepreneurship', blurb: 'Enterprise, economics & company law', key: 'economics', icon: 'storefront', specialties: SWE },
  { id: 'hnd-swe-law', name: 'Law and Citizenship Education', blurb: 'Law, rights & civic duties', key: 'english', icon: 'gavel', specialties: SWE },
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

const CATALOGUE: readonly Subject[] = [...GCE_OL, ...GCE_AL, ...HND, ...HND_SWE, ...BTS];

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
export function getSubjectsForAcademicPath(path: AcademicPath, specialization?: string): Subject[] {
  const all = getContentForAcademicPath(CATALOGUE, path);
  const specialty = specialization ? resolveSpecialtyId(path, specialization) : undefined;
  const own = specialty ? all.filter((s) => s.specialties?.includes(specialty)) : [];
  return own.length ? own : all.filter((s) => !s.specialties);
}

/** Looks a subject up by id. Ids are globally unique, and each carries its own `academicPath`. */
export const getSubject = (id: string): Subject | undefined => CATALOGUE.find((s) => s.id === id);

/** Keeps only ids that are real subjects of `path` (and `specialization`), in catalogue order, without duplicates. */
export function sanitizeSubjects(path: AcademicPath, ids: readonly string[], specialization?: string): string[] {
  const allowed = new Set(getSubjectsForAcademicPath(path, specialization).map((s) => s.id));
  return [...new Set(ids)].filter((id) => allowed.has(id));
}
