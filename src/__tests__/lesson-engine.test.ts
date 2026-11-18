/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import type { Passage, RetrieveResult } from '@/server/knowledge/retrieve';
import { parseLesson } from '@/server/lessons/engine';
import { checkLesson } from '@/server/lessons/quality';
import { toAppLesson } from '@/content/from-generated';

const passage = (n: number, text: string): Passage => ({
  n,
  id: `kb:${n}`,
  heading: `Enzyme ${n}`,
  text,
  score: 1,
  citation: { kind: 'wikipedia', title: `Enzyme ${n}`, url: `https://en.wikipedia.org/wiki/Enzyme_${n}`, licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: `"Enzyme ${n}", Wikipedia (Wikipedia contributors), licensed under CC BY-SA 4.0`, revision: '99' },
});

const SOURCE_1 = 'Enzymes are proteins that act as biological catalysts. Most human enzymes work best at about 37 degrees Celsius. The substrate binds to the active site of the enzyme.';
const SOURCE_2 = 'Enzyme activity is reduced by inhibitors. Competitive inhibitors bind to the active site and block the substrate. Denaturation happens at high temperature.';

const found: RetrieveResult = {
  query: 'enzymes',
  lang: 'en',
  subject: 'biology',
  intent: 'explain',
  passages: [passage(1, SOURCE_1), passage(2, SOURCE_2)],
  media: [{ id: 9, title: 'Enzyme mechanism', url: 'https://x.supabase.co/storage/v1/object/public/kb-media/e.png', width: 960, height: 640, description: 'Lock and key', licence: 'CC BY-SA 3.0', licenceUrl: null, attribution: 'A. Author, CC BY-SA 3.0, via Wikimedia Commons', sourceUrl: 'https://commons.wikimedia.org/wiki/File:E.svg' }],
  facts: [],
  storeReached: true,
  cached: false,
};

const req = { subjectId: 'al-bio', topic: 'Enzymes', path: 'GCE_AL' as const, lang: 'en' as const };

const good = {
  title: 'How enzymes work',
  minutes: 12,
  introduction: 'Enzymes make the reactions of life fast enough to keep you alive.',
  objectives: ['explain what an enzyme is', 'describe the active site', 'explain how temperature affects enzymes'],
  prerequisites: ['proteins'],
  sections: [
    {
      heading: 'What an enzyme is',
      blocks: [
        { type: 'definition', term: 'Enzyme', text: 'A protein that speeds up a reaction without being used up.', cite: [1] },
        { type: 'text', text: 'Think of an enzyme as a tool that is used again and again.', cite: [] },
        { type: 'figure', mediaId: 9, caption: 'The substrate fits the active site.' },
        { type: 'figure', mediaId: 404, caption: 'Not in the list.' },
      ],
    },
    {
      heading: 'Temperature',
      blocks: [
        { type: 'text', text: 'Human enzymes work best near 37 °C; very high temperatures denature them.', cite: [1, 2, 7] },
        { type: 'diagram', title: 'Rate against temperature', spec: { kind: 'bar-chart', title: 'Rate against temperature', bars: [{ label: '20 °C', value: 2 }, { label: '37 °C', value: 9 }] }, cite: [] },
        { type: 'diagram', title: 'Wrong atom', spec: { kind: 'atom', title: 'Wrong atom', symbol: 'Na', protons: 11, neutrons: 12, shells: [2, 9] }, cite: [] },
        { type: 'check', prompt: 'Where does the substrate bind?', options: ['Active site', 'Cell wall', 'Nucleus'], correct: 0, right: 'Yes.', wrong: 'It binds at the active site.' },
      ],
    },
    {
      heading: 'Inhibitors',
      blocks: [
        { type: 'text', text: 'A competitive inhibitor takes the substrate’s place in the active site.', cite: [2] },
        { type: 'example', title: 'Predict', question: 'What happens with more substrate?', steps: ['More substrate competes with the inhibitor.'], answer: 'The rate rises again.', cite: [2] },
        { type: 'mystery', text: 'dropped' },
      ],
    },
  ],
  applications: ['Biological washing powders', 'Making cheese'],
  summary: 'Enzymes are reusable protein catalysts sensitive to temperature and inhibitors.',
  keyPoints: ['Enzymes are proteins', 'The active site binds the substrate', 'Heat denatures enzymes', 'Inhibitors slow them down'],
  revisionQuestions: [
    { question: 'What is an enzyme?', answer: 'A biological catalyst.', cite: [1] },
    { question: 'What is the optimum for human enzymes?', answer: 'About 37 °C.', cite: [1] },
    { question: 'What does denaturation mean?', answer: 'The active site changes shape.', cite: [2] },
    { question: 'What is a competitive inhibitor?', answer: 'It blocks the active site.', cite: [2] },
  ],
  exercises: [
    { question: 'Explain why boiling stops an enzyme.', steps: ['Heat breaks bonds', 'The active site changes'], answer: 'The enzyme is denatured.' },
    { question: 'Explain why more substrate helps.', steps: ['Substrate outcompetes'], answer: 'The inhibitor is displaced more often.' },
  ],
};

