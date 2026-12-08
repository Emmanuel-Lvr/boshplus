import { getOfficialSpecialty } from './syllabus';

/** The illustrated picture for each kind of subject. Thirty-eight pictures cover every subject in the catalogue: a few closely related subjects share one. */
export const SUBJECT_ART = {
  mathematics: require('../../assets/images/subjects/subject-mathematics.webp'),
  logic: require('../../assets/images/subjects/subject-logic.webp'),
  english: require('../../assets/images/subjects/subject-english.webp'),
  literature: require('../../assets/images/subjects/subject-literature.webp'),
  french: require('../../assets/images/subjects/subject-french.webp'),
  physics: require('../../assets/images/subjects/subject-physics.webp'),
  chemistry: require('../../assets/images/subjects/subject-chemistry.webp'),
  biology: require('../../assets/images/subjects/subject-biology.webp'),
  computing: require('../../assets/images/subjects/subject-computing.webp'),
  economics: require('../../assets/images/subjects/subject-economics.webp'),
  accounting: require('../../assets/images/subjects/subject-accounting.webp'),
  geography: require('../../assets/images/subjects/subject-geography.webp'),
  food: require('../../assets/images/subjects/subject-food.webp'),
  citizenship: require('../../assets/images/subjects/subject-citizenship.webp'),
  law: require('../../assets/images/subjects/subject-law.webp'),
  business: require('../../assets/images/subjects/subject-business.webp'),
  'information-systems': require('../../assets/images/subjects/subject-information-systems.webp'),
  engineering: require('../../assets/images/subjects/subject-engineering.webp'),
  marketing: require('../../assets/images/subjects/subject-marketing.webp'),
  mechanics: require('../../assets/images/subjects/subject-mechanics.webp'),
  management: require('../../assets/images/subjects/subject-management.webp'),
  trade: require('../../assets/images/subjects/subject-trade.webp'),
  commerce: require('../../assets/images/subjects/subject-commerce.webp'),
  electronics: require('../../assets/images/subjects/subject-electronics.webp'),
  geology: require('../../assets/images/subjects/subject-geology.webp'),
  philosophy: require('../../assets/images/subjects/subject-philosophy.webp'),
  'religious-studies': require('../../assets/images/subjects/subject-religious-studies.webp'),
  databases: require('../../assets/images/subjects/subject-databases.webp'),
  networks: require('../../assets/images/subjects/subject-networks.webp'),
  'business-maths': require('../../assets/images/subjects/subject-business-maths.webp'),
  entrepreneurship: require('../../assets/images/subjects/subject-entrepreneurship.webp'),
  communication: require('../../assets/images/subjects/subject-communication.webp'),
  statistics: require('../../assets/images/subjects/subject-statistics.webp'),
  'case-study': require('../../assets/images/subjects/subject-case-study.webp'),
  'digital-literacy': require('../../assets/images/subjects/subject-digital-literacy.webp'),
  'computer-technology': require('../../assets/images/subjects/subject-computer-technology.webp'),
  'practice-computer': require('../../assets/images/subjects/subject-practice-computer.webp'),
  ict: require('../../assets/images/subjects/subject-ict.webp'),
  /** History (the Quiz Centre's trivia topic and Study Room subjects): a scroll, an hourglass and a quill. */
  history: require('../../assets/images/subjects/subject-history.webp'),
} as const;

export type SubjectArtKey = keyof typeof SUBJECT_ART;

