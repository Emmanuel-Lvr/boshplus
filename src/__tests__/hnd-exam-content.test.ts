import { describe, expect, it } from '@jest/globals';

import hndExam from '@/academic/syllabus/hnd-exam.json';
import type { AcademicProfile } from '@/academic';
import { getOfficialSpecialty } from '@/academic/syllabus';
import { systemPromptFor } from '@/server/tutor-prompt';
import { hndExamContentFor } from '@/server/syllabus';

type Entry = { source: string; papers: { title: string; code: string | null; text: string }[] };
const data = hndExam as Record<string, Entry>;

const hnd = (specialization: string): AcademicProfile => ({ path: 'HND', subjects: [], specialization }) as unknown as AcademicProfile;
const SWE = 'hnd-computer-engineering-software-engineering';

describe('the HND exam content (CNOEC "new setting" papers)', () => {
  it('is filed under real HND specialties, each with papers', () => {
    expect(Object.keys(data).length).toBeGreaterThanOrEqual(18);
    for (const [id, entry] of Object.entries(data)) {
      expect(getOfficialSpecialty(id)?.path).toBe('HND');
      expect(entry.papers.length).toBeGreaterThan(0);
      for (const p of entry.papers) expect(p.text.length).toBeGreaterThan(50);
    }
  });

  it('carries no trace of the study site the copies came from', () => {
    const all = JSON.stringify(data).toLowerCase();
    for (const banner of ['cameroonhnd', 'cmr hnd platform', 'learn today, lead tomorrow', '678866022']) expect(all).not.toContain(banner);
  });

  it('keeps the two Computer Engineering options apart', () => {
    const titles = (id: string) => data[id].papers.map((p) => p.title.toLowerCase());
    expect(titles('hnd-computer-engineering-computer-science-and-networks')).toContain('practice of computer networks');
    expect(titles('hnd-computer-engineering-computer-science-and-networks')).toContain('engineering mathematics');
    expect(titles('hnd-computer-engineering-database-management')).toContain('database technologies and expert systems');
    expect(titles('hnd-computer-engineering-database-management')).not.toContain('practice of computer networks');
  });

  it('tells the tutor how a Software Engineering student is examined', () => {
    const text = hndExamContentFor(hnd(SWE)) ?? '';
    expect(text).toContain('Case Study (SWE14)');
    expect(text).toMatch(/6 HOURS/i);
    expect(text.length).toBeLessThanOrEqual(7500);
    expect(systemPromptFor(hnd(SWE))).toContain('HND EXAM FORMAT');
  });

  it('gives nothing to students of other paths or programmes without exam content', () => {
    expect(hndExamContentFor({ path: 'GCE_AL', subjects: ['al-cs'] } as unknown as AcademicProfile)).toBeNull();
    expect(hndExamContentFor(hnd('hnd-agricultural-engineering'))).toBeNull();
    expect(systemPromptFor(hnd('hnd-agricultural-engineering'))).not.toContain('HND EXAM FORMAT');
  });
});
