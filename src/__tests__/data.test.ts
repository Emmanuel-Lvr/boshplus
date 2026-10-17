import { describe, expect, it } from '@jest/globals';

import digests from '@/academic/syllabus/digests.json';
import official from '@/academic/syllabus/gce-official.json';
import outline from '@/academic/syllabus/gce-outline.json';
import { officialSpecialtiesFor } from '@/academic/syllabus';
import { ACADEMIC_PATHS, getSubjectsForAcademicPath } from '@/academic';

describe('syllabus data files', () => {
  it('has a substantial digest for almost every HND and BTS specialty', () => {
    const all = [...officialSpecialtiesFor('HND'), ...officialSpecialtiesFor('BTS')];
    const thin = all.filter((s) => ((digests as Record<string, string>)[s.id] ?? '').length < 400);
    expect(thin.length).toBeLessThanOrEqual(3);
  });

  it('has Board or collected data for every GCE subject that has a code', () => {
    const missing: string[] = [];
    for (const path of ['GCE_OL', 'GCE_AL'] as const) {
      const level = path === 'GCE_OL' ? 'O' : 'A';
      for (const subject of getSubjectsForAcademicPath(path)) {
        if (!subject.code) continue;
        const known = `${level}${subject.code.padStart(4, '0')}` in (official as Record<string, unknown>) || `${level}${subject.code}` in (outline as Record<string, unknown>);
        if (!known) missing.push(`${path} ${subject.name} (${subject.code})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('holds the three syllabuses published by the Board, the Biology syllabus and the Computer Science and ICT syllabuses', () => {
    const withSyllabus = Object.entries(official as Record<string, { syllabus?: unknown }>).filter(([, v]) => v.syllabus).map(([k]) => k).sort();
    expect(withSyllabus).toEqual(['A0710', 'A0730', 'A0795', 'A0796', 'O0550', 'O0590', 'O0595']);
  });

  it('keeps every path represented in the catalogue', () => {
    for (const path of ACADEMIC_PATHS) expect(getSubjectsForAcademicPath(path).length).toBeGreaterThan(3);
  });
});
