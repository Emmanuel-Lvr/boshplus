import { describe, expect, it } from '@jest/globals';

import official from '@/academic/syllabus/gce-official.json';
import type { AcademicProfile } from '@/academic';
import { getSubject } from '@/academic/subjects';
import { topicsFor } from '@/server/practice-topics';
import { gceContextFor, MAX_SYLLABUS_CHARS } from '@/server/syllabus';
import { systemPromptFor } from '@/server/tutor-prompt';

type Entry = { name: string; syllabus?: { source: string; text: string }; report?: { year: number } };
const data = official as Record<string, Entry>;
const text = (key: string) => (data[key].syllabus?.text ?? '').toLowerCase();
const ol = (subjects: string[]): AcademicProfile => ({ path: 'GCE_OL', subjects });

/** The O Level syllabuses supplied in October 2026 (docs/gce-syllabuses/official/O05*-digest.txt). */
const BOARD_2011 = ['O0570', 'O0575', 'O0530', 'O0545', 'O0540'];
const ALL = [...BOARD_2011, 'O0520', 'O0515', 'O0580', 'O0562', 'O0595'];

describe('the O Level syllabuses', () => {
  it('stores each one within the size the tutor reads, next to the examiner report it already had', () => {
    for (const key of ALL) {
      expect(text(key).length).toBeGreaterThan(3000);
      expect(text(key).length).toBeLessThanOrEqual(MAX_SYLLABUS_CHARS);
      expect(data[key].report).toBeTruthy();
    }
  });

  it('names each source for what it is: only the Board documents claim to be the Board syllabus', () => {
    for (const key of BOARD_2011) expect(data[key].syllabus?.source).toMatch(/^GCE Board Ordinary Level syllabus \d{3} .*2011/);
    expect(data.O0520.syllabus?.source).toMatch(/GCE Board Ordinary Level Commerce syllabus.*scheme of work/);
    expect(data.O0515.syllabus?.source).toMatch(/Ministry of Secondary Education/);
    // Found online (kamerpower.com): the Board's own Physics and Citizenship syllabuses.
    expect(data.O0580.syllabus?.source).toMatch(/^GCE Board Ordinary Level syllabus 580 Physics/);
    expect(data.O0562.syllabus?.source).toMatch(/^GCE Board Ordinary Level syllabus 562 Citizenship Education/);
    // Computer Science keeps the Ministry syllabus and adds the Board's own ICT syllabus after it.
    expect(data.O0595.syllabus?.source).toMatch(/Inspectorate of Pedagogy.*; and GCE Board 595 ICT/);
  });

  it('covers each subject to its last topic', () => {
    const last: Record<string, string[]> = {
      O0570: ['standard form', 'alternate segment theorem', 'tree diagrams', 'shear and stretch'],
      O0575: ['linear programming', 'group theory', 'lami', 'binomial distribution'],
      O0530: ['directed writing', 'minutes of a meeting', 'at least 450 words', 'spoken english'],
      O0545: ['translation', 'concordance des temps', 'proverbs'],
      O0540: ['kwashiorkor', 'maillard', 'pressure cooker', 'invitations'],
      O0520: ['bill of lading', 'beac', 'incoterms', 'chambers of commerce'],
      O0515: ['form 3', 'form 4', 'form 5', 'faraday', 'haber', 'titanium', 'polymers'],
      O0580: ['school-based assessment', 'free-body diagrams', 'half-life', 'transformer', 'electromagnetic spectrum'],
      O0562: ['stimulus question', 'highway code', 'coat of arms', 'tax evasion', 'globalisation'],
      O0595: ['form 3', 'mail merge', 'spreadsheets', '#div/0!', 'phishing'],
    };
    for (const [key, parts] of Object.entries(last)) for (const part of parts) expect(text(key)).toContain(part);
  });

  it('carries no study-site watermark from the copies', () => {
    for (const key of ALL) for (const mark of ['meetlearn', 'cameroonhnd', 'kamerpower']) expect(text(key)).not.toContain(mark);
  });

  it('warns where the 2011 exam structure is older than the examiner report', () => {
    expect(text('O0570')).toMatch(/2023 examiner report describes a newer structure/);
    expect(text('O0520')).toMatch(/2023 examiner report describes a newer structure/);
    expect(systemPromptFor(ol(['ol-math']))).toContain('the report is newer, so follow it');
  });
});

describe('what the tutor and Practice get', () => {
  it('has an O Level Commerce subject with the Board code, so the Commerce syllabus is reachable', () => {
    expect(getSubject('ol-commerce')).toMatchObject({ code: '520', name: 'Commerce', academicPath: 'GCE_OL' });
    expect(gceContextFor(ol(['ol-commerce'])).official).toMatch(/BUSINESS OWNERSHIP/);
  });

  it('gives one subject its whole syllabus, and moves it off the unofficial outline', () => {
    const maths = gceContextFor(ol(['ol-math']));
    expect(maths.official).toContain('11 STATISTICS AND PROBABILITY');
    expect(maths.unofficial).toBeNull();
  });

  it('shares the room fairly when a student takes many subjects: every subject and every report still arrives', () => {
    const subjects = ['ol-math', 'ol-addmath', 'ol-english', 'ol-french', 'ol-physics', 'ol-chem', 'ol-bio', 'ol-cs', 'ol-commerce', 'ol-food', 'ol-geo'];
    const context = gceContextFor(ol(subjects)).official ?? '';
    expect(context.length).toBeLessThanOrEqual(30000);
    for (const id of subjects) {
      const subject = getSubject(id)!;
      expect(context).toContain(`(code ${subject.code}):`);
    }
    // the last subject's report is not cut off, and the shortened syllabuses still open with the exam and the topic map
    expect(context.match(/Examiner report \d{4}/g)?.length).toBe(subjects.length);
    expect(context).toContain('8 Modern physics; 9 Waves, sound and light'); // the end of the Physics topic map
  });

  it('offers practice topics in each syllabus order', () => {
    const titles = (id: string) => topicsFor(ol([id]))[0].topics.map((t) => t.title);
    expect(titles('ol-math')[0]).toBe('Numbers');
    expect(titles('ol-math')).toHaveLength(11);
    expect(titles('ol-chem')[0]).toMatch(/\(Form 3\)$/);
    expect(titles('ol-chem').at(-1)).toMatch(/\(Form 5\)$/);
    expect(titles('ol-physics')[0]).toBe('Forces');
    expect(titles('ol-physics').at(-1)).toBe('Waves, Sound and Light');
    expect(titles('ol-citizenship').at(-1)).toBe('Gender, Minorities and Topical Issues');
    expect(titles('ol-commerce')).toContain('Insurance');
    expect(titles('ol-french')[0]).toBe('Grammaire');
    for (const id of ['ol-addmath', 'ol-english', 'ol-food']) expect(titles(id).length).toBeGreaterThan(4);
  });
});
