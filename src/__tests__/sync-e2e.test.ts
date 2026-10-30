/**
 * End to end: the app's real sync code talking to the app's real server routes and a real Postgres.
 * Skipped in the normal test run. To run it:
 *   1. node scripts/backend/local-stack.mjs                       (a local database and a login key pair)
 *   2. start the app's server with the environment that script prints, on port 8090
 *   3. SYNC_E2E_URL=http://localhost:8090 SYNC_E2E_KEYS=<the keys file it wrote> npx jest src/__tests__/sync-e2e.test.ts
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { request } from 'node:http';

import { beforeAll, describe, expect, it } from '@jest/globals';

import { useMistakesStore } from '@/store/mistakes';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { createSyncApi } from '@/sync/api';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';
import { runSync, type Adapter, type Doc, type SyncMemory } from '@/sync/engine';
import { canonical, mergeFields, mergeMistakes, mergeProgress } from '@/sync/merge';
import { syncOnce } from '@/sync';
import { useSyncStore } from '@/sync/state';

const URL_BASE = process.env.SYNC_E2E_URL;
const suite = URL_BASE && process.env.SYNC_E2E_KEYS ? describe : describe.skip;

const enc = new TextEncoder();
const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

let signingKey: CryptoKey;
let issuer = '';
const toDer = (pem: string) => Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));

async function tokenFor(userId: string, extra: Record<string, unknown> = {}, key: CryptoKey = signingKey): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'local' }));
  const body = b64url(JSON.stringify({ sub: userId, iss: issuer, exp: now + 60, nbf: now - 5, ...extra }));
  return `${head}.${body}.${b64url(await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, key, enc.encode(`${head}.${body}`)))}`;
}

/** A real HTTP call. (Jest's Expo preset replaces the global fetch with React Native's, which does not talk to a network.) */
function realFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; json: () => Promise<unknown> }> {
  return new Promise((resolve, reject) => {
    const req = request(url, { method: init.method ?? 'GET', headers: init.headers }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, json: async () => JSON.parse(text) }));
    });
    req.on('error', reject);
    if (init.body) req.write(init.body);
    req.end();
  });
}

const viaServer = ((input: unknown, init?: RequestInit) => realFetch(`${URL_BASE}${String(input)}`, { method: init?.method, headers: init?.headers as Record<string, string>, body: init?.body as string })) as unknown as typeof fetch;
const apiFor = (userId: string) => createSyncApi(() => tokenFor(userId), viaServer);
const run = Date.now().toString(36);
const id = (name: string) => `user_e2e_${run}_${name}`;

/** A stand-in phone: simple in-memory state, merged with the app's real merge rules. */
function phone(userId: string) {
  const state: Record<'progress' | 'mistakes' | 'settings', Doc> = { progress: {}, mistakes: { items: {} }, settings: {} };
  const memory: { current: SyncMemory } = { current: { base: {}, versions: {} } };
  const adapters: Adapter[] = [
    { key: 'progress', read: () => structuredClone(state.progress), apply: (d) => void (state.progress = structuredClone(d)), merge: (_b, l, r) => mergeProgress(l, r ?? l) },
    { key: 'mistakes', read: () => structuredClone(state.mistakes), apply: (d) => void (state.mistakes = structuredClone(d)), merge: mergeMistakes },
    { key: 'settings', read: () => structuredClone(state.settings), apply: (d) => void (state.settings = structuredClone(d)), merge: mergeFields },
  ];
  return { state, sync: () => runSync(adapters, apiFor(userId), { get: () => memory.current, set: (m) => void (memory.current = structuredClone(m)) }) };
}

