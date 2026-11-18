import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { StudioError, type GenerateRequest, type StudioApi } from '@/lessons/studio-api';
import { draftState, subjectTag } from '@/lessons/studio-labels';
import { clearQueue, enqueue, runQueue, useStudioQueue, type QueueItem } from '@/lessons/studio-queue';
import { coveredBy, readSplit } from '@/server/lessons/plan';

const item = (topic: string): QueueItem => ({ subjectId: 'al-bio', path: 'GCE_AL', lang: 'en', topic, label: 'A Level Biology' });

function fakeApi(fail: Record<string, StudioError> = {}): StudioApi & { written: string[] } {
  const written: string[] = [];
  return {
    written,
    overview: async () => ({ stats: {}, drafts: [], live: [] }),
    plan: async () => {
      throw new Error('unused');
    },
    review: async () => undefined,
    generate: jest.fn(async (req: GenerateRequest) => {
      if (fail[req.topic]) throw fail[req.topic];
      written.push(req.topic);
      return { id: written.length, version: 1, duplicate: false, quality: { ok: true, score: 100, errors: [], warnings: [], stats: {} as never }, lesson: {} as never };
    }),
  };
}

beforeEach(() => {
  clearQueue();
  useStudioQueue.setState({ items: [], written: 0, total: 0, failed: [], paused: null, running: false, current: null });
});

describe('the writing queue', () => {
  it('writes every queued lesson in order and counts them', async () => {
    const api = fakeApi();
    enqueue([item('Osmosis'), item('Food tests')], api);
    await runQueue(api);
    expect(api.written).toEqual(['Osmosis', 'Food tests']);
    expect(useStudioQueue.getState()).toMatchObject({ items: [], written: 2, total: 2, running: false });
  });

  it('skips a lesson that cannot be written and pauses on a lost connection, keeping the rest', async () => {
    const api = fakeApi({ 'No source': new StudioError(422, 'no_material', 'No usable source.'), Offline: new StudioError(0, 'offline', 'No connection.') });
    enqueue([item('No source'), item('Offline'), item('Later')], api);
    await runQueue(api);
    const s = useStudioQueue.getState();
    expect(s.failed).toEqual([{ topic: 'No source', message: 'No usable source.' }]);
    expect(s.items.map((i) => i.topic)).toEqual(['Offline', 'Later']);
    expect(s.paused).toMatch(/No connection/);
  });
});

describe('studio labels', () => {
  it('names a subject with its level and a draft by its state', () => {
    expect(subjectTag('al-bio')).toBe('A Level Biology');
    expect(subjectTag('ol-physics', 'fr')).toBe('O Level Physics · FR');
    expect(draftState({ quality: { ok: true, score: 96, errors: [], warnings: [{ check: 'consistency', message: 'x' }], stats: {} as never } })).toEqual({ tone: 'gold', label: '1 to check' });
    expect(draftState({ quality: { ok: false, score: 40, errors: [{ check: 'copying', message: 'x' }, { check: 'missing', message: 'y' }], warnings: [], stats: {} as never } }).label).toBe('✕ 2 problems');
    expect(draftState({ quality: { ok: true, score: 100, errors: [], warnings: [], stats: {} as never } }).tone).toBe('mint');
  });
});

describe('the lesson planner', () => {
  it('reads the AI split, keeping at most 4 good lessons per topic', () => {
    const raw = JSON.stringify({ units: [{ i: 0, lessons: [{ title: 'Light microscopes', focus: 'parts, magnification' }, { title: 'x' }] }, { i: 9, lessons: [{ title: 'Out of range' }] }, { i: 1, lessons: Array.from({ length: 6 }, (_, n) => ({ title: `Lesson ${n}` })) }] });
    const split = readSplit(raw, 2);
    expect(split.get(0)).toEqual([{ title: 'Light microscopes', focus: 'parts, magnification' }]);
    expect(split.get(1)).toHaveLength(4);
    expect(split.has(9)).toBe(false);
    expect(readSplit('not json', 2).size).toBe(0);
  });

  it('knows which lessons the app already teaches', () => {
    expect(coveredBy('Microscopy', 'GCE_AL', 'al-bio')).toBe('Microscopy');
    expect(coveredBy('Nucleic acids: DNA and RNA', 'GCE_AL', 'al-bio')).toBeNull();
    expect(coveredBy('Microscopy', 'GCE_OL', 'ol-bio')).toBeNull();
  });
});
