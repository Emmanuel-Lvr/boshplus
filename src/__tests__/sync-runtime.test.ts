import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';
import { SyncHttpError, type AccountApi } from '@/sync/api';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';
import type { DocKey, PutOutcome, RemoteDoc } from '@/sync/engine';
import { deleteAccountEverywhere, forgetStudentOnThisPhone, saveBeforeSignOut, syncOnce, waitForSync, type SyncDeps } from '@/sync';
import { useSyncStore } from '@/sync/state';

/** The account's side, kept in memory with the same rules as the database. */
function fakeAccount() {
  const docs = new Map<DocKey, RemoteDoc>();
  const calls = { fetch: 0, put: 0, removeDoc: [] as DocKey[], deleteAccount: 0 };
  let failure: SyncHttpError | null = null;
  const api: AccountApi = {
    async fetchAll() {
      calls.fetch++;
      if (failure) throw failure;
      return Object.fromEntries(docs);
    },
    async put(key, base, data): Promise<PutOutcome> {
      calls.put++;
      if (failure) throw failure;
      const cur = docs.get(key);
      if ((!cur && base === 0) || cur?.version === base) {
        docs.set(key, { version: (cur?.version ?? 0) + 1, data: structuredClone(data) });
        return { ok: true, version: (cur?.version ?? 0) + 1 };
      }
      return { ok: false, version: cur?.version ?? 0, data: cur?.data ?? null };
    },
    async removeDoc(key) {
      calls.removeDoc.push(key);
      docs.delete(key);
    },
    async deleteAccount() {
      calls.deleteAccount++;
      const documents = docs.size;
      docs.clear();
      return { documents, accountDeleted: true };
    },
  };
  return { docs, calls, api, fail: (e: SyncHttpError | null) => void (failure = e) };
}

let account: ReturnType<typeof fakeAccount>;
let signedInAs: string | null;
const deps = (): SyncDeps => ({ auth: () => (signedInAs ? { userId: () => signedInAs, getToken: async () => 'tok' } : null), api: () => account.api, adapters: storeAdapters });

beforeEach(() => {
  wipeLocalAccountData();
  useSyncStore.getState().forget();
  useSettingsStore.setState({ language: 'en', soundEffects: true, syncChats: false });
  account = fakeAccount();
  signedInAs = 'user_amina1';
});