/** Which picture a subject (by its catalogue id) uses. A subject not listed has no picture and keeps its icon. */
const ART_FOR: Record<string, SubjectArtKey> = {
  'ol-math': 'mathematics',
  'ol-english': 'english',
  'ol-french': 'french',
  'ol-physics': 'physics',
  'ol-chem': 'chemistry',
  'ol-bio': 'biology',
  'ol-cs': 'computing',
  'ol-econ': 'economics',
  'ol-geo': 'geography',
  'ol-addmath': 'mathematics',
  'ol-logic': 'logic',
  'ol-food': 'food',
  'ol-commerce': 'commerce',
  'ol-citizenship': 'citizenship',
  'al-math': 'mechanics',
  'al-math-stats': 'statistics',
  'al-further-math': 'mathematics',
  'al-physics': 'physics',
  'al-chem': 'chemistry',
  'al-bio': 'biology',
  'al-cs': 'computing',
  'al-ict': 'ict',
  'al-econ': 'economics',
  'al-english': 'literature',
  'al-geo': 'geography',
  'al-geology': 'geology',
  'al-food': 'food',
  'al-accounting': 'accounting',
  'al-english-lang': 'english',
  'al-french': 'french',
  'al-philosophy': 'philosophy',
  'al-religious': 'religious-studies',
  'hnd-cs': 'computing',
  'hnd-db': 'databases',
  'hnd-network': 'networks',
  'hnd-accounting': 'accounting',
  'hnd-marketing': 'marketing',
  'hnd-management': 'management',
  'hnd-stats': 'business-maths',
  'hnd-comm': 'communication',
  'bts-cs': 'computing',
  'bts-accounting': 'accounting',
  'hnd-swe-computer-technology': 'computer-technology',
  'hnd-swe-information-systems': 'information-systems',
  'hnd-swe-system-analysis': 'computing',
  'hnd-swe-discrete-math': 'mathematics',
  'hnd-swe-digital-electronics': 'electronics',
  'hnd-swe-digital-literacy': 'digital-literacy',
  'hnd-swe-case-study': 'case-study',
  'hnd-swe-practice': 'practice-computer',
  'hnd-swe-english': 'english',
  'hnd-swe-french': 'french',
  'hnd-swe-entrepreneurship': 'entrepreneurship',
  'hnd-swe-law': 'law',
  'bts-law': 'law',
  'bts-trade': 'trade',
  'bts-marketing': 'marketing',
  'bts-math': 'mathematics',
  'bts-english': 'english',
};

export const subjectArtKey = (subjectId: string): SubjectArtKey | undefined => ART_FOR[subjectId];

/**
 * The eight pictures for HND and BTS programmes, by kind. A programme (an official MINESUP specialty) is one course on
 * Learn; its picture comes from its field (the ministry's own grouping, in English or French).
 */
export const FIELD_ART = {
  engineering: require('../../assets/images/subjects/field-engineering.webp'),
  computing: require('../../assets/images/subjects/field-computing.webp'),
  business: require('../../assets/images/subjects/field-business.webp'),
  agriculture: require('../../assets/images/subjects/field-agriculture.webp'),
  health: require('../../assets/images/subjects/field-health.webp'),
  hospitality: require('../../assets/images/subjects/field-hospitality.webp'),
  arts: require('../../assets/images/subjects/field-arts.webp'),
  social: require('../../assets/images/subjects/field-social.webp'),
} as const;

export type FieldArtKey = keyof typeof FIELD_ART;

/** A programme's kind, from its field name (every field in specialties.json is covered; see the test). */
export function fieldKindOf(field: string): FieldArtKey | undefined {
  const f = field.toLowerCase();
  if (/informatique|computer|réseaux|networks|télécom|telecom/.test(f)) return 'computing';
  if (/engineering|génie|industri/.test(f)) return 'engineering';
  if (/agri|élevage|environ|water|eau|food sciences/.test(f)) return 'agriculture';
  if (/medic|médic|santé|biomédic|health/.test(f)) return 'health';
  if (/touris|hôtel|hotel|restauration/.test(f)) return 'hospitality';
  if (/social|familiale|home economics/.test(f)) return 'social';
  if (/arts|culture|communication|education|éducation/.test(f)) return 'arts';
  if (/gestion|management|business|finance|commerce|juridique|legal/.test(f)) return 'business';
  return undefined;
}

/** The picture of an HND/BTS programme (by specialty id), or undefined for anything else. */
export function programmeArt(specialtyId: string) {
  const specialty = getOfficialSpecialty(specialtyId);
  const kind = specialty ? fieldKindOf(specialty.field) : undefined;
  return kind ? FIELD_ART[kind] : undefined;
}

/** The picture for a subject (or an HND/BTS programme), or undefined when it has none (callers then draw its icon). */
export const subjectArt = (subjectId: string) => {
  const key = ART_FOR[subjectId];
  return key ? SUBJECT_ART[key] : programmeArt(subjectId);
};
