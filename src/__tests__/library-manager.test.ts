/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
// Node's own SQLite: the library's real SQL runs here exactly as it runs on expo-sqlite in the app.
import { DatabaseSync } from 'node:sqlite';

import { LibraryError, type LibraryPaper } from '@/library/api';
import { libraryDb, type SqlDb, type SqlParam } from '@/library/db';
import { createDownloadManager, RETRY_DELAYS_MS, SPACE_MARGIN_BYTES, type DownloadProgress, type LibraryFiles } from '@/library/manager';

// All papers here are SYNTHETIC test data.

function nodeDb(): { sql: SqlDb; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const sql: SqlDb = {
    exec: async (s) => void raw.exec(s),
    run: async (s, params: SqlParam[] = []) => ({ changes: Number(raw.prepare(s).run(...params).changes) }),
    all: async <T,>(s: string, params: SqlParam[] = []) => raw.prepare(s).all(...params) as T[],
    tx: async (fn) => {
      raw.exec('begin');
      try {
        await fn();
        raw.exec('commit');
      } catch (e) {
        raw.exec('rollback');
        throw e;
      }
    },
  };
  return { sql, raw };
}

type Behaviour = 'ok' | 'corrupt' | 'short' | 'network' | 'hang';

/** A pretend phone folder. `next` decides how each download goes. */
function fakeFiles() {
  const store = new Map<string, { bytes: number; md5: string }>();
  const state = { free: 10_000_000_000 as number | null, next: [] as Behaviour[], downloads: [] as string[], running: 0, maxRunning: 0, seq: 0 };
  const files: LibraryFiles = {
    ensureDirs: () => undefined,
    finalName: (id, v) => `${id}.v${v}.pdf`,
    tempName: (id) => `.partial/${id}.${++state.seq}.part`,
    exists: (n) => store.has(n),
    size: (n) => store.get(n)?.bytes ?? null,
    md5: async (n) => store.get(n)?.md5 ?? null,
    remove: (n) => void store.delete(n),
    promote: async (t, f) => {
      const v = store.get(t);
      if (!v) throw new Error('no temp file');
      store.delete(t);
      store.set(f, v);
    },
    list: () => [...store.keys()].filter((k) => !k.startsWith('.partial/')),
    listTemp: () => [...store.keys()].filter((k) => k.startsWith('.partial/')),
    freeBytes: () => state.free,
    async download(url, temp, { onProgress, signal }) {
      const how = state.next.shift() ?? 'ok';
      const want = JSON.parse(decodeURIComponent(url.split('#')[1]));
      state.downloads.push(want.id);
      state.running += 1;
      state.maxRunning = Math.max(state.maxRunning, state.running);
      try {
        store.set(temp, { bytes: Math.floor(want.bytes / 2), md5: 'partial' });
        onProgress({ bytesWritten: Math.floor(want.bytes / 2), totalBytes: want.bytes });
        if (how === 'network') throw new Error('connection lost');
        if (how === 'hang') {
          await new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
        }
        await Promise.resolve();
        store.set(temp, { bytes: how === 'short' ? want.bytes - 1 : want.bytes, md5: how === 'corrupt' ? '0'.repeat(32) : want.md5 });
        onProgress({ bytesWritten: want.bytes, totalBytes: want.bytes });
      } finally {
        state.running -= 1;
      }
    },
    uri: (n) => `file:///docs/library/${n}`,
    removeAll: () => store.clear(),
  };
  return { files, store, state };
}

const paper = (id: string, extra: Partial<LibraryPaper> = {}): LibraryPaper => ({
  id, academicPath: 'GCE_OL', subjectId: 'ol-math', subject: 'Mathematics', subjectCode: '0570', specialtyIds: [], year: 2099, session: 'June', paperNumber: '1',
  kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, pages: 8, bytes: 1000, md5: 'a'.repeat(32), access: 'free', version: 1, publishedAt: null, enhanced: false, ...extra,
});

