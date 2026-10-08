import { describe, expect, it } from '@jest/globals';

import official from '@/academic/syllabus/gce-official.json';
import type { AcademicProfile } from '@/academic';
import { topicsFor } from '@/server/practice-topics';
import { gceContextFor, MAX_SYLLABUS_CHARS } from '@/server/syllabus';
import { systemPromptFor } from '@/server/tutor-prompt';

type Entry = { name: string; syllabus?: { source: string; text: string }; report?: { year: number; intro: string } };
const biology = (official as Record<string, Entry>).A0710;
const student: AcademicProfile = { path: 'GCE_AL', subjects: ['al-bio'] };
const lower = (s: string) => s.toLowerCase();

describe('the Lower and Upper Sixth Biology syllabus', () => {
  describe('the data', () => {
    it('is stored for A Level Biology next to the examiner report that was already there', () => {
      expect(biology.name).toBe('Biology');
      expect(biology.syllabus?.text.length).toBeGreaterThan(10000);
      expect(biology.report?.year).toBe(2024);
    });

    it('says honestly where it comes from: the file does not name its publisher, so the label must not claim one', () => {
      const label = biology.syllabus?.source ?? '';
      expect(label).toMatch(/Lower and Upper Sixth/);
      expect(label).toMatch(/does not name its publisher/);
      expect(label).not.toMatch(/GCE Board|Ministry|MINESEC/);
    });

    it('covers both years, all three modules, and every topic of the syllabus', () => {
      const text = lower(biology.syllabus?.text ?? '');
      for (const part of ['lower sixth', 'upper sixth', 'the living world', 'health education', 'environmental education']) expect(text).toContain(part);
      const topics = [
        'microscopy', 'organisms and variety of life', 'biomolecules and gene control', 'enzymology', 'cytology', 'plant tissues', 'animal tissues', 'environmental biology', 'biotechnology',
        'agriculture, plant production', 'coordination in plants', 'growth and development', 'nutrition in plants', 'gaseous exchange in plants', 'cellular respiration', 'reproduction in plants',
        'classical genetics', 'evolution', 'nutrition in animals and humans', 'transport in animals and humans', 'respiratory diseases', 'homeostasis', 'excretion and osmoregulation',
        'reproduction in humans', 'genetics in humans', 'coordination in animals', 'support and movement', 'first aid', 'agriculture, animal production',
      ];
      for (const topic of topics) expect(text).toContain(topic);
    });

    it('keeps the facts a student is likely to be asked about', () => {
      const text = lower(biology.syllabus?.text ?? '');
      for (const fact of ['jacob-monod', 'glycolysis', 'tca cycle', 'c3, c4 and cam', 'bacteriophage', 'retrovirus', 'mendel', 'neo-darwinism', 'monoclonal antibodies', 'pcr', 'photoperiodism', 'vernalisation']) {
        expect(text).toContain(fact);
      }
    });

    it('has no leftovers of the PDF table (its column headings and run-together words)', () => {
      const text = biology.syllabus?.text ?? '';
      for (const junk of ['CONTEXTUAL', 'FRAMEWORK', 'Family of situations', 'Methodolog ical', 'Managemen t', 'Professio nals', 'Didactic materials']) expect(text).not.toContain(junk);
    });
  });

  describe('what the AI is given', () => {
    const context = gceContextFor(student).official ?? '';

    it('is not cut short: the very last topic of the syllabus reaches the tutor', () => {
      expect((biology.syllabus?.text.length ?? 0)).toBeLessThanOrEqual(MAX_SYLLABUS_CHARS);
      expect(context).toContain('snail, bee, fish, bird, goat, pig, cow, with financial analysis');
    });

    it('starts with a map of every topic of both years, because the practice-question writer only reads the first 3,500 characters', () => {
      const firstPart = context.slice(0, 3500);
      expect(firstPart).toContain('TOPIC MAP');
      expect(firstPart).toContain('LOWER SIXTH');
      expect(firstPart).toContain('UPPER SIXTH');
      expect(firstPart).toContain('Agriculture (animal production)');
    });

    it('also still carries the examiners\' report, after the syllabus', () => {
      expect(context).toContain('Examiner report 2024');
      expect(context.indexOf('Official syllabus')).toBeLessThan(context.indexOf('Examiner report 2024'));
    });

    it('reaches the tutor\'s prompt, introduced without claiming the GCE Board wrote it', () => {
      const prompt = systemPromptFor(student);
      expect(prompt).toContain('SYLLABUS AND EXAMINER MATERIAL');
      expect(prompt).toContain('school syllabuses supplied by the BoshPlus team');
      expect(prompt).toContain('does not name its publisher');
      expect(prompt).toContain('Jacob-Monod');
      expect(prompt).not.toContain('OFFICIAL GCE BOARD MATERIAL');
    });

    it('is not sent to a student who does not study Biology', () => {
      expect(gceContextFor({ path: 'GCE_AL', subjects: ['al-geo'] }).official ?? '').not.toContain('Jacob-Monod');
      expect(systemPromptFor({ path: 'GCE_OL', subjects: ['ol-bio'] })).not.toContain('Jacob-Monod');
    });
  });

  describe('the topics offered for practice', () => {
    const [group] = topicsFor(student);
    const topics = group?.topics ?? [];

    it('lists the syllabus\'s topics, Lower Sixth first and then Upper Sixth, each said to be which year', () => {
      expect(group.name).toBe('Biology');
      expect(topics).toHaveLength(30);
      expect(topics.slice(0, 11).every((t) => t.title.endsWith('(Lower Sixth)'))).toBe(true);
      expect(topics.slice(11).every((t) => t.title.endsWith('(Upper Sixth)'))).toBe(true);
      expect(topics[0].title).toBe('Microscopy (Lower Sixth)');
      expect(topics[topics.length - 1].title).toBe('Agriculture: Animal Production (Upper Sixth)');
    });

    it('gives every topic a hint for the question writer, and a unique id', () => {
      for (const t of topics) expect((t.hint ?? '').length).toBeGreaterThan(40);
      expect(new Set(topics.map((t) => t.id)).size).toBe(topics.length);
      expect(new Set(topics.map((t) => t.title)).size).toBe(topics.length);
    });

    it('only names things that really are in the syllabus text (no invented topic)', () => {
      const text = lower(biology.syllabus?.text ?? '');
      const normal = (term: string) => lower(term).replace(/^(the|a|an)\s+/, '').replace(/s$/, '');
      const missing: string[] = [];
      for (const t of topics) {
        const terms = (t.hint ?? '').split(',').map((x) => normal(x.trim())).filter(Boolean);
        const found = terms.filter((term) => text.includes(term)).length;
        if (found < Math.ceil(terms.length / 2)) missing.push(`${t.title}: only ${found} of ${terms.length} terms found`);
      }
      expect(missing).toEqual([]);
    });

    it('leaves out "Philosophy of Biology", which has nothing a multiple-choice question could test', () => {
      expect(topics.some((t) => /philosophy/i.test(t.title))).toBe(false);
    });
  });
});
