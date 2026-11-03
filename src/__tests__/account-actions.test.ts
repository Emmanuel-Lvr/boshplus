import { describe, expect, it, jest } from '@jest/globals';

import { deleteAccount, logOut, type AccountDeps } from '@/auth/accountActions';
import { translate } from '@/i18n';
import { SyncHttpError } from '@/sync/api';
import { describeBackup } from '@/sync/describe';

/** Fake collaborators that write down what was done, in order. */
function fakes(over: Partial<AccountDeps> = {}) {
  const log: string[] = [];
  const deps: Partial<AccountDeps> = {
    saveFirst: async () => (log.push('save'), true),
    signOut: async ({ wipe }) => void log.push(`signOut wipe=${wipe}`),
    eraseOnServer: async () => (log.push('erase'), { documents: 3, accountDeleted: true }),
    ...over,
  };
  return { log, deps };
}

describe('logOut', () => {
  it('saves first, then signs out and lets the phone forget the student', async () => {
    const { log, deps } = fakes();
    expect(await logOut({}, deps)).toBe('done');
    expect(log).toEqual(['save', 'signOut wipe=true']);
  });

  it('does not sign out (and so does not wipe) when the progress could not be saved', async () => {
    const { log, deps } = fakes({ saveFirst: async () => false });
    expect(await logOut({}, deps)).toBe('not-saved');
    expect(log).toEqual([]);
  });

  it('treats a save that blows up the same way as one that failed', async () => {
    const { log, deps } = fakes({ saveFirst: async () => Promise.reject(new Error('boom')) });
    expect(await logOut({}, deps)).toBe('not-saved');
    expect(log).toEqual([]);
  });

  it('signs out without saving only when the student chose to log out anyway', async () => {
    const { log, deps } = fakes({ saveFirst: jest.fn(async () => false) });
    expect(await logOut({ anyway: true }, deps)).toBe('done');
    expect(deps.saveFirst).not.toHaveBeenCalled();
    expect(log).toEqual(['signOut wipe=true']);
  });

  it('reports a sign-out that failed', async () => {
    const { deps } = fakes({ signOut: async () => Promise.reject(new Error('no')) });
    expect(await logOut({}, deps)).toBe('failed');
  });
});

describe('deleteAccount', () => {
  it('erases on the server first, then signs out and clears the phone', async () => {
    const { log, deps } = fakes();
    expect(await deleteAccount(deps)).toEqual({ ok: true, loginRemoved: true });
    expect(log).toEqual(['erase', 'signOut wipe=true']);
  });

  it('removes the login from the phone side when the server could not, so the email is not left behind', async () => {
    const deleteLogin = jest.fn(async () => {});
    const { deps } = fakes({ eraseOnServer: async () => ({ documents: 2, accountDeleted: false }), deleteLogin });
    expect(await deleteAccount(deps)).toEqual({ ok: true, loginRemoved: true });
    expect(deleteLogin).toHaveBeenCalledTimes(1);
  });

  it('says the login is still there when nobody could remove it, but the data is gone and the student is logged out', async () => {
    const { log, deps } = fakes({ eraseOnServer: async () => ({ documents: 2, accountDeleted: false }), deleteLogin: async () => Promise.reject(new Error('not allowed')) });
    expect(await deleteAccount(deps)).toEqual({ ok: true, loginRemoved: false });
    expect(log).toEqual(['signOut wipe=true']);
  });

  it('does not touch the phone, or sign out, when the server could not be reached', async () => {
    const { log, deps } = fakes({ eraseOnServer: async () => Promise.reject(new SyncHttpError(0, 'offline', 'offline')) });
    expect(await deleteAccount(deps)).toEqual({ ok: false, reason: 'offline' });
    expect(log).toEqual([]);
  });

  it('keeps everything when the server refuses for any other reason', async () => {
    const { log, deps } = fakes({ eraseOnServer: async () => Promise.reject(new SyncHttpError(500, 'server', 'oops')) });
    expect(await deleteAccount(deps)).toEqual({ ok: false, reason: 'failed' });
    expect(log).toEqual([]);
  });

  it('still reports success when signing out fails after everything was erased', async () => {
    const { deps } = fakes({ signOut: async () => Promise.reject(new Error('session is gone')) });
    expect(await deleteAccount(deps)).toEqual({ ok: true, loginRemoved: true });
  });
});

describe('describeBackup', () => {
  const now = 10_000_000;
  it('describes each state in words', () => {
    expect(describeBackup('syncing', null, now)).toBe('Backing up...');
    expect(describeBackup('offline', now, now)).toMatch(/No connection/);
    expect(describeBackup('error', now, now)).toMatch(/problem/);
    expect(describeBackup('idle', null, now)).toBe('Not backed up yet');
  });

  it('says how long ago, in the unit that reads best', () => {
    expect(describeBackup('idle', now - 20_000, now)).toBe('Backed up just now');
    expect(describeBackup('idle', now - 5 * 60_000, now)).toBe('Backed up 5 min ago');
    expect(describeBackup('idle', now - 3 * 3_600_000, now)).toBe('Backed up 3 h ago');
    expect(describeBackup('idle', now - 24 * 3_600_000, now)).toBe('Backed up 1 day ago');
    expect(describeBackup('idle', now - 72 * 3_600_000, now)).toBe('Backed up 3 days ago');
  });

  it('does not go negative if the phone clock moved back', () => {
    expect(describeBackup('idle', now + 60_000, now)).toBe('Backed up just now');
  });

  it('speaks the language it is given', () => {
    const fr = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate('fr', key, vars);
    expect(describeBackup('idle', now - 5 * 60_000, now, fr)).toBe('Sauvegardé il y a 5 min');
    expect(describeBackup('idle', now - 72 * 3_600_000, now, fr)).toBe('Sauvegardé il y a 3 jours');
  });
});