let clock: number;
let timers: { at: number; fn: () => void; cancelled: boolean }[];
let linkCalls: string[];
let linkError: Map<string, LibraryError>;
let serverVersion: Map<string, LibraryPaper>;
let progress: Record<string, (DownloadProgress | null)[]>;

function setup() {
  const { sql, raw } = nodeDb();
  const db = libraryDb(sql);
  const f = fakeFiles();
  const manager = createDownloadManager({
    db,
    files: f.files,
    api: {
      async link(path, id) {
        linkCalls.push(id);
        const e = linkError.get(id);
        if (e) throw e;
        const p = serverVersion.get(id) ?? paper(id);
        return { url: `https://db.example.test/signed#${encodeURIComponent(JSON.stringify(p))}`, expiresAt: '', paper: p };
      },
    },
    now: () => clock,
    later: (fn, ms) => {
      const t = { at: clock + ms, fn, cancelled: false };
      timers.push(t);
      return () => void (t.cancelled = true);
    },
    onProgress: (id, p) => (progress[id] ??= []).push(p),
  });
  return { db, raw, manager, ...f };
}

/** Moves the clock forward and runs the retry timers that are due. */
async function advance(ms: number, m: ReturnType<typeof setup>['manager']) {
  clock += ms;
  for (const t of timers.filter((x) => !x.cancelled && x.at <= clock)) {
    t.cancelled = true;
    t.fn();
  }
  await m.pump();
}

beforeEach(() => {
  clock = 1_000_000;
  timers = [];
  linkCalls = [];
  linkError = new Map();
  serverVersion = new Map();
  progress = {};
});

let current: ReturnType<typeof setup> | null = null;
afterEach(() => {
  current?.manager.stop();
  current?.raw.close();
  current = null;
});
const start = async () => {
  current = setup();
  await current.manager.recover();
  return current;
};