describe('syncOnce', () => {
  it('does nothing, and does not touch the network, when nobody is signed in', async () => {
    signedInAs = null;
    expect(await syncOnce('full', deps())).toBe('stop');
    expect(useSyncStore.getState().status).toBe('signedOut');
    expect(account.calls.fetch).toBe(0);
  });

  it('saves this phone\'s data to a new account, remembers which account it is, and then has nothing to do', async () => {
    useUserStore.setState({ totalXp: 250, lessonsDone: ['l1'] });
    expect(await syncOnce('full', deps())).toBe('ok');
    expect(account.docs.get('progress')?.data).toMatchObject({ totalXp: 250, lessonsDone: ['l1'] });
    expect(useSyncStore.getState()).toMatchObject({ userId: 'user_amina1', status: 'idle' });
    expect(useSyncStore.getState().lastSyncedAt).not.toBeNull();

    const puts = account.calls.put;
    expect(await syncOnce('full', deps())).toBe('ok');
    expect(account.calls.put).toBe(puts);
  });

  it('brings an existing account\'s progress and profile to a fresh phone', async () => {
    account.docs.set('progress', { version: 4, data: { totalXp: 900, streak: 3, longestStreak: 7, lastActive: '2026-10-04', pathStats: {}, lessonsDone: ['l1', 'l2'], scores: {}, daily: {}, papersBest: {} } });
    account.docs.set('profile', { version: 2, data: { name: 'Amina', academic: { path: 'GCE_AL', subjects: ['al-math'] } } });
    expect(await syncOnce('full', deps())).toBe('ok');
    expect(useUserStore.getState()).toMatchObject({ totalXp: 900, name: 'Amina', lessonsDone: ['l1', 'l2'] });
    expect(useAcademicStore.getState().profile).toMatchObject({ path: 'GCE_AL' });
  });

  it('after a change, saves only that and only when something really changed', async () => {
    await syncOnce('full', deps());
    const puts = account.calls.put;
    expect(await syncOnce('changes', deps())).toBe('ok');
    expect(account.calls.put).toBe(puts); // nothing changed: not even a request
    expect(account.calls.fetch).toBe(1);

    useUserStore.setState({ totalXp: 400 });
    await syncOnce('changes', deps());
    expect(account.calls.put).toBe(puts + 1);
    expect(account.docs.get('progress')?.data).toMatchObject({ totalXp: 400 });
  });

  it('backs up chats only when the student has turned it on', async () => {
    await syncOnce('full', deps());
    expect(account.docs.has('chats')).toBe(false);
    useSettingsStore.setState({ syncChats: true });
    await syncOnce('full', deps());
    expect(account.docs.has('chats')).toBe(true);
  });

  it('says the phone is offline, and will try again, when the server cannot be reached', async () => {
    useUserStore.setState({ totalXp: 5 });
    account.fail(new SyncHttpError(0, 'offline', 'x'));
    expect(await syncOnce('full', deps())).toBe('retry');
    expect(useSyncStore.getState().status).toBe('offline');
    expect(useUserStore.getState().totalXp).toBe(5); // nothing was lost

    account.fail(new SyncHttpError(500, 'server', 'x'));
    expect(await syncOnce('full', deps())).toBe('retry');
    expect(useSyncStore.getState().status).toBe('error');

    account.fail(null);
    expect(await syncOnce('full', deps())).toBe('ok');
    expect(account.docs.get('progress')?.data).toMatchObject({ totalXp: 5 });
  });

  it('stops for good on an answer that no retry can fix, but retries an expired token', async () => {
    account.fail(new SyncHttpError(400, 'bad_request', 'x'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await syncOnce('full', deps())).toBe('stop');
    account.fail(new SyncHttpError(401, 'unauthorized', 'x'));
    expect(await syncOnce('full', deps())).toBe('retry');
  });

  it('clears the previous student\'s data when a different account signs in on the same phone', async () => {
    useUserStore.setState({ totalXp: 700, name: 'Amina', lessonsDone: ['l1'] });
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
    await syncOnce('full', deps());
    expect(useSyncStore.getState().userId).toBe('user_amina1');

    signedInAs = 'user_kofi222';
    account = fakeAccount(); // Kofi has an account with a little progress of his own
    account.docs.set('progress', { version: 1, data: { totalXp: 30, streak: 0, longestStreak: 0, lastActive: null, pathStats: {}, lessonsDone: [], scores: {}, daily: {}, papersBest: {} } });
    await syncOnce('full', deps());
    expect(useUserStore.getState()).toMatchObject({ totalXp: 30, lessonsDone: [] });
    expect(useUserStore.getState().name).not.toBe('Amina');
    expect(useSyncStore.getState().userId).toBe('user_kofi222');
    // And nothing of Amina's reached Kofi's account.
    expect(JSON.stringify([...account.docs.values()])).not.toContain('700');
  });
});

describe('signing out and deleting the account', () => {
  it('reports whether everything was saved before the phone lets go of the data', async () => {
    useUserStore.setState({ totalXp: 123 });
    expect(await saveBeforeSignOut(deps())).toBe(true);
    expect(account.docs.get('progress')?.data).toMatchObject({ totalXp: 123 });

    useUserStore.setState({ totalXp: 456 });
    account.fail(new SyncHttpError(0, 'offline', 'x'));
    expect(await saveBeforeSignOut(deps())).toBe(false);
  });

  it('forgets the student on this phone when signing out', () => {
    useUserStore.setState({ totalXp: 123, name: 'Amina' });
    useSyncStore.getState().setUserId('user_amina1');
    forgetStudentOnThisPhone();
    expect(useUserStore.getState()).toMatchObject({ totalXp: 0, name: 'Student' });
    expect(useSyncStore.getState().userId).toBeNull();
  });

  it('deletes the account\'s data, and leaves the phone\'s own copy for the sign-out to clear', async () => {
    useUserStore.setState({ totalXp: 123 });
    await syncOnce('full', deps());
    expect(await deleteAccountEverywhere(deps())).toMatchObject({ accountDeleted: true });
    expect(account.docs.size).toBe(0);
    // Wiping now would pull the profile out from under the screens that are still showing it.
    expect(useUserStore.getState().totalXp).toBe(123);
  });

  it('keeps the phone\'s data if the server could not delete the account\'s', async () => {
    useUserStore.setState({ totalXp: 123 });
    const failing: SyncDeps = { ...deps(), api: () => ({ ...account.api, deleteAccount: async () => { throw new SyncHttpError(503, 'unavailable', 'x'); } }) };
    await expect(deleteAccountEverywhere(failing)).rejects.toMatchObject({ status: 503 });
    expect(useUserStore.getState().totalXp).toBe(123);
    signedInAs = null;
    await expect(deleteAccountEverywhere(deps())).rejects.toMatchObject({ status: 401 });
  });
});

describe('waitForSync', () => {
  it('says "synced" when the next sync finishes', async () => {
    const waiting = waitForSync(2000);
    useSyncStore.getState().markSynced();
    await expect(waiting).resolves.toBe('synced');
  });

  it('says "failed" when the sync cannot reach the account, and "timeout" when nothing happens', async () => {
    const failing = waitForSync(2000);
    useSyncStore.getState().setStatus('offline');
    await expect(failing).resolves.toBe('failed');
    await expect(waitForSync(30)).resolves.toBe('timeout');
  });

  it('does not take forgetting an account for a finished sync', async () => {
    useSyncStore.getState().markSynced();
    const waiting = waitForSync(60);
    useSyncStore.getState().forget();
    await expect(waiting).resolves.toBe('timeout');
  });

  it('follows a real sync of a new phone from start to finish', async () => {
    account.docs.set('profile', { version: 1, data: { path: 'GCE_AL', subjects: [] } as never });
    const waiting = waitForSync(2000);
    await syncOnce('full', deps());
    await expect(waiting).resolves.toBe('synced');
  });
});