suite('the real server and database', () => {
  beforeAll(async () => {
    const keys = JSON.parse(readFileSync(process.env.SYNC_E2E_KEYS!, 'utf8')) as { privatePem: string; issuer: string };
    issuer = keys.issuer;
    signingKey = await crypto.subtle.importKey('pkcs8', toDer(keys.privatePem) as BufferSource, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  });

  it('turns away callers with no token, a token from another issuer\'s key, or an expired one', async () => {
    const stranger = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, false, ['sign']);
    const attempts = [undefined, await tokenFor(id('a'), {}, stranger.privateKey), await tokenFor(id('a'), { exp: Math.floor(Date.now() / 1000) - 60 }), await tokenFor(id('a'), { iss: 'https://evil.example.com' }), 'junk.junk.junk'];
    for (const token of attempts) {
      const response = await realFetch(`${URL_BASE}/api/sync`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      expect(response.status).toBe(401);
    }
  });

  it('stores a student\'s documents and gives them back, with versions counting up', async () => {
    const api = apiFor(id('versions'));
    expect(await api.fetchAll()).toEqual({});
    expect(await api.put('progress', 0, { totalXp: 10 })).toEqual({ ok: true, version: 1 });
    expect(await api.put('progress', 1, { totalXp: 20 })).toEqual({ ok: true, version: 2 });
    expect(await api.fetchAll()).toMatchObject({ progress: { version: 2, data: { totalXp: 20 } } });
  });

  it('refuses a save based on an old version, and returns the stored copy to merge with', async () => {
    const api = apiFor(id('conflict'));
    await api.put('settings', 0, { language: 'en' });
    await api.put('settings', 1, { language: 'fr' });
    expect(await api.put('settings', 1, { language: 'x' })).toEqual({ ok: false, version: 2, data: { language: 'fr' } });
    expect((await api.fetchAll()).settings?.data).toEqual({ language: 'fr' });
  });

  it('refuses malformed saves', async () => {
    const token = await tokenFor(id('bad'));
    const post = (body: unknown) => realFetch(`${URL_BASE}/api/sync`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    for (const bad of [{ key: 'passwords', baseVersion: 0, data: {} }, { key: 'progress', baseVersion: -1, data: {} }, { key: 'progress', baseVersion: 0, data: [] }, { key: 'progress', baseVersion: 0, data: { big: 'x'.repeat(420_000) } }]) {
      expect((await post(bad)).status).toBe(400);
    }
  });

  it('keeps two students apart', async () => {
    await apiFor(id('x')).put('progress', 0, { totalXp: 111 });
    await apiFor(id('y')).put('progress', 0, { totalXp: 222 });
    expect((await apiFor(id('x')).fetchAll()).progress?.data).toEqual({ totalXp: 111 });
    expect((await apiFor(id('y')).fetchAll()).progress?.data).toEqual({ totalXp: 222 });
  });

  it('carries a student from one phone to another, merging what each did while apart', async () => {
    const user = id('twophones');
    const a = phone(user);
    const b = phone(user);
    a.state.progress = { totalXp: 100, lessonsDone: ['l1'] };
    a.state.settings = { language: 'fr' };
    await a.sync();
    await b.sync();
    expect(b.state.settings).toEqual({ language: 'fr' });

    a.state.progress = { ...a.state.progress, totalXp: 150, lessonsDone: ['l1', 'l2'] };
    b.state.progress = { ...b.state.progress, totalXp: 120, lessonsDone: ['l1', 'l3'] };
    await a.sync();
    await b.sync(); // out of date: the server says 409, the engine merges and saves again
    await a.sync();
    for (const p of [a, b]) expect(p.state.progress).toMatchObject({ totalXp: 150, lessonsDone: ['l1', 'l2', 'l3'] });
    expect(canonical(a.state)).toBe(canonical(b.state));
  });

  it('lets two phones save at the same moment without losing either one\'s work', async () => {
    const user = id('race');
    const a = phone(user);
    const b = phone(user);
    await a.sync();
    await b.sync();
    a.state.progress = { totalXp: 300, lessonsDone: ['a1'] };
    b.state.progress = { totalXp: 200, lessonsDone: ['b1'] };
    await Promise.all([a.sync(), b.sync()]);
    await a.sync();
    await b.sync();
    for (const p of [a, b]) expect(p.state.progress).toMatchObject({ totalXp: 300, lessonsDone: ['a1', 'b1'] });
  });

  it('works through the app\'s real stores: a change on this phone reaches the database, and a wiped phone gets it back', async () => {
    const user = id('stores');
    const deps = { auth: () => ({ userId: () => user, getToken: () => tokenFor(user) }), api: (getToken: () => Promise<string | null>) => createSyncApi(getToken, viaServer), adapters: storeAdapters };
    wipeLocalAccountData();
    useSyncStore.getState().forget();
    useSettingsStore.setState({ language: 'fr', soundEffects: false });
    useUserStore.setState({ totalXp: 640, lessonsDone: ['l1', 'l2'], name: 'Amina' });
    useMistakesStore.setState({ items: { q1: { key: 'q1', paperId: 'p1', questionId: 'q1', lastPicked: 2, wrongCount: 3, addedAt: 9 } } });
    useRevisionStore.getState().grade('lesson:definition:abc', 'good', '2026-10-10');
    expect(await syncOnce('full', deps)).toBe('ok');

    // A new phone: nothing local, same account.
    wipeLocalAccountData();
    useSyncStore.getState().forget();
    useSettingsStore.setState({ language: 'en', soundEffects: true });
    expect(await syncOnce('full', deps)).toBe('ok');
    expect(useUserStore.getState()).toMatchObject({ totalXp: 640, lessonsDone: ['l1', 'l2'], name: 'Amina' });
    expect(useMistakesStore.getState().items.q1?.wrongCount).toBe(3);
    expect(useSettingsStore.getState()).toMatchObject({ language: 'fr', soundEffects: false });
    // The review schedule came with them.
    expect(useRevisionStore.getState().cards['lesson:definition:abc']).toMatchObject({ interval: 1, due: '2026-10-11', reps: 1 });
  });

  it('removes one document, then everything, and the student can start again', async () => {
    const user = id('delete');
    const api = apiFor(user);
    await api.put('chats', 0, { chats: {} });
    await api.put('progress', 0, { totalXp: 1 });
    await api.removeDoc('chats');
    expect(Object.keys(await api.fetchAll())).toEqual(['progress']);
    expect(await api.deleteAccount()).toEqual({ documents: 1, accountDeleted: false }); // no Clerk secret in this stack
    expect(await api.fetchAll()).toEqual({});
    expect(await api.put('progress', 0, { totalXp: 5 })).toEqual({ ok: true, version: 1 });
  });
});
