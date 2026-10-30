import { describe, expect, it } from '@jest/globals';

import { runSync, type Adapter, type Doc, type DocKey, type PutOutcome, type RemoteDoc, type SyncApi, type SyncMemory } from '@/sync/engine';
import { canonical, mergeChats, mergeFields, mergeMistakes, mergeProgress } from '@/sync/merge';

/* ------------------------------------------------------------------ a simulated server and phones */

/** The server's rules, as in supabase/migrations: a save must name the version it was based on. */
class FakeServer {
  docs = new Map<DocKey, { version: number; data: Doc }>();
  online = true;
  failPutAfter = Infinity; // simulates the connection dropping part way through a pass
  puts = 0;

  api(): SyncApi {
    return {
      fetchAll: async () => {
        if (!this.online) throw new Error('offline');
        return Object.fromEntries([...this.docs].map(([k, v]) => [k, { version: v.version, data: structuredClone(v.data) } satisfies RemoteDoc]));
      },
      put: async (key, base, data): Promise<PutOutcome> => {
        if (!this.online || this.puts >= this.failPutAfter) throw new Error('offline');
        this.puts++;
        const cur = this.docs.get(key);
        if (!cur && base === 0) {
          this.docs.set(key, { version: 1, data: structuredClone(data) });
          return { ok: true, version: 1 };
        }
        if (cur && cur.version === base) {
          this.docs.set(key, { version: cur.version + 1, data: structuredClone(data) });
          return { ok: true, version: cur.version + 1 };
        }
        return { ok: false, version: cur?.version ?? 0, data: cur ? structuredClone(cur.data) : null };
      },
    };
  }
}

interface PhoneState {
  progress: Doc;
  mistakes: Doc;
  settings: Doc;
  chats: Doc;
}

class Phone {
  state: PhoneState = { progress: {}, mistakes: { items: {} }, settings: {}, chats: { chats: {} } };
  memory: SyncMemory = { base: {}, versions: {} };
  constructor(readonly server: FakeServer) {}

  adapters(chatsOn = true): Adapter[] {
    const s = this.state;
    const clone = <T,>(v: T): T => structuredClone(v);
    return [
      { key: 'progress', read: () => clone(s.progress), apply: (d) => void (s.progress = clone(d)), merge: (_b, l, r) => mergeProgress(l, r ?? l) },
      { key: 'mistakes', read: () => clone(s.mistakes), apply: (d) => void (s.mistakes = clone(d)), merge: mergeMistakes },
      { key: 'settings', read: () => clone(s.settings), apply: (d) => void (s.settings = clone(d)), merge: mergeFields },
      { key: 'chats', enabled: () => chatsOn, read: () => clone(s.chats), apply: (d) => void (s.chats = clone(d)), merge: mergeChats },
    ];
  }

  sync(chatsOn = true) {
    return runSync(this.adapters(chatsOn), this.server.api(), { get: () => this.memory, set: (m) => void (this.memory = structuredClone(m)) });
  }
}

/* ------------------------------------------------------------------ edits a student might make */

function rng(seed: number) {
  let s = seed >>> 0;
  const next = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return { next, int: (n: number) => Math.floor(next() * n), pick: <T,>(a: T[]) => a[Math.floor(next() * a.length)] };
}

let counter = 0;
function randomEdit(phone: Phone, r: ReturnType<typeof rng>) {
  const s = phone.state;
  const prog = s.progress as Record<string, any>;
  const items = (s.mistakes.items ?? {}) as Record<string, any>;
  const chats = (s.chats.chats ?? {}) as Record<string, any>;
  switch (r.int(8)) {
    case 0: // earn XP and keep the streak going
      prog.totalXp = (prog.totalXp ?? 0) + 10;
      prog.lastActive = r.pick(['2026-10-01', '2026-10-02', '2026-10-03']);
      prog.streak = 1 + r.int(5);
      prog.longestStreak = Math.max(prog.longestStreak ?? 0, prog.streak);
      break;
    case 1: // finish a lesson
      prog.lessonsDone = [...new Set([...(prog.lessonsDone ?? []), `l${r.int(6)}`])];
      break;
    case 2: { // get a mistake wrong (new, or again)
      const id = `q${r.int(8)}`;
      items[id] = items[id] ? { ...items[id], wrongCount: items[id].wrongCount + 1, lastPicked: r.int(4) } : { key: id, paperId: 'p', questionId: id, lastPicked: r.int(4), wrongCount: 1, addedAt: 100 + r.int(50) };
      s.mistakes = { items };
      break;
    }
    case 3: { // fix a mistake
      const ids = Object.keys(items);
      if (ids.length) delete items[r.pick(ids)];
      s.mistakes = { items };
      break;
    }
    case 4: // change a setting
      s.settings = { ...s.settings, [r.pick(['language', 'soundEffects', 'tutorMode'])]: r.pick(['a', 'b', 'c']) };
      break;
    case 5: { // start a chat
      const id = `c${++counter}`;
      chats[id] = { id, path: 'GCE_AL', title: `Chat ${id}`, createdAt: counter, updatedAt: counter, messages: [{ id: `${id}-m1`, role: 'user', text: 'hi', at: counter }] };
      s.chats = { chats };
      break;
    }
    case 6: { // add a message to a chat
      const id = Object.keys(chats).length ? r.pick(Object.keys(chats)) : null;
      if (id) {
        counter++;
        chats[id] = { ...chats[id], updatedAt: counter, messages: [...chats[id].messages, { id: `${id}-m${counter}`, role: 'assistant', text: 'reply', at: counter }] };
        s.chats = { chats };
      }
      break;
    }
    case 7: { // delete a chat
      const ids = Object.keys(chats);
      if (ids.length) delete chats[r.pick(ids)];
      s.chats = { chats };
      break;
    }
  }
}

