/** The illustrated picture for each kind of subject. Sixteen pictures cover every subject in the catalogue: several subjects share one. */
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
  'ol-citizenship': 'citizenship',
  'al-math': 'mathematics',
  'al-math-stats': 'mathematics',
  'al-further-math': 'mathematics',
  'al-physics': 'physics',
  'al-chem': 'chemistry',
  'al-bio': 'biology',
  'al-cs': 'computing',
  'al-ict': 'computing',
  'al-econ': 'economics',
  'al-english': 'literature',
  'al-geo': 'geography',
  'al-accounting': 'accounting',
  'al-english-lang': 'english',
  'al-french': 'french',
  'al-philosophy': 'logic',
  'al-religious': 'citizenship',
  'hnd-cs': 'computing',
  'hnd-db': 'computing',
  'hnd-network': 'computing',
  'hnd-accounting': 'accounting',
  'hnd-marketing': 'business',
  'hnd-management': 'business',
  'hnd-stats': 'mathematics',
  'hnd-comm': 'english',
  'bts-cs': 'computing',
  'bts-accounting': 'accounting',
  'hnd-swe-computer-technology': 'computing',
  'hnd-swe-information-systems': 'computing',
  'hnd-swe-system-analysis': 'computing',
  'hnd-swe-discrete-math': 'mathematics',
  'hnd-swe-digital-electronics': 'physics',
  'hnd-swe-digital-literacy': 'computing',
  'hnd-swe-case-study': 'computing',
  'hnd-swe-practice': 'computing',
  'hnd-swe-english': 'english',
  'hnd-swe-french': 'french',
  'hnd-swe-entrepreneurship': 'business',
  'hnd-swe-law': 'law',
  'bts-law': 'law',
  'bts-trade': 'business',
  'bts-marketing': 'business',
  'bts-math': 'mathematics',
  'bts-english': 'english',
};

export const subjectArtKey = (subjectId: string): SubjectArtKey | undefined => ART_FOR[subjectId];

/** The picture for a subject, or undefined when it has none (callers then draw the subject's icon). */
export const subjectArt = (subjectId: string) => {
  const key = ART_FOR[subjectId];
  return key ? SUBJECT_ART[key] : undefined;
};