describe('lesson engine: reading the AI’s lesson', () => {
  const lesson = parseLesson(JSON.stringify(good), req, 'Biology', 'GCE Advanced Level', found);

  it('keeps well-formed parts, draws valid diagrams and refuses wrong ones with the reason', () => {
    expect(lesson.sections).toHaveLength(3);
    const blocks = lesson.sections.flatMap((s) => s.blocks);
    expect(blocks.some((b) => b.type === 'diagram' && b.svg?.startsWith('<svg'))).toBe(true);
    expect(lesson.refusedDiagrams).toEqual([{ title: 'Wrong atom', errors: ['the electron arrangement of Na is 2,8,1'] }]);
    expect(blocks.find((b) => (b as { type: string }).type === 'mystery')).toBeUndefined();
  });

  it('only places pictures from the list it was given, with their credits', () => {
    const figures = lesson.sections.flatMap((s) => s.blocks).filter((b) => b.type === 'figure');
    expect(figures).toHaveLength(1);
    expect(figures[0]).toMatchObject({ mediaId: 9, credit: 'A. Author, CC BY-SA 3.0, via Wikimedia Commons', licence: 'CC BY-SA 3.0' });
  });

  it('drops citations of sources that do not exist, and lists only the sources used', () => {
    const text = lesson.sections[1].blocks[0];
    expect('cite' in text && text.cite).toEqual([1, 2]);
    expect(lesson.references.map((r) => r.n)).toEqual([1, 2]);
    expect(lesson.references[0]).toMatchObject({ licence: 'CC BY-SA 4.0', revision: '99', url: 'https://en.wikipedia.org/wiki/Enzyme_1' });
  });

  it('refuses output that is not JSON', () => {
    expect(() => parseLesson('Here is your lesson!', req, 'Biology', 'x', found)).toThrow('did not return valid JSON');
  });
});

describe('lesson engine: quality checks', () => {
  it('passes a complete, sourced lesson, with the refused diagram as a warning', () => {
    const lesson = parseLesson(JSON.stringify(good), req, 'Biology', 'GCE Advanced Level', found);
    const q = checkLesson(lesson, found, 'GCE_AL');
    expect(q.errors).toEqual([]);
    expect(q.ok).toBe(true);
    expect(q.warnings.some((w) => w.check === 'diagram')).toBe(true);
    expect(q.stats).toMatchObject({ sections: 3, diagrams: 1, figures: 1, references: 2 });
  });

  it('finds missing parts and a lesson with no sources', () => {
    const bare = parseLesson(JSON.stringify({ title: 'x', sections: [{ heading: 'A', blocks: [{ type: 'text', text: 'Hello', cite: [] }] }] }), req, 'Biology', 'x', found);
    const q = checkLesson(bare, found, 'GCE_AL');
    expect(q.ok).toBe(false);
    const messages = q.errors.map((e) => e.message);
    expect(messages).toEqual(expect.arrayContaining(['No introduction.', 'Fewer than three sections.', 'The lesson cites no source.', 'No statement in the lesson cites a source.']));
  });

  it('flags figures that are not in the cited source, a definition of a term its source never mentions, and copied text', () => {
    const bad = {
      ...good,
      sections: [
        ...good.sections,
        {
          heading: 'Bad',
          blocks: [
            { type: 'text', text: 'Enzymes were first described in 1878 by 52 scientists.', cite: [1] },
            { type: 'definition', term: 'Ribozyme', text: 'An RNA catalyst.', cite: [1] },
            { type: 'text', text: SOURCE_1, cite: [1] },
          ],
        },
      ],
    };
    const q = checkLesson(parseLesson(JSON.stringify(bad), req, 'Biology', 'x', found), found, 'GCE_AL');
    expect(q.warnings.some((w) => w.check === 'consistency' && w.message.includes('1878'))).toBe(true);
    expect(q.errors.some((e) => e.check === 'consistency' && e.message.includes('Ribozyme'))).toBe(true);
    expect(q.errors.some((e) => e.check === 'copying')).toBe(true);
    expect(q.ok).toBe(false);
  });
});

describe('lesson engine: into the app', () => {
  it('becomes an ordinary app lesson with headings, lists, diagrams, credits and backup quiz questions', () => {
    const lesson = parseLesson(JSON.stringify(good), req, 'Biology', 'GCE Advanced Level', found);
    const app = toAppLesson(lesson, 'gen-al-bio-enzymes');
    expect(app).toMatchObject({ id: 'gen-al-bio-enzymes', title: 'How enzymes work', minutes: 12, xp: 20 });
    const types = app.blocks.map((b) => b.type);
    for (const t of ['text', 'list', 'heading', 'definition', 'figure', 'diagram', 'check', 'example', 'takeaway', 'sources']) expect(types).toContain(t);
    const def = app.blocks.find((b) => b.type === 'definition');
    expect(def && 'text' in def && def.text).toMatch(/\[1\]$/);
    const sources = app.blocks.find((b) => b.type === 'sources');
    expect(sources && 'items' in sources && sources.items.at(-1)).toMatch(/shared under CC BY-SA 4\.0/);
    expect(sources && 'items' in sources && sources.items[0]).toBe('[1] "Enzyme 1", Wikipedia (Wikipedia contributors), licensed under CC BY-SA 4.0 (rev. 99), https://en.wikipedia.org/wiki/Enzyme_1');
    expect(app.questions).toEqual([{ id: 'gen-al-bio-enzymes-q1', prompt: 'Where does the substrate bind?', options: ['Active site', 'Cell wall', 'Nucleus'], correct: 0, explanation: [{ text: 'Yes.' }], xp: 10, topic: 'Enzymes' }]);
  });
});
