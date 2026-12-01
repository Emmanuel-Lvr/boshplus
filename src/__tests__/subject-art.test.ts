import { describe, expect, it } from '@jest/globals';
import { existsSync } from 'fs';

import { getSubjectsForAcademicPath } from '@/academic';
import { SUBJECT_ART, subjectArt, subjectArtKey } from '@/academic/subject-art';

const PATHS = ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const;
const everySubject = () => PATHS.flatMap((p) => getSubjectsForAcademicPath(p));

describe('subject art', () => {
  it('has a picture on disk for each of the thirty-nine kinds (History added for the Quiz Centre and Study Rooms)', () => {
    const keys = Object.keys(SUBJECT_ART);
    expect(keys).toHaveLength(39);
    for (const key of keys) expect(existsSync(`assets/images/subjects/subject-${key}.webp`)).toBe(true);
  });

  it('covers every subject in the catalogue, so no picker tile falls back to a plain icon', () => {
    const subjects = everySubject();
    expect(subjects.length).toBeGreaterThan(30);
    const missing = subjects.filter((s) => !subjectArt(s.id)).map((s) => s.id);
    expect(missing).toEqual([]);
  });

  it('keeps related subjects together and unrelated ones apart', () => {
    expect(subjectArtKey('ol-math')).toBe('mathematics');
    expect(subjectArtKey('al-further-math')).toBe('mathematics');
    expect(subjectArtKey('al-math')).toBe('mechanics');
    expect(subjectArtKey('al-math-stats')).toBe('statistics');
    expect(subjectArtKey('al-english')).toBe('literature');
    expect(subjectArtKey('al-english-lang')).toBe('english');
    expect(subjectArtKey('hnd-db')).toBe('databases');
    expect(subjectArtKey('hnd-cs')).toBe('computing');
    expect(subjectArtKey('hnd-marketing')).toBe(subjectArtKey('bts-marketing'));
    expect(subjectArtKey('bts-law')).toBe('law');
    expect(subjectArtKey('al-physics')).not.toBe(subjectArtKey('al-chem'));
  });

  it('gives nothing for an unknown subject, so the caller keeps its icon', () => {
    expect(subjectArt('not-a-subject')).toBeUndefined();
  });
});

describe('HND and BTS programme pictures', () => {
   
  const specialties = require('@/academic/syllabus/specialties.json') as { id: string; field: string }[];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fieldKindOf, programmeArt, FIELD_ART } = require('@/academic/subject-art') as typeof import('@/academic/subject-art');

  it('gives every official programme one of the eight pictures, by its field', () => {
    for (const s of specialties) expect([s.id, fieldKindOf(s.field)]).toEqual([s.id, expect.any(String)]);
    expect(fieldKindOf('Génie Informatique')).toBe('computing');
    expect(fieldKindOf('Information et Communication')).toBe('arts');
    expect(fieldKindOf('Tourisme, Hôtellerie et Restauration')).toBe('hospitality');
    expect(fieldKindOf('Économie Sociale et Familiale')).toBe('social');
    expect(programmeArt('hnd-computer-engineering-software-engineering')).toBe(FIELD_ART.computing);
    expect(subjectArt('hnd-computer-engineering-software-engineering')).toBe(FIELD_ART.computing);
    expect(programmeArt('al-bio')).toBeUndefined();
  });
});
