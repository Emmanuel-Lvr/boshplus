import { describe, expect, it } from '@jest/globals';

import { getSubject, getSubjectsForAcademicPath, sanitizeSubjects } from '@/academic';
import { HND_SWE_SPECIALTY } from '@/academic/subjects';
import { subjectArtKey } from '@/academic/subject-art';

describe('HND Software Engineering subjects', () => {
  it('are the 12 papers set at the HND exam, in order', () => {
    expect(getSubjectsForAcademicPath('HND', HND_SWE_SPECIALTY).map((s) => s.name)).toEqual([
      'Computer Technology',
      'Information Systems',
      'System Analysis and Design',
      'Discrete Mathematics',
      'Digital Electronics',
      'Digital Literacy',
      'Case Study',
      'Practice of Computer',
      'English Language',
      'French Language',
      'Enterprise Creation and Entrepreneurship',
      'Law and Citizenship Education',
    ]);
  });

  it('each has a picture, and can be looked up by id', () => {
    for (const s of getSubjectsForAcademicPath('HND', HND_SWE_SPECIALTY)) {
      expect(subjectArtKey(s.id)).toBeDefined();
      expect(getSubject(s.id)?.academicPath).toBe('HND');
    }
  });

  it('do not appear for other HND specialties or without a specialty, which keep the general list', () => {
    const general = getSubjectsForAcademicPath('HND').map((s) => s.id);
    expect(general).toContain('hnd-cs');
    expect(general.some((id) => id.startsWith('hnd-swe-'))).toBe(false);
    expect(getSubjectsForAcademicPath('HND', 'hnd-food-technology').map((s) => s.id)).toEqual(general);
  });

  it('keeps only SWE subjects for a SWE student (old general picks are dropped)', () => {
    expect(sanitizeSubjects('HND', ['hnd-cs', 'hnd-swe-discrete-math'], HND_SWE_SPECIALTY)).toEqual(['hnd-swe-discrete-math']);
    expect(sanitizeSubjects('HND', ['hnd-swe-discrete-math'])).toEqual([]);
  });
});
