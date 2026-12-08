import { errorCode, friendlyAuthError, GENERAL_ERROR, isNetworkError, type AuthContext } from './errors';

/**
 * The steps of signing up, logging in and resetting a password, as plain functions over a small description of what
 * Clerk's sign-up and sign-in objects can do. They hold the decisions (what happens after each answer from Clerk, what
 * the student is told), so those can be tested without Clerk; the screens only call them and show the result.
 * (src/auth/clerk-types.check.ts makes the compiler confirm Clerk's real objects fit these descriptions.)
 */

export interface ClerkErrorLike {
  code?: string;
  longMessage?: string;
  message?: string;
  /** A failed request: the specific reasons (the outer `code` is then only "api_response_error"). */
  errors?: { code?: string; longMessage?: string; message?: string }[];
}
type Outcome = Promise<{ error: ClerkErrorLike | null }>;
/** Clerk finishes by "navigating"; the app does its own navigation, so this does nothing. */
type Finalize = (params?: { navigate?: () => void | Promise<void> }) => Outcome;
const stay = async () => {};

export interface SignUpLike {
  status: string | null;
  password(params: { emailAddress: string; password: string }): Outcome;
  verifications: { sendEmailCode(): Outcome; verifyEmailCode(params: { code: string }): Outcome };
  finalize: Finalize;
}

export interface SignInLike {
  status: string | null;
  create(params: { identifier: string }): Outcome;
  password(params: { emailAddress: string; password: string }): Outcome;
  mfa: { sendEmailCode(): Outcome; verifyEmailCode(params: { code: string }): Outcome };
  resetPasswordEmailCode: { sendCode(): Outcome; verifyCode(params: { code: string }): Outcome; submitPassword(params: { password: string }): Outcome };
  finalize: Finalize;
}

/** `next`: what the screen shows now. 'done' means the student is signed in. */
export type FlowResult<Next extends string = 'done'> = { ok: true; next: Next } | { ok: false; message: string; code?: string };

/* ------------------------------------------------------------------ what the student is told */

const UNSUPPORTED = "This account needs an extra security step that the app can’t do yet. Please contact support.";

/**
 * A failure for the screen to show. The wording comes from errors.ts, which keeps every failed log-in sounding the same
 * so nobody can use the messages to find out which emails have an account.
 */
const fail = (error: unknown, context: AuthContext): { ok: false; message: string; code?: string } => {
  logForDeveloper(context, error);
  return { ok: false, message: friendlyAuthError(error, context), code: errorCode(error) ?? undefined };
};

/** While developing, the real reason Clerk gave is printed in the terminal; the student only ever sees the friendly sentence. Never in a release build or in tests. */
function logForDeveloper(context: AuthContext, error: unknown): void {
  if (!__DEV__ || process.env.NODE_ENV === 'test') return;
  const e = error as ClerkErrorLike | null;
  console.warn(`[auth] ${context} failed: code=${errorCode(error) ?? 'none'} message=${e?.errors?.[0]?.longMessage ?? e?.longMessage ?? e?.message ?? String(error)}`);
}

const unsupported = (): { ok: false; message: string; code: string } => ({ ok: false, message: UNSUPPORTED, code: 'unsupported' });

/** Wraps a call so that an exception (no network, a bug in a library) becomes a failure the screen can show. */
async function guarded<T>(context: AuthContext, run: () => Promise<FlowResult<T & string>>): Promise<FlowResult<T & string>> {
  try {
    return await run();
  } catch (error) {
    logForDeveloper(context, error);
    return { ok: false, message: friendlyAuthError({ code: 'network_error' }, context), code: 'network_error' };
  }
}

/* ------------------------------------------------------------------ sign up */

/** Creates the account and sends the email code. 'done' only when the instance does not ask for email verification. */
export function startSignUp(signUp: SignUpLike, input: { email: string; password: string }): Promise<FlowResult<'verify' | 'done'>> {
  return guarded<'verify' | 'done'>('sign-up', async () => {
    const created = await signUp.password({ emailAddress: input.email.trim().toLowerCase(), password: input.password });
    if (created.error) return fail(created.error, 'sign-up');
    if (signUp.status === 'complete') return finish(signUp, 'sign-up');
    const sent = await signUp.verifications.sendEmailCode();
    return sent.error ? fail(sent.error, 'sign-up') : { ok: true, next: 'verify' };
  });
}

export function resendSignUpCode(signUp: SignUpLike): Promise<FlowResult<'verify'>> {
  return guarded<'verify'>('code', async () => {
    const sent = await signUp.verifications.sendEmailCode();
    return sent.error ? fail(sent.error, 'code') : { ok: true, next: 'verify' };
  });
}

