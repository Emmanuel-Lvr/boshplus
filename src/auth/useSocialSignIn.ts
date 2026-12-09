import { useSSO } from '@clerk/expo';
import { useSignInWithGoogle } from '@clerk/expo/google';
import { requireOptionalNativeModule } from 'expo';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { accountsEnabled, GOOGLE_WEB_CLIENT_ID } from './config';
import { errorCode, friendlyAuthError } from './errors';

/**
 * "Continue with Google" and "Continue with Apple". Both run Clerk's browser sign-in (useSSO): the phone's secure browser
 * sheet opens the provider's page and hands the result back to the app, so no extra native module is needed and it works
 * on a build signed with a free Apple ID (which cannot use Apple's native Sign in with Apple capability).
 *
 * On an Android build that has Clerk's Google module and a Google client ID, "Continue with Google" uses the phone's own
 * account picker instead (a sheet over the app, one request to Clerk): much faster than the browser, which loads several
 * pages from Clerk and Google. If that picker cannot be used on the phone, the browser sign-in runs as before. Expo Go has
 * no such module, so there it is always the browser.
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

/** Native Google sign-in: only on Android, only in a build that includes the module, and only once the client ID is set. */
export const nativeGoogleAvailable = (): boolean =>
  Platform.OS === 'android' && !!GOOGLE_WEB_CLIENT_ID && requireOptionalNativeModule('ClerkGoogleSignIn') !== null;

/**
 * The account picker could not be used here (no Google account or Play services on the phone, or the Google client set up
 * wrongly): the browser sign-in is tried instead. Anything else (no connection, an account Clerk refuses) is shown.
 */
const PICKER_UNUSABLE = ['NO_SAVED_CREDENTIAL_FOUND', 'NOT_CONFIGURED', 'GOOGLE_SIGN_IN_ERROR', 'E_ACTIVITY_UNAVAILABLE', 'google_one_tap_token_invalid'];

type SessionResult = {
  createdSessionId: string | null;
  setActive?: ((params: { session: string }) => Promise<void>) | null;
  signUp?: { createdSessionId: string | null } | null;
};

function useNoSocialSignIn(): SocialSignIn {
  return { available: false, busy: null, error: null, start: () => {} };
}

function useClerkSocialSignIn(onSignedIn: (outcome: SocialOutcome) => void): SocialSignIn {
  const { startSSOFlow } = useSSO();
  const { startGoogleAuthenticationFlow } = useSignInWithGoogle();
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
    // A new account is made by "transferring" the provider's sign-in into a sign-up; an existing one just signs in.
    const finish = async ({ createdSessionId, setActive, signUp }: SessionResult): Promise<boolean> => {
      if (!createdSessionId || !setActive) return false;
      const outcome: SocialOutcome = signUp?.createdSessionId === createdSessionId ? 'new' : 'existing';
      await setActive({ session: createdSessionId });
      onSignedIn(outcome);
      return true;
    };
    void (async () => {
      try {
        if (provider === 'google' && nativeGoogleAvailable()) {
          try {
            // Closing the picker comes back without a session: nothing to say, and no browser either.
            await finish(await startGoogleAuthenticationFlow());
            return;
          } catch (e) {
            if (!PICKER_UNUSABLE.includes(errorCode(e) ?? '')) throw e;
            if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn(`[auth] Google account picker unusable (${errorCode(e)}), using the browser instead`);
          }
        }
        const result = await startSSOFlow({ strategy: STRATEGY[provider] });
        if (await finish(result)) return;
        const { authSessionResult } = result;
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
