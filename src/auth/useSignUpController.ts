import { useAuth, useSignUp, useUser } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { useSessionStore } from '@/store/session';

import { accountsEnabled } from './config';
import { finishSignUp } from './finish';
import { resendSignUpCode, startSignUp, verifySignUp, type FlowResult } from './flows';

/**
 * What the sign-up screen does when the student presses its buttons. Two versions behind one shape: with a Clerk key the
 * account is really created (and its email confirmed with a code); without one the app keeps its old placeholder, so a
 * fresh checkout still runs. Which one is used never changes while the app runs, so the hooks inside are always the same.
 */
export interface SignUpController {
  step: 'form' | 'code';
  busy: boolean;
  error: string | null;
  /** Where the confirmation code was sent. */
  codeEmail: string;
  /** Set when an account is already signed in on this phone but its setup was never finished: the form only needs a name. */
  signedInEmail: string | null;
  /** The first name the signed-in account already has (from Google or Apple), to fill in the name field. */
  signedInName: string | null;
  /** How the signed-in account signs in, when it was made with Google or Apple (for the "Signed in with" card). */
  signedInVia: 'google' | 'apple' | null;
  submit: (input: { name: string; email: string; password: string }) => void;
  verify: (code: string) => void;
  resend: () => void;
  backToForm: () => void;
}

/** Signed up: the "You’re in" moment (the player card saved, the setup XP paid), then the app. */
export const youreIn = (xp: number) => ({ pathname: '/you-are-in' as const, params: { xp: String(xp) } });

/** Without accounts: fill in the form and you are in. */
export function useDeviceSignUp(): SignUpController {
  const router = useRouter();
  return {
    step: 'form',
    busy: false,
    error: null,
    codeEmail: '',
    signedInEmail: null,
    signedInName: null,
    signedInVia: null,
    submit: ({ name, email }) => {
      const xp = finishSignUp({ name, email });
      useSessionStore.getState().signIn();
      router.replace(youreIn(xp));
    },
    verify: () => {},
    resend: () => {},
    backToForm: () => {},
  };
}

export function useAccountSignUp(): SignUpController {
  const router = useRouter();
  const { signUp } = useSignUp();
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeEmail, setCodeEmail] = useState('');
  const who = useRef({ name: '', email: '' });

  /** Runs one step against Clerk: shows the wait, and either the problem or what comes next. */
  const act = async <Next extends string>(job: Promise<FlowResult<Next>>, onOk: (next: Next) => void) => {
    setBusy(true);
    setError(null);
    const result = await job;
    setBusy(false);
    if (result.ok) onOk(result.next);
    else setError(result.message);
  };

  // The account exists and is signed in: only the profile is left to save, then in we go.
  const complete = () => {
    const xp = finishSignUp(who.current);
    useSessionStore.getState().signIn();
    router.replace(youreIn(xp));
  };

  const signedInEmail = isSignedIn ? (user?.primaryEmailAddress?.emailAddress ?? '') : null;
  const signedInName = isSignedIn ? (user?.firstName?.trim() ?? '') : null;
  const provider = isSignedIn ? String(user?.externalAccounts?.[0]?.provider ?? '') : '';
  const signedInVia = provider.includes('google') ? 'google' : provider.includes('apple') ? 'apple' : null;

  return {
    step,
    busy,
    error,
    codeEmail,
    signedInEmail,
    signedInName,
    signedInVia,
    submit: ({ name, email, password }) => {
      if (busy) return;
      if (isSignedIn) {
        who.current = { name, email: signedInEmail ?? email };
        complete();
        return;
      }
      who.current = { name, email };
      void act(startSignUp(signUp, { email, password }), (next) => {
        if (next === 'done') return complete();
        setCodeEmail(email.trim().toLowerCase());
        setStep('code');
      });
    },
    verify: (code) => {
      if (!busy) void act(verifySignUp(signUp, code), complete);
    },
    resend: () => {
      if (!busy) void act(resendSignUpCode(signUp), () => {});
    },
    backToForm: () => {
      setError(null);
      setStep('form');
    },
  };
}

export const useSignUpController: () => SignUpController = accountsEnabled ? useAccountSignUp : useDeviceSignUp;
