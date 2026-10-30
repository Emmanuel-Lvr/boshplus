import { describe, expect, it } from '@jest/globals';

import official from '@/academic/syllabus/gce-official.json';
import type { AcademicProfile } from '@/academic';
import { getSubject } from '@/academic/subjects';
import { topicsFor } from '@/server/practice-topics';
import { gceContextFor, MAX_SYLLABUS_CHARS } from '@/server/syllabus';

type Entry = { name: string; syllabus?: { source: string; text: string }; report?: { year: number } };
const data = official as Record<string, Entry>;
const text = (key: string) => (data[key].syllabus?.text ?? '').toLowerCase();
const al = (subjects: string[]): AcademicProfile => ({ path: 'GCE_AL', subjects });

/** The A Level syllabuses supplied in October 2026 (docs/gce-syllabuses/official/A07*-digest.txt). */
const BOARD = ['A0790', 'A0745', 'A0775', 'A0740', 'A0780'];
const ALL = [...BOARD, 'A0725', 'A0755'];

describe('the A Level syllabuses', () => {
  it('stores each one within the size the tutor reads, next to its examiner report', () => {
    for (const key of ALL) {
      expect(text(key).length).toBeGreaterThan(3000);
      expect(text(key).length).toBeLessThanOrEqual(MAX_SYLLABUS_CHARS);
      expect(data[key].report?.year).toBe(2024);
    }
  });

  it('names each source for what it is', () => {
    for (const key of BOARD) expect(data[key].syllabus?.source).toMatch(/^GCE Board Advanced Level syllabus \d{3} /);
    expect(data.A0725.syllabus?.source).toMatch(/^Economics teaching syllabus .*Ministry of Secondary Education/);
    expect(data.A0755.syllabus?.source).toMatch(/^DRAFT .*Ministry of Secondary Education, February 2019/);
  });

  it('covers each subject to its last topic', () => {
    const last: Record<string, string[]> = {
      A0790: ['syllogism', 'negritude', 'discourse on method', 'the problem of evil'],
      A0745: ['translation', 'faux amis', 'dénouement'],
      A0775: ['de moivre', 'lagrange', 'fermat', 'oblique impact', 'continuity correction'],
      A0740: ['millon', 'food security', 'emulsions', 'kwashiorkor', 'jam making'],
      A0780: ['data-analysis', "kirchhoff's laws", 'de broglie', 'heisenberg', 'option 4 medical physics', 'ct scanners'],
      A0725: ['production possibility curve', 'kinked demand curve', 'transfer earnings', 'accelerator', 'beac', 'j-curve', 'phillips curve', 'population policy'],
      A0755: ['lower sixth', 'upper sixth', 'plate tectonics', 'three-point problem', 'cameroon volcanic line'],
    };
    for (const [key, parts] of Object.entries(last)) for (const part of parts) expect(text(key)).toContain(part);
  });

  it('keeps the Biology syllabus the project already had (the copy supplied again is the same file)', () => {
    expect(data.A0710.syllabus?.source).toMatch(/does not name its publisher/);
  });
});

describe('what the tutor and Practice get', () => {
  it('has A Level Geology and Food Science subjects with the Board codes, so their syllabuses are reachable', () => {
    expect(getSubject('al-geology')).toMatchObject({ code: '755', academicPath: 'GCE_AL' });
    expect(getSubject('al-food')).toMatchObject({ code: '740', academicPath: 'GCE_AL' });
    expect(gceContextFor(al(['al-geology'])).official).toMatch(/GEOLOGY OF CAMEROON/);
    expect(gceContextFor(al(['al-food'])).official).toMatch(/COMMUNITY HEALTH AND NUTRITION/);
  });

  it('moves the subjects off the unofficial outline', () => {
    for (const id of ['al-philosophy', 'al-french', 'al-further-math', 'al-physics', 'al-econ']) expect(gceContextFor(al([id])).unofficial).toBeNull();
  });

  it('offers practice topics in each syllabus order', () => {
    const titles = (id: string) => topicsFor(al([id]))[0].topics.map((t) => t.title);
    expect(titles('al-philosophy')[0]).toBe('Logic');
    expect(titles('al-further-math').at(-1)).toBe('Probability Distributions');
    expect(titles('al-physics')[0]).toBe('Physical Quantities and Measurement');
    expect(titles('al-physics').at(-1)).toMatch(/^Options/);
    expect(titles('al-econ')[0]).toBe('Resource Allocation');
    expect(titles('al-geology').at(-1)).toBe('Geology of Cameroon (Upper Sixth)');
    expect(titles('al-french')).toContain('Traduction');
    expect(titles('al-food').length).toBeGreaterThan(5);
  });
});