/* ------------------------------------------------------------------ tests */

describe('runSync with one phone', () => {
  it('saves everything the first time and then has nothing more to save', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    phone.state.progress = { totalXp: 100 };
    phone.state.settings = { language: 'fr' };
    const first = await phone.sync();
    expect(first.pushed.sort()).toEqual(['chats', 'mistakes', 'progress', 'settings']);
    expect(server.docs.get('progress')).toMatchObject({ version: 1, data: { totalXp: 100 } });

    const second = await phone.sync();
    expect(second).toEqual({ pulled: [], pushed: [], postponed: [] });
    expect(server.puts).toBe(4);
  });

  it('saves only what changed, based on the version it last saw', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    await phone.sync();
    server.puts = 0;
    phone.state.settings = { language: 'en' };
    expect((await phone.sync()).pushed).toEqual(['settings']);
    expect(server.docs.get('settings')?.version).toBe(2);
  });

  it('skips a kind of data that is switched off (chat backup)', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    phone.state.chats = { chats: { c1: { id: 'c1', path: 'GCE_AL', title: 'Private', createdAt: 1, updatedAt: 1, messages: [] } } };
    const report = await phone.sync(false);
    expect(report.pushed).not.toContain('chats');
    expect(server.docs.has('chats')).toBe(false);
  });

  it('keeps what it learned when the connection drops half way, and finishes next time', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    phone.state.progress = { totalXp: 5 };
    server.failPutAfter = 2; // progress and mistakes get through, then the signal goes
    await expect(phone.sync()).rejects.toThrow('offline');
    expect(phone.memory.versions).toMatchObject({ mistakes: 1 });
    expect(Object.keys(phone.memory.base).length).toBe(2);

    server.failPutAfter = Infinity;
    const report = await phone.sync();
    expect(report.pushed.sort()).toEqual(['chats', 'settings']);
  });

  it('changes nothing on the phone when the server cannot be reached', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    phone.state.progress = { totalXp: 5 };
    server.online = false;
    await expect(phone.sync()).rejects.toThrow('offline');
    expect(phone.state.progress).toEqual({ totalXp: 5 });
    expect(phone.memory).toEqual({ base: {}, versions: {} });
  });

  it('starts that document again from nothing when it has been removed from the account', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    phone.state.settings = { language: 'fr' };
    await phone.sync();
    server.docs.clear(); // the account was wiped
    phone.state.settings = { language: 'en' };
    const report = await phone.sync();
    expect(report.pushed).toContain('settings');
    expect(server.docs.get('settings')).toMatchObject({ version: 1, data: { language: 'en' } });
  });

  it('gives up on a document that other phones keep changing, and leaves it for next time instead of looping', async () => {
    const server = new FakeServer();
    const phone = new Phone(server);
    await phone.sync();
    phone.state.settings = { language: 'en' };
    // Every time this phone looks, another phone has just saved something newer.
    const api = server.api();
    const racing: SyncApi = {
      fetchAll: api.fetchAll,
      put: async (key, base, data) => {
        const cur = server.docs.get(key);
        if (cur) server.docs.set(key, { version: cur.version + 1, data: { ...cur.data, bump: cur.version } });
        return api.put(key, base, data);
      },
    };
    const report = await runSync(phone.adapters(), racing, { get: () => phone.memory, set: (m) => void (phone.memory = m) });
    expect(report.postponed).toContain('settings');
  });
});