describe('the download queue', () => {
  it('downloads a paper, checks it, and records it, leaving nothing half-done', async () => {
    const { manager, store } = await start();
    expect(await manager.enqueue(paper('pp_a_1'), 'GCE_OL')).toBe(true);
    await manager.pump();
    const local = await manager.listLocal('GCE_OL');
    expect(local.map((l) => [l.paper.id, l.fileName])).toEqual([['pp_a_1', 'pp_a_1.v1.pdf']]);
    expect([...store.keys()]).toEqual(['pp_a_1.v1.pdf']);
    expect(await manager.queue('GCE_OL')).toEqual([]);
    expect(progress.pp_a_1.at(-2)).toEqual({ bytesWritten: 1000, totalBytes: 1000 });
    expect(progress.pp_a_1.at(-1)).toBeNull();
    expect(await manager.enqueue(paper('pp_a_1'), 'GCE_OL')).toBe(false);
  });

  it('works through the line one paper at a time', async () => {
    const { manager, state } = await start();
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.enqueue(paper('pp_a_2'), 'GCE_OL');
    await manager.enqueue(paper('pp_a_3'), 'GCE_OL');
    expect(await manager.enqueue(paper('pp_a_2'), 'GCE_OL')).toBe(false);
    await manager.pump();
    expect(state.downloads).toEqual(['pp_a_1', 'pp_a_2', 'pp_a_3']);
    expect(state.maxRunning).toBe(1);
    expect((await manager.listLocal('GCE_OL')).length).toBe(3);
  });

  it('never lets another path\'s paper in', async () => {
    const { manager } = await start();
    expect(await manager.enqueue(paper('pp_al_1', { academicPath: 'GCE_AL' }), 'GCE_OL')).toBe(false);
    expect(await manager.local('GCE_AL', 'pp_al_1')).toBeNull();
  });

  it('throws away a damaged or short file and tries again later', async () => {
    const { manager, store, state } = await start();
    state.next = ['corrupt', 'short', 'ok'];
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.pump();
    expect([...store.keys()]).toEqual([]);
    let [q] = await manager.queue('GCE_OL');
    expect(q).toMatchObject({ status: 'queued', attempts: 1, retryable: true, nextAttemptAt: clock + RETRY_DELAYS_MS[0] });
    expect(q.error).toMatch(/damaged/);
    await advance(RETRY_DELAYS_MS[0], manager);
    [q] = await manager.queue('GCE_OL');
    expect(q.attempts).toBe(2);
    await advance(RETRY_DELAYS_MS[1], manager);
    expect((await manager.listLocal('GCE_OL')).map((l) => l.paper.id)).toEqual(['pp_a_1']);
    expect([...store.keys()]).toEqual(['pp_a_1.v1.pdf']);
  });

  it('waits longer each time there is no connection, then waits for the student', async () => {
    const { manager } = await start();
    linkError.set('pp_a_1', new LibraryError(0, 'offline', 'x'));
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.pump();
    for (const delay of RETRY_DELAYS_MS) {
      const [q] = await manager.queue('GCE_OL');
      expect(q.status).toBe('queued');
      expect(q.nextAttemptAt - clock).toBe(delay);
      await advance(delay, manager);
    }
    const [failed] = await manager.queue('GCE_OL');
    expect(failed).toMatchObject({ status: 'failed', attempts: 5, retryable: true });
    expect(failed.error).toMatch(/retry/i);
    expect(linkCalls.length).toBe(5);
    linkError.clear();
    await manager.retry(failed.paper, 'GCE_OL');
    await manager.pump();
    expect((await manager.listLocal('GCE_OL')).length).toBe(1);
  });

  it('does not retry what only the student can fix', async () => {
    const { manager, state } = await start();
    linkError.set('pp_a_1', new LibraryError(402, 'premium_required', 'x'));
    linkError.set('pp_a_2', new LibraryError(404, 'not_found', 'x'));
    await manager.enqueue(paper('pp_a_1', { access: 'premium' }), 'GCE_OL');
    await manager.enqueue(paper('pp_a_2'), 'GCE_OL');
    await manager.pump();
    const q = await manager.queue('GCE_OL');
    expect(q.map((i) => [i.paper.id, i.status, i.retryable, i.error])).toEqual([
      ['pp_a_1', 'failed', false, 'This paper is part of Premium.'],
      ['pp_a_2', 'failed', false, 'This paper is no longer in the library.'],
    ]);
    expect(timers.filter((t) => !t.cancelled)).toEqual([]);
    expect(state.downloads).toEqual([]);
  });

  it('checks for space before downloading', async () => {
    const { manager, state } = await start();
    state.free = 1000 + SPACE_MARGIN_BYTES - 1;
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.pump();
    const [q] = await manager.queue('GCE_OL');
    expect(q).toMatchObject({ status: 'failed', retryable: false });
    expect(q.error).toMatch(/space/);
    expect(state.downloads).toEqual([]);
  });

  it('cancels a running download and keeps nothing of it', async () => {
    const { manager, store, state } = await start();
    state.next = ['hang'];
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    const running = manager.pump();
    await new Promise((r) => setTimeout(r, 0));
    expect(manager.activeId()).toBe('pp_a_1');
    expect(store.size).toBe(1);
    await manager.cancel('pp_a_1');
    await running;
    expect(store.size).toBe(0);
    expect(await manager.queue('GCE_OL')).toEqual([]);
    expect(await manager.listLocal('GCE_OL')).toEqual([]);
  });

  it('takes a newer version, keeps the reading place, then deletes the old file', async () => {
    const { manager, store } = await start();
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.pump();
    await manager.savePage('pp_a_1', 4, 8);
    // The list still shows version 1, but the server now has version 2: the link brings the new details.
    serverVersion.set('pp_a_1', paper('pp_a_1', { version: 2, md5: 'b'.repeat(32), bytes: 1200 }));
    expect(await manager.enqueue(paper('pp_a_1', { version: 2 }), 'GCE_OL')).toBe(true);
    await manager.pump();
    const [l] = await manager.listLocal('GCE_OL');
    expect([l.fileName, l.paper.version, l.paper.md5, l.lastPage]).toEqual(['pp_a_1.v2.pdf', 2, 'b'.repeat(32), 4]);
    expect([...store.keys()]).toEqual(['pp_a_1.v2.pdf']);
  });
});

