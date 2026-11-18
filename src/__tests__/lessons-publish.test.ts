/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { GeneratedLesson } from '@/server/lessons/engine';
import { publishedId, publishedIndex, publishedLesson, type LessonRow } from '@/server/lessons/publish';

function generated(over: Partial<GeneratedLesson> = {}): GeneratedLesson {
  return {
    title: 'Food Tests',
    subjectId: 'al-bio',
    subject: 'Biology',
    topic: 'Food tests',
    level: 'GCE Advanced Level',
    lang: 'en',
    minutes: 9,
    introduction: 'Food tests show which nutrients a food contains.',
    objectives: ['carry out the iodine test'],
    prerequisites: [],
    sections: [{ heading: 'Starch', blocks: [{ type: 'text', text: 'Iodine turns blue-black with starch.', cite: [1] }, { type: 'check', prompt: 'Iodine with starch turns?', options: ['Blue-black', 'Red'], correct: 0, right: 'Yes.', wrong: 'Blue-black.' }] }],
    applications: [],
    summary: 'Each nutrient has its own test.',
    keyPoints: ['Iodine for starch'],
    revisionQuestions: [],
    exercises: [],
    references: [{ n: 1, kind: 'wikipedia', title: 'Starch', url: 'https://en.wikipedia.org/wiki/Starch', licence: 'CC BY-SA 4.0', licenceUrl: null, attribution: '"Starch", Wikipedia' } as GeneratedLesson['references'][number]],
    refusedDiagrams: [],
    unit: 'Biomolecules',
    order: 3,
    ...over,
  };
}

const row = (over: Partial<Omit<LessonRow, 'content'>> & { content?: Partial<GeneratedLesson> } = {}): LessonRow => {
  const { content, ...rest } = over;
  return { id: 1, subjectId: 'al-bio', topic: 'Food tests', lang: 'en', version: 1, status: 'approved', content: generated(content), ...rest };
};

describe('published lessons', () => {
  it('gives each lesson a stable id, the newest approved version, and a place in the existing course', () => {
    const rows = [row({ id: 1, version: 1, content: { title: 'Old' } }), row({ id: 2, version: 2, content: { title: 'New' } }), row({ id: 3, version: 3, status: 'draft', content: { title: 'Draft' } })];
    const { lessons, courses } = publishedIndex(rows, 'GCE_AL', 'en');
    expect(lessons).toHaveLength(1);
    expect(lessons[0]).toMatchObject({ id: 'gen-al-bio-food-tests', title: 'New', version: 2, unitTitle: 'Biomolecules', order: 3, path: 'GCE_AL' });
    expect(lessons[0].courseId).not.toMatch(/^gen-/); // A Level Biology already has a course in the app.
    expect(courses).toEqual([]);
    expect(publishedId({ subjectId: 'al-bio', topic: 'Food tests', lang: 'fr' })).toBe('gen-al-bio-food-tests-fr');
  });

  it('prefers the student language and falls back to the other one', () => {
    const rows = [row({ id: 1, lang: 'en', content: { title: 'Food Tests' } }), row({ id: 2, lang: 'fr', content: { title: 'Les tests alimentaires', lang: 'fr' } })];
    expect(publishedIndex(rows, 'GCE_AL', 'fr').lessons.map((l) => l.title)).toEqual(['Les tests alimentaires']);
    expect(publishedIndex(rows, 'GCE_AL', 'en').lessons.map((l) => l.title)).toEqual(['Food Tests']);
    expect(publishedIndex([rows[0]], 'GCE_AL', 'fr').lessons.map((l) => l.title)).toEqual(['Food Tests']);
  });

  it('makes a new course for a subject the app has no course for, only on its own level', () => {
    const rows = [row({ subjectId: 'ol-bio', topic: 'Cells', content: { subjectId: 'ol-bio', title: 'Cells', unit: 'Cell Biology' } })];
    const ol = publishedIndex(rows, 'GCE_OL', 'en');
    expect(ol.courses).toEqual([expect.objectContaining({ id: 'gen-ol-bio', subjectId: 'ol-bio', path: 'GCE_OL', levelTag: 'GCE O-Level' })]);
    expect(ol.lessons[0]).toMatchObject({ courseId: 'gen-ol-bio', unitId: 'gen-ol-bio-cell-biology' });
    expect(publishedIndex(rows, 'GCE_AL', 'en').lessons).toEqual([]);
  });

  it('leaves out withdrawn lessons and gives one lesson in full', () => {
    expect(publishedIndex([row({ status: 'rejected' })], 'GCE_AL', 'en').lessons).toEqual([]);
    const found = publishedLesson([row()], 'gen-al-bio-food-tests');
    expect(found?.lesson.blocks.length).toBeGreaterThan(0);
    expect(found?.lesson.questions).toHaveLength(1);
    expect(publishedLesson([row({ status: 'rejected' })], 'gen-al-bio-food-tests')).toBeNull();
  });
});

describe('/api/lessons', () => {
  const rpc = jest.fn<(name: string, args: unknown) => Promise<unknown>>();
  beforeEach(() => {
    jest.resetModules();
    process.env.SUPABASE_URL = 'https://x.supabase.co';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_test';
    rpc.mockReset();
    jest.doMock('@/server/supabase', () => ({ ...(jest.requireActual('@/server/supabase') as object), rpc }));
    jest.doMock('@/server/guard', () => ({ guard: async () => null }));
  });
  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
  });

  it('lists a level and serves one lesson, reading the database once', async () => {
    rpc.mockResolvedValue([row()]);
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after jest.doMock
    const { GET } = require('@/app/api/lessons+api') as typeof import('@/app/api/lessons+api');
    const list = await GET(new Request('https://app.test/api/lessons?path=GCE_AL&lang=en'));
    expect(list.status).toBe(200);
    expect(((await list.json()) as { lessons: unknown[] }).lessons).toHaveLength(1);
    const one = await GET(new Request('https://app.test/api/lessons?id=gen-al-bio-food-tests'));
    expect(((await one.json()) as { lesson: { id: string } }).lesson.id).toBe('gen-al-bio-food-tests');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect((await GET(new Request('https://app.test/api/lessons?id=gen-al-bio-nothing'))).status).toBe(404);
    expect((await GET(new Request('https://app.test/api/lessons?id=../../etc'))).status).toBe(400);
    expect((await GET(new Request('https://app.test/api/lessons'))).status).toBe(400);
  });
});
