import { useSSO } from '@clerk/expo';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { accountsEnabled } from './config';
import { friendlyAuthError } from './errors';

/**
 * "Continue with Google" and "Continue with Apple". Both run Clerk's browser sign-in (useSSO): the phone's secure browser
 * sheet opens the provider's page and hands the result back to the app, so no extra native module is needed and it works
 * on a build signed with a free Apple ID (which cannot use Apple's native Sign in with Apple capability).
 *
 * The same button signs in an existing account or creates a new one. The screen decides what happens next from the
 * outcome: an existing account restores its saved progress; a new one still finishes setup (name and terms) on sign-up.
 */

// Closes the browser sheet if the app is reopened by the sign-in redirect (needed on the web, harmless elsewhere).
WebBrowser.maybeCompleteAuthSession();

export type SocialProvider = 'google' | 'apple';
export type SocialOutcome = 'new' | 'existing';

export interface SocialSignIn {
  /** False when the app has no accounts (no Clerk key) or runs on the web: the buttons are not shown. */
  available: boolean;
  /** The provider whose sign-in is under way, if any. */
  busy: SocialProvider | null;
  error: string | null;
  start: (provider: SocialProvider) => void;
}

const STRATEGY = { google: 'oauth_google', apple: 'oauth_apple' } as const;
const NAME = { google: 'Google', apple: 'Apple' } as const;

function useNoSocialSignIn(): SocialSignIn {
  return { available: false, busy: null, error: null, start: () => {} };
}

function useClerkSocialSignIn(onSignedIn: (outcome: SocialOutcome) => void): SocialSignIn {
  const { startSSOFlow } = useSSO();
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Android opens the browser sheet faster when it is warmed up while the screen is showing.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);

  const start = (provider: SocialProvider) => {
    if (busy) return;
    setBusy(provider);
    setError(null);
    void (async () => {
      try {
        const { createdSessionId, setActive, signUp, authSessionResult } = await startSSOFlow({ strategy: STRATEGY[provider] });
        if (createdSessionId && setActive) {
          // A new account is made by "transferring" the provider's sign-in into a sign-up; an existing one just signs in.
          const outcome: SocialOutcome = signUp?.createdSessionId === createdSessionId ? 'new' : 'existing';
          await setActive({ session: createdSessionId });
          onSignedIn(outcome);
          return;
        }
        // Closed the sheet or pressed Cancel: nothing to say.
        if (!authSessionResult || authSessionResult.type !== 'success') return;
        // Signed in with the provider, but the account still needs something Clerk asks for (for example a password).
        setError(`We couldn't finish signing in with ${NAME[provider]}. Please use your email address instead.`);
      } catch (e) {
        setError(friendlyAuthError(e, 'sign-in'));
      } finally {
        setBusy(null);
      }
    })();
  };

  return { available: true, busy, error, start };
}

export const useSocialSignIn: (onSignedIn: (outcome: SocialOutcome) => void) => SocialSignIn =
  accountsEnabled && Platform.OS !== 'web' ? useClerkSocialSignIn : useNoSocialSignIn;
