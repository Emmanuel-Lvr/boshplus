import { useSessionStore } from '@/store/session';

import { accountsEnabled } from './config';
import { signOutStudent } from './signout';

/**
 * "Sign in again", for when the server no longer accepts the student's login. Signs out WITHOUT wiping: their progress
 * stays on the phone and is merged when they log back in. The app then leaves the signed-in screens and opens Log In.
 */
export async function signInAgain(): Promise<void> {
  useSessionStore.setState({ logInNext: true });
  try {
    if (accountsEnabled) await signOutStudent({ wipe: false });
    else useSessionStore.getState().signOut();
  } catch (error) {
    useSessionStore.setState({ logInNext: false });
    throw error;
  }
}

/** True when a failed call means the login has expired, so signing in again (not retrying) is what helps. */
export const isLoginExpired = (error: { status: number } | null | undefined): boolean => error?.status === 401;
