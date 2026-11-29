import { useAuth, useSignIn } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useUserStore } from '@/store/user';
import { syncNow, waitForSync } from '@/sync';

import { accountsEnabled } from './config';
import { resendResetCode, resendSignInCode, startPasswordReset, startSignIn, submitNewPassword, verifyResetCode, verifySignIn, type FlowResult } from './flows';

/**
 * What the log-in screen does when the student presses its buttons. Like the sign-up controller there are two versions
 * behind one shape: the real one (Clerk) and the placeholder that runs when the app has no Clerk key.
 */
export type LogInStep = 'form' | 'code' | 'resetEmail' | 'resetCode' | 'newPassword' | 'restoring';

export interface LogInController {
  step: LogInStep;
  busy: boolean;
  error: string | null;
  /** The address a code was sent to (log-in on a new phone, or a password reset). */
  email: string;
  /** In 'restoring': the account could not be reached, so the student's saved progress did not arrive. */
  restoreFailed: boolean;
  logIn: (email: string, password: string) => void;
  verifyCode: (code: string) => void;
  resendCode: () => void;
  forgotPassword: () => void;
  sendResetCode: (email: string) => void;
  verifyReset: (code: string) => void;
  resendReset: () => void;
  saveNewPassword: (password: string) => void;
  back: () => void;
  retryRestore: () => void;
}

const nothing = () => {};

/** Without accounts: only the account saved on this phone can "log in", and the password is not checked. */
export function useDeviceLogIn(): LogInController {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    step: 'form',
    busy,
    error,
    email: '',
    restoreFailed: false,
    logIn: (email) => {
      if (busy) return;
      const saved = useUserStore.getState().email;
      if (!saved || saved !== email.trim().toLowerCase()) {
        setError("We couldn’t find an account for that email on this device. Check the address or create a new account.");
        return;
      }
      setError(null);
      setBusy(true);
      timer.current = setTimeout(() => {
        useSessionStore.getState().signIn();
        router.replace('/(tabs)');
      }, 900);
    },
    verifyCode: nothing,
    resendCode: nothing,
    forgotPassword: () => setError('Password reset needs an account. Create one to use it.'),
    sendResetCode: nothing,
    verifyReset: nothing,
    resendReset: nothing,
    saveNewPassword: nothing,
    back: () => setError(null),
    retryRestore: nothing,
  };
}

export function useAccountLogIn(): LogInController {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { isSignedIn } = useAuth();
  const [step, setStep] = useState<LogInStep>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The router object may be a new one on every render; the wait below must not restart each time.
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  });

  const act = async <Next extends string>(job: Promise<FlowResult<Next>>, onOk: (next: Next) => void) => {
    setBusy(true);
    setError(null);
    const result = await job;
    setBusy(false);
    if (result.ok) onOk(result.next);
    else setError(result.message);
  };

  // Signed in: wait for the student's saved progress to arrive from the account. Once it has, the app moves on by
  // itself (it needs a signed-in student AND a profile). An account that has no profile yet finishes setting up instead.
  useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    syncNow();
    void waitForSync().then((result) => {
      if (cancelled) return;
      if (result !== 'synced') setRestoreFailed(true);
      else if (!useAcademicStore.getState().profile) routerRef.current.replace('/(auth)/journey');
    });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, attempt]);

  return {
    step: isSignedIn ? 'restoring' : step,
    busy,
    error,
    email,
    restoreFailed,
    logIn: (address, password) => {
      if (busy) return;
      setEmail(address.trim().toLowerCase());
      void act(startSignIn(signIn, { email: address, password }), (next) => {
        if (next === 'verify') setStep('code');
      });
    },
    verifyCode: (code) => {
      if (!busy) void act(verifySignIn(signIn, code), nothing);
    },
    resendCode: () => {
      if (!busy) void act(resendSignInCode(signIn), nothing);
    },
    forgotPassword: () => {
      setError(null);
      setStep('resetEmail');
    },
    sendResetCode: (address) => {
      if (busy) return;
      setEmail(address.trim().toLowerCase());
      void act(startPasswordReset(signIn, address), () => setStep('resetCode'));
    },
    verifyReset: (code) => {
      if (!busy) void act(verifyResetCode(signIn, code), () => setStep('newPassword'));
    },
    resendReset: () => {
      if (!busy) void act(resendResetCode(signIn), nothing);
    },
    saveNewPassword: (password) => {
      if (!busy) void act(submitNewPassword(signIn, password), nothing);
    },
    back: () => {
      setError(null);
      setStep('form');
    },
    retryRestore: () => {
      setRestoreFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}

export const useLogInController: () => LogInController = accountsEnabled ? useAccountLogIn : useDeviceLogIn;
