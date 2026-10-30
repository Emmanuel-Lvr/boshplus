import { csLowerUnits } from './cs-al-lower';
import { csUpperUnits } from './cs-al-upper';
import type { Course } from './types';

/** GCE Advanced Level Computer Science: 11 modules over Lower and Upper Sixth, from the Ministry of Secondary Education syllabus (2020). */
export const csAL: Course = {
  id: 'cs-al',
  academicPath: 'GCE_AL',
  subjectId: 'al-cs',
  subject: 'Computer Science',
  level: 'GCE Advanced Level',
  levelTag: 'GCE A-Level',
  icon: 'terminal',
  theme: { accent: '#0891B2', edge: '#0E7490', light: '#67E8F9', ink: '#0E7490' },
  units: [...csLowerUnits, ...csUpperUnits],
};
