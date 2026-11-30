/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import type { GeneratedLesson } from '@/server/lessons/engine';
import { publishedId, publishedIndex, publishedLesson, type LessonRow } from '@/server/lessons/publish';
import { LESSON_PAGE, lessonRows } from '@/server/lessons/rows';
import { DbError } from '@/server/supabase';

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

  it('lists every approved lesson of a level, even past 200, and serves the oldest one too', async () => {
    // 250 approved lessons of one level, served by the database newest first, 200 a page (as kb_lessons_page does).
    const many = Array.from({ length: 250 }, (_, i) => row({ id: 1000 - i, topic: `Topic ${i}`, content: { title: `Lesson ${i}`, topic: `Topic ${i}`, order: i } }));
    rpc.mockImplementation(async (name, args) => {
      if (name !== 'kb_lessons_page') throw new Error(`unexpected ${name}`);
      const { p_before_id: before, p_limit: limit } = args as { p_before_id: number | null; p_limit: number };
      return many.filter((r) => before === null || r.id < before).slice(0, limit);
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after jest.doMock
    const { GET } = require('@/app/api/lessons+api') as typeof import('@/app/api/lessons+api');
    const list = (await (await GET(new Request('https://app.test/api/lessons?path=GCE_AL&lang=en'))).json()) as { lessons: { title: string }[] };
    expect(list.lessons).toHaveLength(250);
    // The oldest lesson (the last of the second page) is there and can be opened.
    const oldest = many[249];
    expect((await GET(new Request(`https://app.test/api/lessons?id=${publishedId(oldest)}`))).status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(2);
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

describe('reading every lesson, a page at a time', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => row({ id: 5000 - i, topic: `T${i}` }));
  const pager = (all: LessonRow[]) =>
    jest.fn(async (_name: string, args: Record<string, unknown>) => {
      const before = args.p_before_id as number | null;
      return all.filter((r) => before === null || r.id < before).slice(0, args.p_limit as number);
    });
  const config = { url: 'https://x.supabase.co', key: 'sb_secret_test' };

  it('follows the pages until a short one, with no lesson missed or repeated', async () => {
    const call = pager(rows(450));
    const got = await lessonRows('approved', config, call as never);
    expect(got).toHaveLength(450);
    expect(new Set(got.map((r) => r.id)).size).toBe(450);
    expect(call).toHaveBeenCalledTimes(3);
    expect(call.mock.calls.map((c) => (c[1] as { p_before_id: number | null }).p_before_id)).toEqual([null, 4801, 4601]);
  });

  it('asks once more after an exactly full page, then stops on the empty one', async () => {
    const call = pager(rows(LESSON_PAGE));
    expect(await lessonRows('approved', config, call as never)).toHaveLength(LESSON_PAGE);
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('falls back to the older list when migration 0029 has not been run yet', async () => {
    const call = jest.fn(async (name: string) => {
      if (name === 'kb_lessons_page') throw new DbError('rejected', 'missing', 404);
      return rows(3);
    });
    expect(await lessonRows('approved', config, call as never)).toHaveLength(3);
    expect(call.mock.calls.map((c) => c[0])).toEqual(['kb_lessons_page', 'kb_lessons_list']);
  });

  it('passes a real database failure on, rather than pretending there are no lessons', async () => {
    const call = jest.fn(async () => {
      throw new DbError('unavailable', 'down', 503);
    });
    await expect(lessonRows('approved', config, call as never)).rejects.toBeInstanceOf(DbError);
  });

  it('never loops forever on a page whose ids do not go down', async () => {
    const stuck = rows(LESSON_PAGE);
    const call = jest.fn(async () => stuck);
    expect(await lessonRows('approved', config, call as never)).toHaveLength(LESSON_PAGE * 2);
    expect(call).toHaveBeenCalledTimes(2);
  });
});
