import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { findLesson, getCourses, type Lesson } from '@/content';
import { readIndex, readLesson } from '@/lessons/api';
import { ensureLesson, newLessonIds, removeSubject, saveLessons, setLessonFilesForTests, sizeLabel, syncLessons, unitDownloads, useDownloadsStore } from '@/lessons/downloads';
import type { LessonFiles } from '@/lessons/files';

// jest.mock calls are hoisted above the imports by babel-jest.

const network = { type: 'WIFI', isConnected: true, isInternetReachable: true };
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', CELLULAR: 'CELLULAR', ETHERNET: 'ETHERNET', NONE: 'NONE' },
  getNetworkStateAsync: async () => network,
}));
jest.mock('expo-image', () => ({ Image: { prefetch: jest.fn(async () => true) } }));
jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));


const disk = new Map<string, Lesson>();
const files: LessonFiles = { write: (id, l) => void disk.set(id, l), read: (id) => disk.get(id) ?? null, remove: (id) => void disk.delete(id) };

const entry = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  courseId: 'gen-ol-bio',
  subjectId: 'ol-bio',
  path: 'GCE_OL',
  unitId: 'gen-ol-bio-cells',
  unitTitle: 'Cells',
  order: 1,
  title: `Lesson ${id}`,
  minutes: 9,
  xp: 20,
  lang: 'en',
  version: 1,
  bytes: 4000,
  pictures: 0,
  ...over,
});
const course = { id: 'gen-ol-bio', subjectId: 'ol-bio', path: 'GCE_OL', subject: 'Biology', level: 'GCE Ordinary Level', levelTag: 'GCE O-Level', icon: 'eco', theme: { accent: '#16A34A', edge: '#15803D', light: '#86EFAC', ink: '#15803D' } };
const full = (id: string): Lesson => ({ id, title: `Lesson ${id}`, minutes: 9, xp: 20, blocks: [{ type: 'text', text: 'Cells are the units of life. [1]' }], questions: [] });