describe('after the app was killed', () => {
  it('puts the library back in order: requeues, deletes leftovers, forgets missing files', async () => {
    const first = setup();
    await first.manager.recover();
    // Two finished papers and one in the middle of downloading when the app died.
    await first.manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await first.manager.enqueue(paper('pp_a_2'), 'GCE_OL');
    await first.manager.pump();
    await first.db.enqueue(paper('pp_a_3'), 'GCE_OL', clock);
    await first.db.markDownloading('pp_a_3', paper('pp_a_3'));
    first.store.set('.partial/pp_a_3.9.part', { bytes: 10, md5: 'x' });
    first.store.set('pp_a_9.v1.pdf', { bytes: 5, md5: 'y' }); // renamed in, but the app died before the database knew
    first.store.delete('pp_a_2.v1.pdf'); // gone from under us (storage cleaned)
    first.manager.stop();

    // A new run of the app, same database and folder.
    const second = createDownloadManager({
      db: first.db,
      files: first.files,
      api: { link: async (_p, id) => ({ url: `https://x#${encodeURIComponent(JSON.stringify(paper(id)))}`, expiresAt: '', paper: paper(id) }) },
      now: () => clock,
      later: () => () => undefined,
    });
    current = { ...first, manager: second };
    expect(await second.recover()).toEqual({ requeued: 1, strayFiles: 1, missingFiles: 1 });
    await second.pump();
    expect((await second.listLocal('GCE_OL')).map((l) => l.paper.id).sort()).toEqual(['pp_a_1', 'pp_a_3']);
    expect([...first.store.keys()].sort()).toEqual(['pp_a_1.v1.pdf', 'pp_a_3.v1.pdf']);
  });

  it('can be started twice on the same database', async () => {
    const { db } = await start();
    await db.migrate();
    await db.migrate();
  });
});

describe('the student and the phone change', () => {
  it('keeps only the new path\'s papers and queue', async () => {
    const { manager, db, store } = await start();
    await manager.enqueue(paper('pp_ol_1'), 'GCE_OL');
    await manager.pump();
    serverVersion.set('pp_al_1', paper('pp_al_1', { academicPath: 'GCE_AL' }));
    await manager.enqueue(paper('pp_al_1', { academicPath: 'GCE_AL' }), 'GCE_AL');
    await manager.pump();
    linkError.set('pp_ol_2', new LibraryError(402, 'premium_required', 'x'));
    await manager.enqueue(paper('pp_ol_2'), 'GCE_OL');
    await manager.pump();
    await manager.keepOnly('GCE_AL');
    expect(await manager.listLocal('GCE_OL')).toEqual([]);
    expect(await db.queue()).toEqual([]);
    expect((await manager.listLocal('GCE_AL')).map((l) => l.paper.id)).toEqual(['pp_al_1']);
    expect([...store.keys()]).toEqual(['pp_al_1.v1.pdf']);
  });

  it('removes everything on sign-out', async () => {
    const { manager, db, store } = await start();
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.pump();
    await manager.clearAll();
    expect(await manager.listLocal('GCE_OL')).toEqual([]);
    expect(await db.queue()).toEqual([]);
    expect(store.size).toBe(0);
  });

  it('remembers the page and lists the last read first', async () => {
    const { manager } = await start();
    await manager.enqueue(paper('pp_a_1'), 'GCE_OL');
    await manager.enqueue(paper('pp_a_2'), 'GCE_OL');
    await manager.pump();
    clock += 1000;
    await manager.opened('pp_a_1');
    await manager.savePage('pp_a_1', 3.7, null);
    const list = await manager.listLocal('GCE_OL');
    expect(list.map((l) => l.paper.id)).toEqual(['pp_a_1', 'pp_a_2']);
    expect([list[0].lastPage, list[0].pageCount, list[0].lastOpenedAt]).toEqual([3, 8, clock]);
    await manager.remove('pp_a_1');
    expect((await manager.listLocal('GCE_OL')).map((l) => l.paper.id)).toEqual(['pp_a_2']);
  });
});
