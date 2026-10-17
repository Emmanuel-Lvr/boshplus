import { describe, expect, it } from '@jest/globals';

import official from '@/academic/syllabus/gce-official.json';
import type { AcademicProfile } from '@/academic';
import { getSubject } from '@/academic/subjects';
import { topicsFor } from '@/server/practice-topics';
import { gceContextFor, MAX_SYLLABUS_CHARS } from '@/server/syllabus';

type Entry = { name: string; syllabus?: { source: string; text: string }; report?: { year: number } };
const data = official as Record<string, Entry>;
const lower = (s: string) => s.toLowerCase();

describe('the Computer Science and ICT syllabuses', () => {
  it('stores all three, each within the size the tutor reads', () => {
    for (const key of ['A0795', 'A0796', 'O0595']) {
      const text = data[key].syllabus?.text ?? '';
      expect(text.length).toBeGreaterThan(5000);
      expect(text.length).toBeLessThanOrEqual(MAX_SYLLABUS_CHARS);
      expect(data[key].syllabus?.source).toMatch(/Inspectorate of Pedagogy/);
    }
  });

  it('covers every module of A Level Computer Science, including the last topics', () => {
    const text = lower(data.A0795.syllabus?.text ?? '');
    for (const part of ['computer applications and socio-economic', 'software', 'computer networks', 'data structures and algorithms', 'programming', 'software development i', 'computer science project', 'computer organization and architecture', 'information systems', 'database systems', 'software development ii', 'mini projects', 'critical path', 'turing', 'normalisation', 'deadlock', 'round robin', 'karnaugh']) expect(text).toContain(part);
  });

  it('covers every module of A Level ICT', () => {
    const text = lower(data.A0796.syllabus?.text ?? '');
    for (const part of ['computing systems and components', 'impacting society with digital technology', 'building ict systems', 'communication, resource sharing', 'practical problem solving', 'risc and cisc', 'normalisation', 'logic gates', 'osi', 'cloud']) expect(text).toContain(part);
  });

  it('covers every module of O Level Computer Science (Forms 3 to 5)', () => {
    const text = lower(data.O0595.syllabus?.text ?? '');
    for (const part of ['form 3', 'form 4', 'form 5', 'operating system and networks', 'application packages', 'hardware systems and system maintenance', 'number systems', 'information systems and data resource', 'technology and society', 'software development and projects', 'logic gates', 'mail merge']) expect(text).toContain(part);
  });

  it('keeps the examiner reports that were already there', () => {
    expect(data.A0795.report).toBeTruthy();
    expect(data.O0595.report).toBeTruthy();
  });

  it('has an A Level ICT subject with the Board code', () => {
    expect(getSubject('al-ict')).toMatchObject({ code: '796', name: 'Information and Communication Technology' });
  });
});

describe('what the tutor and Practice get', () => {
  const al = (subjects: string[]): AcademicProfile => ({ path: 'GCE_AL', subjects });
  const ol: AcademicProfile = { path: 'GCE_OL', subjects: ['ol-cs'] };

  it('gives the tutor the official text for each subject', () => {
    expect(gceContextFor(al(['al-cs'])).official).toMatch(/Computer Organization and Architecture/);
    expect(gceContextFor(al(['al-ict'])).official).toMatch(/Building ICT Systems/);
    expect(gceContextFor(ol).official).toMatch(/Hardware Systems and System Maintenance/);
    expect(gceContextFor(al(['al-cs'])).unofficial).toBeNull();
  });

  it('offers practice topics in the syllabus order, each year labelled', () => {
    const cs = topicsFor(al(['al-cs']))[0].topics;
    expect(cs).toHaveLength(12);
    expect(cs[0].title).toMatch(/Lower Sixth/);
    expect(cs[11].title).toMatch(/Upper Sixth/);
    expect(topicsFor(al(['al-ict']))[0].topics).toHaveLength(5);
    const o = topicsFor(ol)[0].topics;
    expect(o).toHaveLength(7);
    expect(o.map((t) => t.title).join(' ')).toMatch(/Form 3.*Form 4.*Form 5/);
  });

  it('only names things the syllabus has in the hints', () => {
    const cases: [string, AcademicProfile][] = [['A0795', al(['al-cs'])], ['A0796', al(['al-ict'])], ['O0595', ol]];
    for (const [key, profile] of cases) {
      const text = lower(data[key].syllabus?.text ?? '');
      for (const t of topicsFor(profile)[0].topics) {
        const lead = lower(t.title.replace(/\s*\((Lower Sixth|Upper Sixth|Form \d)\)/, '')).split(/,| and /)[0].trim();
        expect(text).toContain(lead.slice(0, 18));
      }
    }
  });
});