/** A fake /api/lessons: `live` is what the server lists; `offline` makes every request fail. */
function server(live: ReturnType<typeof entry>[], opts: { offline?: boolean } = {}) {
  const calls: string[] = [];
  const fetchImpl = (async (url: string) => {
    calls.push(url);
    if (opts.offline) throw new Error('offline');
    const id = new URL(url, 'https://app.test').searchParams.get('id');
    if (id) {
      const found = live.find((l) => l.id === id);
      return found ? Response.json({ lesson: full(id) }) : Response.json({ error: 'not_found' }, { status: 404 });
    }
    return Response.json({ lessons: live, courses: [course] });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

beforeEach(() => {
  disk.clear();
  setLessonFilesForTests(files);
  useDownloadsStore.setState({ path: null, lang: 'en', index: [], courses: [], saved: {}, seen: [], syncedAt: 0, autoSave: true, wifiOnly: true, saving: {} });
  network.type = 'WIFI';
});

describe('downloaded lessons', () => {
  it('lists new lessons on the path at once, in a new course, and saves them on Wi-Fi', async () => {
    const { fetchImpl } = server([entry('gen-ol-bio-cells'), entry('gen-ol-bio-osmosis', { order: 2 })]);
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: ['ol-bio'], fetchImpl });
    const bio = getCourses('GCE_OL').find((c) => c.id === 'gen-ol-bio');
    expect(bio?.units.map((u) => u.lessons.map((l) => l.id))).toEqual([['gen-ol-bio-cells', 'gen-ol-bio-osmosis']]);
    expect(disk.size).toBe(2);
    expect(findLesson('GCE_OL', 'gen-ol-bio-cells')?.lesson.remote).toBeUndefined();
    expect(unitDownloads('gen-ol-bio-cells')).toMatchObject({ total: 2, saved: 2 });
    expect(newLessonIds(['gen-ol-bio-cells', 'gen-ol-bio-osmosis'])).toHaveLength(2);
    useDownloadsStore.getState().markSeen(['gen-ol-bio-cells']);
    expect(newLessonIds(['gen-ol-bio-cells', 'gen-ol-bio-osmosis'])).toEqual(['gen-ol-bio-osmosis']);
  });

  it('only lists them on mobile data when "Only on Wi-Fi" is on, then fetches one when it is opened', async () => {
    network.type = 'CELLULAR';
    const { fetchImpl } = server([entry('gen-ol-bio-cells')]);
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: ['ol-bio'], fetchImpl });
    expect(disk.size).toBe(0);
    expect(findLesson('GCE_OL', 'gen-ol-bio-cells')?.lesson.remote).toBe(true);
    await ensureLesson('gen-ol-bio-cells', fetchImpl);
    expect(findLesson('GCE_OL', 'gen-ol-bio-cells')?.lesson.remote).toBeUndefined();
    expect(disk.has('gen-ol-bio-cells')).toBe(true);
  });

  it('saves a unit on request, reports offline, and drops withdrawn lessons but keeps the rest', async () => {
    useDownloadsStore.setState({ autoSave: false });
    const live = server([entry('gen-ol-bio-cells'), entry('gen-ol-bio-osmosis')]);
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: [], fetchImpl: live.fetchImpl });
    expect(disk.size).toBe(0);
    expect(await saveLessons(['gen-ol-bio-cells', 'gen-ol-bio-osmosis'], 'gen-ol-bio-cells', live.fetchImpl)).toBe(2);
    expect(useDownloadsStore.getState().saving).toEqual({});

    await expect(ensureLesson('gen-ol-bio-nope', server([], { offline: true }).fetchImpl)).rejects.toMatchObject({ code: 'offline' });

    const withdrawn = server([entry('gen-ol-bio-cells')]);
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: [], force: true, fetchImpl: withdrawn.fetchImpl });
    expect([...disk.keys()]).toEqual(['gen-ol-bio-cells']);
    expect(findLesson('GCE_OL', 'gen-ol-bio-osmosis')).toBeUndefined();

    removeSubject('ol-bio');
    expect(disk.size).toBe(0);
    expect(findLesson('GCE_OL', 'gen-ol-bio-cells')?.lesson.remote).toBe(true);
  });

  it('asks the server at most every 30 minutes and keeps what it had when offline', async () => {
    const first = server([entry('gen-ol-bio-cells')]);
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: [], fetchImpl: first.fetchImpl });
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: [], fetchImpl: first.fetchImpl });
    expect(first.calls.filter((u) => u.includes('path='))).toHaveLength(1);
    await syncLessons({ path: 'GCE_OL', lang: 'en', subjects: [], force: true, fetchImpl: server([], { offline: true }).fetchImpl });
    expect(useDownloadsStore.getState().index).toHaveLength(1);
  });
});

describe('what the phone accepts from the server', () => {
  it('drops malformed list entries', () => {
    const { lessons } = readIndex({ lessons: [entry('gen-ol-bio-cells'), { id: '../x' }, entry('gen-ok', { title: 7 })], courses: [course, { id: 1 }] });
    expect(lessons.map((l) => l.id)).toEqual(['gen-ol-bio-cells']);
  });

  it('refuses a lesson with another id or a diagram carrying a script, and plain-http pictures', () => {
    expect(readLesson({ lesson: full('gen-a') }, 'gen-b')).toBeNull();
    expect(readLesson({ lesson: { ...full('gen-a'), blocks: [{ type: 'diagram', title: 'x', svg: '<svg><script>alert(1)</script></svg>' }] } }, 'gen-a')).toBeNull();
    const pic = readLesson({ lesson: { ...full('gen-a'), blocks: [{ type: 'figure', caption: 'c', uri: 'http://x/y.png', width: 10, height: 10, credit: 'c' }, { type: 'text', text: 'ok' }] } }, 'gen-a');
    expect(pic?.blocks.map((b) => b.type)).toEqual(['text']);
    const safe = readLesson({ lesson: { ...full('gen-a'), blocks: [{ type: 'diagram', title: 'Atom', svg: '<svg><text>Electrons = 2</text></svg>' }] } }, 'gen-a');
    expect(safe?.blocks).toHaveLength(1);
  });

  it('labels sizes', () => {
    expect(sizeLabel(1_400_000)).toBe('1.4 MB');
    expect(sizeLabel(320_000)).toBe('320 KB');
  });
});