export function verifySignUp(signUp: SignUpLike, code: string): Promise<FlowResult<'done'>> {
  return guarded<'done'>('code', async () => {
    const verified = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (verified.error) return fail(verified.error, 'code');
    // Anything still missing (a phone number, say) is something this app does not collect.
    return signUp.status === 'complete' ? finish(signUp, 'code') : unsupported();
  });
}

/* ------------------------------------------------------------------ log in */

/** Checks the password. 'verify' means Clerk wants a code sent by email first (a new phone), and it has been sent. */
export function startSignIn(signIn: SignInLike, input: { email: string; password: string }): Promise<FlowResult<'verify' | 'done'>> {
  return guarded<'verify' | 'done'>('sign-in', async () => {
    const attempt = await signIn.password({ emailAddress: input.email.trim().toLowerCase(), password: input.password });
    if (attempt.error) return fail(attempt.error, 'sign-in');
    if (signIn.status === 'complete') return finish(signIn, 'sign-in');
    if (signIn.status === 'needs_client_trust') {
      const sent = await signIn.mfa.sendEmailCode();
      return sent.error ? fail(sent.error, 'sign-in') : { ok: true, next: 'verify' };
    }
    return unsupported();
  });
}

export function resendSignInCode(signIn: SignInLike): Promise<FlowResult<'verify'>> {
  return guarded<'verify'>('code', async () => {
    const sent = await signIn.mfa.sendEmailCode();
    return sent.error ? fail(sent.error, 'code') : { ok: true, next: 'verify' };
  });
}

export function verifySignIn(signIn: SignInLike, code: string): Promise<FlowResult<'done'>> {
  return guarded<'done'>('code', async () => {
    const verified = await signIn.mfa.verifyEmailCode({ code: code.trim() });
    if (verified.error) return fail(verified.error, 'code');
    return signIn.status === 'complete' ? finish(signIn, 'code') : unsupported();
  });
}

/* ------------------------------------------------------------------ forgotten password */

/**
 * Sends a reset code to the account's email address. An email with no account looks exactly like one with an account
 * (the screen says "if there is an account, we sent a code"), so this cannot be used to find out who has one.
 */
export function startPasswordReset(signIn: SignInLike, email: string): Promise<FlowResult<'code'>> {
  return guarded<'code'>('sign-in', async () => {
    const created = await signIn.create({ identifier: email.trim().toLowerCase() });
    if (created.error) return errorCode(created.error) === 'form_identifier_not_found' ? { ok: true, next: 'code' } : fail(created.error, 'sign-in');
    const sent = await signIn.resetPasswordEmailCode.sendCode();
    return sent.error ? fail(sent.error, 'sign-in') : { ok: true, next: 'code' };
  });
}

/** Only these failures are the same for every email. Anything else could differ between an account and no account. */
const isHonest = (error: ClerkErrorLike) => isNetworkError(error) || ['too_many_requests', 'rate_limit_exceeded'].includes(errorCode(error) ?? '');

export function resendResetCode(signIn: SignInLike): Promise<FlowResult<'code'>> {
  return guarded<'code'>('code', async () => {
    const sent = await signIn.resetPasswordEmailCode.sendCode();
    // For an email with no account there is nothing to resend; the screen says "if there is an account", so say nothing more.
    return sent.error && isHonest(sent.error) ? fail(sent.error, 'code') : { ok: true, next: 'code' };
  });
}

export function verifyResetCode(signIn: SignInLike, code: string): Promise<FlowResult<'newPassword'>> {
  return guarded<'newPassword'>('code', async () => {
    const verified = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (verified.error) {
      // With no account behind the email Clerk fails in ways it does not for a wrong code: show the same message for both.
      const failure = fail(verified.error, 'code');
      return failure.message === GENERAL_ERROR ? { ...failure, message: friendlyAuthError({ code: 'form_code_incorrect' }, 'code') } : failure;
    }
    return signIn.status === 'needs_new_password' ? { ok: true, next: 'newPassword' } : unsupported();
  });
}

export function submitNewPassword(signIn: SignInLike, password: string): Promise<FlowResult<'done'>> {
  return guarded<'done'>('sign-up', async () => {
    const saved = await signIn.resetPasswordEmailCode.submitPassword({ password });
    if (saved.error) return fail(saved.error, 'sign-up');
    return signIn.status === 'complete' ? finish(signIn, 'sign-up') : unsupported();
  });
}

/* ------------------------------------------------------------------ shared */

async function finish(resource: { finalize: Finalize }, context: AuthContext): Promise<FlowResult<'done'>> {
  const done = await resource.finalize({ navigate: stay });
  return done.error ? fail(done.error, context) : { ok: true, next: 'done' };
}
