import { AppState } from 'react-native';

import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { usePapersStore } from '@/store/papers';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { useTutorStore } from '@/store/tutor';
import { useUserStore } from '@/store/user';

import { createSyncApi, SyncHttpError, type AccountApi } from './api';
import { getAuthProvider, onAuthChange, type AuthProvider } from './auth';
import { hasUnsyncedChanges, storeAdapters, wipeLocalAccountData } from './documents';
import { runSync, type Adapter } from './engine';
import { SyncScheduler, type RunReason, type RunResult } from './scheduler';
import { useSyncStore } from './state';

/**
 * Cloud sync for a signed-in student. `startSync()` keeps this phone and the account matching: it runs when the app
 * opens, when it comes back to the front, when someone signs in, and a few seconds after anything changes. Without an
 * account (no sign-in provider, or nobody signed in) it does nothing, and the app works exactly as it always has.
 */

export interface SyncDeps {
  auth: () => AuthProvider | null;
  api: (getToken: () => Promise<string | null>) => AccountApi;
  adapters: () => Adapter[];
}

const defaults: SyncDeps = { auth: getAuthProvider, api: (getToken) => createSyncApi(getToken), adapters: storeAdapters };

/** One pass. Returns what the scheduler should do next. */
export async function syncOnce(reason: RunReason, deps: SyncDeps = defaults): Promise<RunResult> {
  const sync = useSyncStore.getState();
  const auth = deps.auth();
  const userId = auth?.userId() ?? null;
  if (!auth || !userId) {
    sync.setStatus('signedOut');
    return 'stop';
  }

  // A different account on this phone: the previous student's data goes before this one's arrives, so nobody sees another's.
  if (sync.userId && sync.userId !== userId) {
    wipeLocalAccountData();
    sync.forget();
  }
  useSyncStore.getState().setUserId(userId);

  const adapters = deps.adapters();
  if (reason === 'changes' && !hasUnsyncedChanges(useSyncStore.getState().memory.base)) return 'ok';

  useSyncStore.getState().setStatus('syncing');
  try {
    await runSync(adapters, deps.api(auth.getToken), { get: () => useSyncStore.getState().memory, set: (memory) => useSyncStore.getState().setMemory(memory) });
    useSyncStore.getState().markSynced();
    return 'ok';
  } catch (error) {
    const http = error instanceof SyncHttpError ? error : null;
    useSyncStore.getState().setStatus(http && (http.status === 0 || http.status === 503) ? 'offline' : 'error');
    // A 401 may only be an old token: try again later like any other failure; a signed-out phone is caught at the top.
    if (!http || http.retryable || http.status === 401) return 'retry';
    console.warn('[sync] stopped:', http.code);
    return 'stop';
  }
}

/** Starts keeping the phone and the account in step. Returns a function that stops it. */
let activeScheduler: SyncScheduler | null = null;

export function startSync(deps: SyncDeps = defaults): () => void {
  const scheduler = new SyncScheduler((reason) => syncOnce(reason, deps));
  activeScheduler = scheduler;
  const changed = () => scheduler.changed();

  const unsubscribe = [useUserStore.subscribe(changed), usePapersStore.subscribe(changed), useMistakesStore.subscribe(changed), useTutorStore.subscribe(changed), useAcademicStore.subscribe(changed), useStudyLog.subscribe(changed)];

  // Settings: a change is a change; turning the chat backup off also removes the chats from the account.
  let chatsBackedUp = useSettingsStore.getState().syncChats;
  unsubscribe.push(
    useSettingsStore.subscribe((s) => {
      if (s.syncChats !== chatsBackedUp) {
        chatsBackedUp = s.syncChats;
        if (!s.syncChats) void removeChatBackup(deps);
        else scheduler.full();
      }
      changed();
    }),
  );

  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') scheduler.full();
  });
  const auth = onAuthChange(() => scheduler.full());

  scheduler.full();
  return () => {
    scheduler.stop();
    if (activeScheduler === scheduler) activeScheduler = null;
    unsubscribe.forEach((u) => u());
    app.remove();
    auth();
  };
}

/** The student turned the chat backup off: the copy in the account goes, and the phone forgets that it was ever saved. */
async function removeChatBackup(deps: SyncDeps): Promise<void> {
  const auth = deps.auth();
  if (!auth?.userId()) return;
  try {
    await deps.api(auth.getToken).removeDoc('chats');
    const { memory, setMemory } = useSyncStore.getState();
    const { chats: _base, ...base } = memory.base;
    const { chats: _version, ...versions } = memory.versions;
    setMemory({ base, versions });
  } catch {
    // Offline: the next time the switch is turned off (or the account is deleted) it is tried again.
  }
}

/** Before signing out: saves whatever has not been saved. True when the account now has everything from this phone. */
export async function saveBeforeSignOut(deps: SyncDeps = defaults): Promise<boolean> {
  return (await syncOnce('full', deps)) === 'ok' && useSyncStore.getState().status === 'idle';
}

/** Signing out: this phone forgets the student's data (it is safe in the account). Call `saveBeforeSignOut` first. */
export function forgetStudentOnThisPhone(): void {
  wipeLocalAccountData();
  useSyncStore.getState().forget();
}

/**
 * Deleting the account: removes everything from the server (and the login, where the server can). It does not touch this
 * phone's copy: the caller signs out with `signOutStudent({ wipe: true })`, which clears it once the screens are gone.
 */
export async function deleteAccountEverywhere(deps: SyncDeps = defaults): Promise<{ documents: number; accountDeleted: boolean }> {
  const auth = deps.auth();
  if (!auth?.userId()) throw new SyncHttpError(401, 'unauthorized', 'Please sign in again.');
  return deps.api(auth.getToken).deleteAccount();
}

export type WaitResult = 'synced' | 'failed' | 'timeout';

/**
 * Waits for the next sync to finish, fail, or run out of time, whichever comes first. Used right after logging in on a
 * new phone, to show "Restoring your progress" until the student's profile has arrived.
 */
export function waitForSync(timeoutMs = 12_000): Promise<WaitResult> {
  return new Promise((resolve) => {
    const startedAt = useSyncStore.getState().lastSyncedAt;
    let unsubscribe = () => {};
    const finish = (result: WaitResult) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(result);
    };
    const timer = setTimeout(() => finish('timeout'), timeoutMs);
    unsubscribe = useSyncStore.subscribe((state, previous) => {
      // Forgetting an account sets the time back to null: that is not a finished sync.
      if (state.lastSyncedAt !== null && state.lastSyncedAt !== startedAt) finish('synced');
      else if (state.status !== previous.status && (state.status === 'offline' || state.status === 'error')) finish('failed');
    });
  });
}

/** Asks the running sync to check everything now (the "Back up now" button). Does nothing when sync is not running. */
export function syncNow(): void {
  activeScheduler?.full();
}