describe('runSync with two phones', () => {
  it('carries progress from one phone to a new one, and keeps both phones\' earnings', async () => {
    const server = new FakeServer();
    const a = new Phone(server);
    const b = new Phone(server);
    a.state.progress = { totalXp: 300, lessonsDone: ['l1', 'l2'] };
    await a.sync();

    // A new phone, with a little progress of its own, signs in to the same account.
    b.state.progress = { totalXp: 40, lessonsDone: ['l9'] };
    await b.sync();
    expect(b.state.progress).toMatchObject({ totalXp: 300, lessonsDone: ['l1', 'l2', 'l9'] });
    await a.sync();
    expect(canonical(a.state.progress)).toBe(canonical(b.state.progress));
  });

  it('takes the account\'s settings on a new phone, instead of the new phone\'s defaults', async () => {
    const server = new FakeServer();
    const a = new Phone(server);
    const b = new Phone(server);
    a.state.settings = { language: 'fr', soundEffects: false };
    await a.sync();
    b.state.settings = { language: 'en', soundEffects: true, tutorMode: 'guided' };
    await b.sync();
    expect(b.state.settings).toEqual({ language: 'fr', soundEffects: false, tutorMode: 'guided' });
  });

  it('does not bring back a mistake fixed on another phone', async () => {
    const server = new FakeServer();
    const a = new Phone(server);
    const b = new Phone(server);
    const m = (id: string) => ({ key: id, paperId: 'p', questionId: id, lastPicked: 0, wrongCount: 1, addedAt: 1 });
    a.state.mistakes = { items: { q1: m('q1'), q2: m('q2') } };
    await a.sync();
    await b.sync();
    expect(Object.keys(b.state.mistakes.items as object).sort()).toEqual(['q1', 'q2']);

    delete (a.state.mistakes.items as Record<string, unknown>).q1; // fixed on phone A
    await a.sync();
    await b.sync();
    expect(Object.keys(b.state.mistakes.items as object)).toEqual(['q2']);
    await a.sync();
    expect(Object.keys(a.state.mistakes.items as object)).toEqual(['q2']);
  });

  it('merges two phones that both changed the same document while apart', async () => {
    const server = new FakeServer();
    const a = new Phone(server);
    const b = new Phone(server);
    await a.sync();
    await b.sync();
    a.state.progress = { totalXp: 120, lessonsDone: ['l1'] };
    b.state.progress = { totalXp: 90, lessonsDone: ['l2'] };
    await a.sync(); // saves first
    await b.sync(); // out of date: merges and saves
    await a.sync();
    for (const phone of [a, b]) expect(phone.state.progress).toMatchObject({ totalXp: 120, lessonsDone: ['l1', 'l2'] });
  });

  it('always ends with identical, stable phones, however they were edited, synced or cut off (random tests)', async () => {
    for (let seed = 1; seed <= 60; seed++) {
      counter = 0;
      const r = rng(seed);
      const server = new FakeServer();
      const phones = [new Phone(server), new Phone(server)];

      for (let step = 0; step < 40; step++) {
        const phone = phones[r.int(2)];
        const roll = r.next();
        if (roll < 0.55) randomEdit(phone, r);
        else {
          // Sync, sometimes with the signal gone altogether or lost half way.
          server.online = r.next() > 0.12;
          server.failPutAfter = r.next() > 0.8 ? server.puts + r.int(3) : Infinity;
          await phone.sync().catch(() => undefined);
          server.online = true;
          server.failPutAfter = Infinity;
        }
      }

      // Back online for good: a couple of rounds and they must agree.
      for (let round = 0; round < 3; round++) for (const p of phones) await p.sync();
      const [a, b] = phones;
      expect(canonical(a.state)).toBe(canonical(b.state));
      for (const key of ['progress', 'mistakes', 'settings', 'chats'] as const) {
        const stored = server.docs.get(key)?.data;
        if (stored) expect(canonical(stored)).toBe(canonical(a.state[key]));
      }
      // And they are stable: another pass saves nothing and changes nothing.
      for (const p of phones) expect(await p.sync()).toEqual({ pulled: [], pushed: [], postponed: [] });
    }
  });
});

describe('a document the account may not be able to hold yet', () => {
  const memory = () => {
    let mem: SyncMemory = { base: {}, versions: {} };
    return { get: () => mem, set: (m: SyncMemory) => void (mem = m) };
  };
  const doc = (key: DocKey, extra: Partial<Adapter> = {}): Adapter => ({ key, read: () => ({ a: 1 }), apply: () => {}, merge: (_b, l) => l, ...extra });
  const refusing = (key: DocKey): SyncApi => ({
    fetchAll: async () => ({}),
    put: async (k): Promise<PutOutcome> => {
      if (k === key) throw new Error('unsupported');
      return { ok: true, version: 1 };
    },
  });

  it('is skipped, reported as postponed and explained to the adapter, while every other document still syncs', async () => {
    const skipped: unknown[] = [];
    const report = await runSync([doc('progress'), doc('revision', { optional: true, onSkipped: (e) => void skipped.push(e) }), doc('settings')], refusing('revision'), memory());
    expect(report.pushed).toEqual(['progress', 'settings']);
    expect(report.postponed).toEqual(['revision']);
    expect(skipped).toHaveLength(1);
  });

  it('still fails the pass for a document that is not optional', async () => {
    await expect(runSync([doc('progress'), doc('settings')], refusing('settings'), memory())).rejects.toThrow('unsupported');
  });
});
