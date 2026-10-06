import { describe, expect, it } from '@jest/globals';

import { ACADEMIC_PATHS, getSpecialization, getSpecializations, getSubject, getSubjectsForAcademicPath, sanitizeSubjects } from '@/academic';
import { getOfficialSpecialty, officialSpecialtiesFor, resolveSpecialtyId } from '@/academic/syllabus';

describe('academic paths stay separate', () => {
  it('every subject belongs to exactly the path it is listed under', () => {
    for (const path of ACADEMIC_PATHS) {
      for (const subject of getSubjectsForAcademicPath(path)) expect(subject.academicPath).toBe(path);
    }
  });

  it('subject ids are unique across all paths', () => {
    const ids = ACADEMIC_PATHS.flatMap((p) => getSubjectsForAcademicPath(p).map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('drops subjects of another path instead of mixing them in', () => {
    const al = getSubjectsForAcademicPath('GCE_AL')[0].id;
    const ol = getSubjectsForAcademicPath('GCE_OL')[0].id;
    expect(sanitizeSubjects('GCE_OL', [ol, al])).toEqual([ol]);
    expect(sanitizeSubjects('HND', [ol, al])).toEqual([]);
  });

  it('GCE subject codes are unique within a path', () => {
    for (const path of ['GCE_OL', 'GCE_AL'] as const) {
      const codes = getSubjectsForAcademicPath(path).flatMap((s) => (s.code ? [s.code] : []));
      expect(new Set(codes).size).toBe(codes.length);
    }
  });

  it('keeps the A Level maths split', () => {
    expect(getSubject('al-math')?.code).toBe('765');
    expect(getSubject('al-math-stats')?.code).toBe('770');
    expect(getSubject('al-further-math')?.code).toBe('775');
  });
});

describe('official HND and BTS specialties (MINESUP)', () => {
  const distinct = (path: 'HND' | 'BTS') => new Set(officialSpecialtiesFor(path).map((s) => s.name)).size;

  it('matches the number of specialties the ministry states', () => {
    expect(distinct('BTS')).toBe(103);
    expect(distinct('HND')).toBe(130);
  });

  it('has unique ids and a field for every entry', () => {
    const all = [...officialSpecialtiesFor('HND'), ...officialSpecialtiesFor('BTS')];
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) {
      expect(s.field.length).toBeGreaterThan(2);
      expect(s.name.length).toBeGreaterThan(2);
    }
  });

  it('exposes them as specializations only for HND and BTS', () => {
    expect(getSpecializations('GCE_OL')).toEqual([]);
    expect(getSpecializations('GCE_AL')).toEqual([]);
    expect(getSpecializations('BTS').length).toBe(officialSpecialtiesFor('BTS').length);
  });

  it('still resolves the short ids saved by earlier versions', () => {
    for (const [path, id] of [
      ['HND', 'software-engineering'],
      ['HND', 'accounting'],
      ['HND', 'management'],
      ['BTS', 'software-engineering'],
      ['BTS', 'information-management'],
      ['BTS', 'international-trade'],
    ] as const) {
      const resolved = resolveSpecialtyId(path, id);
      expect(resolved).toBeDefined();
      expect(getOfficialSpecialty(resolved)?.path).toBe(path);
      expect(getSpecialization(path, id)?.title).toBeTruthy();
    }
    expect(resolveSpecialtyId('BTS', 'not-a-programme')).toBeUndefined();
  });
});
