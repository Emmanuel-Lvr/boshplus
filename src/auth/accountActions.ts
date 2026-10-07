import { SyncHttpError } from '@/sync/api';
import { deleteAccountEverywhere, saveBeforeSignOut } from '@/sync';

import { signOutStudent } from './signout';

/**
 * The two big buttons on the Profile screen, as functions the screen calls and tests can drive. The screen asks the
 * student first; these do the work in the safe order and say how it went.
 */

export interface AccountDeps {
  /** Saves what is only on this phone to the account. True when the account now has everything. */
  saveFirst: () => Promise<boolean>;
  signOut: (options: { wipe: boolean }) => Promise<void>;
  /** Removes the student's data from the server (and their login, where the server is allowed to). */
  eraseOnServer: () => Promise<{ documents: number; accountDeleted: boolean }>;
  /** Removes the login from the phone's side, when the server could not. Not every Clerk setup allows it. */
  deleteLogin?: () => Promise<void>;
}

const real: AccountDeps = { saveFirst: () => saveBeforeSignOut(), signOut: signOutStudent, eraseOnServer: () => deleteAccountEverywhere() };

export type LogOutOutcome = 'done' | 'not-saved' | 'failed';

/**
 * Logs out. The phone forgets the student only after their progress is safely in the account; if it could not be saved
 * (no connection) this stops and says so, and the screen may ask again with `anyway`.
 */
export async function logOut(options: { anyway?: boolean } = {}, overrides: Partial<AccountDeps> = {}): Promise<LogOutOutcome> {
  const deps = { ...real, ...overrides };
  if (!options.anyway) {
    let saved = false;
    try {
      saved = await deps.saveFirst();
    } catch {
      saved = false;
    }
    if (!saved) return 'not-saved';
  }
  try {
    await deps.signOut({ wipe: true });
    return 'done';
  } catch {
    return 'failed';
  }
}

export type DeleteOutcome =
  | { ok: true; /** False when the login itself is still there (only its data was erased). */ loginRemoved: boolean }
  | { ok: false; reason: 'offline' | 'failed' };

/** Deletes the account: the data on the server first (so nothing remains with us even if a later step fails), then the login, then this phone's copy. */
export async function deleteAccount(overrides: Partial<AccountDeps> = {}): Promise<DeleteOutcome> {
  const deps = { ...real, ...overrides };
  let loginRemoved: boolean;
  try {
    loginRemoved = (await deps.eraseOnServer()).accountDeleted;
  } catch (error) {
    return { ok: false, reason: error instanceof SyncHttpError && (error.status === 0 || error.status === 503) ? 'offline' : 'failed' };
  }
  if (!loginRemoved && deps.deleteLogin) {
    try {
      await deps.deleteLogin();
      loginRemoved = true;
    } catch {
      // Clerk may not allow students to delete their own login; the data is gone either way.
    }
  }
  try {
    await deps.signOut({ wipe: true });
  } catch {
    // The login may already be gone, which can make signing out fail; the phone is cleared by the next launch's check.
  }
  return { ok: true, loginRemoved };
}
