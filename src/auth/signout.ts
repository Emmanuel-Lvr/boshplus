/**
 * Signing out, in the right order. The student's data must leave the phone only AFTER the app has left the signed-in
 * screens (they read the profile, and would crash if it vanished underneath them), and only when the student chose to
 * log out or delete the account: if a login simply expires, their unsaved progress stays on the phone and is merged
 * when they sign back in.
 *
 * The sign-in provider registers how to sign out here (see AccountsRoot); the Profile screen calls `signOutStudent`.
 */

import { stopPushForThisPhone } from '@/push';

let signOutFn: (() => Promise<void>) | null = null;
let wipeAfterSignOut = false;

export function registerSignOut(fn: (() => Promise<void>) | null): void {
  signOutFn = fn;
}

/** Called by the provider when the account has been signed out: true once, when the student asked for the phone to forget them. */
export function consumeWipeAfterSignOut(): boolean {
  const wipe = wipeAfterSignOut;
  wipeAfterSignOut = false;
  return wipe;
}

/** Signs the student out. With `wipe`, this phone also forgets their data as soon as the sign-out has taken effect. */
export async function signOutStudent({ wipe }: { wipe: boolean }): Promise<void> {
  if (!signOutFn) throw new Error('Accounts are not set up.');
  wipeAfterSignOut = wipe;
  // This phone stops getting the student's alerts while they can still prove who they are (best effort; it never blocks signing out).
  await Promise.race([stopPushForThisPhone(), new Promise<void>((done) => setTimeout(done, 3000))]).catch(() => undefined);
  try {
    await signOutFn();
  } catch (error) {
    wipeAfterSignOut = false;
    throw error;
  }
}
