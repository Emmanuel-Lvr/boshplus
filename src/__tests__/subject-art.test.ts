import { describe, expect, it } from '@jest/globals';
import { existsSync } from 'fs';

import { getSubjectsForAcademicPath } from '@/academic';
import { SUBJECT_ART, subjectArt, subjectArtKey } from '@/academic/subject-art';

const PATHS = ['GCE_OL', 'GCE_AL', 'HND', 'BTS'] as const;
const everySubject = () => PATHS.flatMap((p) => getSubjectsForAcademicPath(p));

describe('subject art', () => {
  it('has a picture on disk for each of the sixteen kinds', () => {
    const keys = Object.keys(SUBJECT_ART);
    expect(keys).toHaveLength(16);
    for (const key of keys) expect(existsSync(`assets/images/subjects/subject-${key}.webp`)).toBe(true);
  });

  it('covers every subject in the catalogue, so no picker tile falls back to a plain icon', () => {
    const subjects = everySubject();
    expect(subjects.length).toBeGreaterThan(30);
    const missing = subjects.filter((s) => !subjectArt(s.id)).map((s) => s.id);
    expect(missing).toEqual([]);
  });

  it('keeps related subjects together and unrelated ones apart', () => {
    expect(subjectArtKey('al-math')).toBe('mathematics');
    expect(subjectArtKey('al-further-math')).toBe('mathematics');
    expect(subjectArtKey('al-english')).toBe('literature');
    expect(subjectArtKey('al-english-lang')).toBe('english');
    expect(subjectArtKey('hnd-db')).toBe('computing');
    expect(subjectArtKey('bts-law')).toBe('law');
    expect(subjectArtKey('al-physics')).not.toBe(subjectArtKey('al-chem'));
  });

  it('gives nothing for an unknown subject, so the caller keeps its icon', () => {
    expect(subjectArt('not-a-subject')).toBeUndefined();
  });
});
