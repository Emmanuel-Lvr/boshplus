import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { useEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';

import { useSessionStore } from '@/store/session';
import { setAuthProvider } from '@/sync/auth';
import { forgetStudentOnThisPhone, startSync } from '@/sync';

import { accountsEnabled, CLERK_PUBLISHABLE_KEY } from './config';
import { consumeWipeAfterSignOut, registerSignOut } from './signout';

/** True once Clerk has worked out whether anyone is signed in. The splash screen waits for it (for a few seconds at most). */
export const useAccountsStatus = create<{ loaded: boolean; setLoaded: (loaded: boolean) => void }>((set) => ({ loaded: !accountsEnabled, setLoaded: (loaded) => set({ loaded }) }));

/**
 * Connects the signed-in account to the rest of the app. It renders nothing. While someone is signed in it keeps the
 * sync running and tells the sync code and the API helper how to get a login token; it mirrors "signed in" into the
 * session store the navigation reads; and after a deliberate log-out it makes the phone forget the student, once the
 * signed-in screens have gone.
 */
export function AuthBridge() {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useAuth();
  const getTokenRef = useRef(getToken);
  const wasSignedIn = useRef(false);

  useEffect(() => {
    getTokenRef.current = getToken;
  });

  useEffect(() => {
    registerSignOut(() => signOut());
    return () => registerSignOut(null);
  }, [signOut]);

  // What the navigation reads, and when the splash screen may go.
  useEffect(() => {
    if (!isLoaded) return;
    useSessionStore.setState({ signedIn: !!isSignedIn });
    useAccountsStatus.getState().setLoaded(true);
    // The student has just been signed out: if they asked the phone to forget them, it does so now that the screens are gone.
    if (wasSignedIn.current && !isSignedIn && consumeWipeAfterSignOut()) forgetStudentOnThisPhone();
    wasSignedIn.current = !!isSignedIn;
  }, [isLoaded, isSignedIn]);

  // While signed in: sync, and let API calls carry the login token.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) {
      setAuthProvider(null);
      return;
    }
    setAuthProvider({ userId: () => userId, getToken: () => getTokenRef.current() });
    const stop = startSync();
    return () => {
      stop();
      setAuthProvider(null);
    };
  }, [isLoaded, isSignedIn, userId]);

  return null;
}

/** Wraps the app in Clerk when accounts are switched on; otherwise just renders the app. */
export function AccountsRoot({ children }: { children: ReactNode }) {
  if (!accountsEnabled) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      <AuthBridge />
      {children}
    </ClerkProvider>
  );
}
