import { describe, expect, it, jest } from '@jest/globals';

import { errorCode, friendlyAuthError } from '@/auth/errors';

import { resendResetCode, resendSignInCode, resendSignUpCode, startPasswordReset, startSignIn, startSignUp, submitNewPassword, verifyResetCode, verifySignIn, verifySignUp, type ClerkErrorLike, type SignInLike, type SignUpLike } from '@/auth/flows';

const OK = { error: null };
const err = (code: string, longMessage?: string): { error: ClerkErrorLike } => ({ error: { code, message: `raw ${code}`, longMessage } });

/** A stand-in for Clerk's sign-up object whose answers are scripted, and which records what it was asked. */
function fakeSignUp(over: { password?: unknown; send?: unknown; verify?: unknown; finalize?: unknown; statusAfterPassword?: string; statusAfterVerify?: string } = {}) {
  const calls: string[] = [];
  const state = { status: 'missing_requirements' as string | null };
  const signUp: SignUpLike = {
    get status() {
      return state.status;
    },
    password: jest.fn(async (p: { emailAddress: string; password: string }) => {
      calls.push(`password:${p.emailAddress}:${p.password}`);
      state.status = over.statusAfterPassword ?? 'missing_requirements';
      return (over.password ?? OK) as never;
    }),
    verifications: {
      sendEmailCode: jest.fn(async () => (calls.push('send'), (over.send ?? OK) as never)),
      verifyEmailCode: jest.fn(async (p: { code: string }) => {
        calls.push(`verify:${p.code}`);
        state.status = over.statusAfterVerify ?? 'complete';
        return (over.verify ?? OK) as never;
      }),
    },
    finalize: jest.fn(async (p?: { navigate?: unknown }) => (calls.push(`finalize:${typeof p?.navigate}`), (over.finalize ?? OK) as never)),
  };
  return { signUp, calls };
}

function fakeSignIn(over: { password?: unknown; status?: string; sendMfa?: unknown; verifyMfa?: unknown; statusAfterMfa?: string; create?: unknown; sendReset?: unknown; verifyReset?: unknown; statusAfterReset?: string; submit?: unknown; finalize?: unknown } = {}) {
  const calls: string[] = [];
  const state = { status: 'needs_first_factor' as string | null };
  const signIn: SignInLike = {
    get status() {
      return state.status;
    },
    create: jest.fn(async (p: { identifier: string }) => (calls.push(`create:${p.identifier}`), (over.create ?? OK) as never)),
    password: jest.fn(async (p: { emailAddress: string }) => {
      calls.push(`password:${p.emailAddress}`);
      state.status = over.status ?? 'complete';
      return (over.password ?? OK) as never;
    }),
    mfa: {
      sendEmailCode: jest.fn(async () => (calls.push('mfa-send'), (over.sendMfa ?? OK) as never)),
      verifyEmailCode: jest.fn(async (p: { code: string }) => {
        calls.push(`mfa-verify:${p.code}`);
        state.status = over.statusAfterMfa ?? 'complete';
        return (over.verifyMfa ?? OK) as never;
      }),
    },
    resetPasswordEmailCode: {
      sendCode: jest.fn(async () => (calls.push('reset-send'), (over.sendReset ?? OK) as never)),
      verifyCode: jest.fn(async (p: { code: string }) => {
        calls.push(`reset-verify:${p.code}`);
        state.status = over.statusAfterReset ?? 'needs_new_password';
        return (over.verifyReset ?? OK) as never;
      }),
      submitPassword: jest.fn(async () => {
        calls.push('reset-submit');
        state.status = 'complete';
        return (over.submit ?? OK) as never;
      }),
    },
    finalize: jest.fn(async (p?: { navigate?: unknown }) => (calls.push(`finalize:${typeof p?.navigate}`), (over.finalize ?? OK) as never)),
  };
  return { signIn, calls };
}

describe('sign up', () => {
  it('creates the account, then sends the email code, and asks the student for it', async () => {
    const { signUp, calls } = fakeSignUp();
    expect(await startSignUp(signUp, { email: '  Amina@Example.com ', password: 'a-long-password' })).toEqual({ ok: true, next: 'verify' });
    expect(calls).toEqual(['password:amina@example.com:a-long-password', 'send']);
  });

  it('signs straight in when the instance does not ask for email verification', async () => {
    const { signUp, calls } = fakeSignUp({ statusAfterPassword: 'complete' });
    expect(await startSignUp(signUp, { email: 'a@example.com', password: 'a-long-password' })).toEqual({ ok: true, next: 'done' });
    expect(calls).toEqual(['password:a@example.com:a-long-password', 'finalize:function']);
  });

  it('stops with a kind message when the email is taken or the password is rejected, and sends no code', async () => {
    for (const [code, expected] of [['form_identifier_exists', /already has an account/], ['form_password_pwned', /data leak/], ['form_password_length_too_short', /at least 8/]] as const) {
      const { signUp, calls } = fakeSignUp({ password: err(code) });
      const result = await startSignUp(signUp, { email: 'a@example.com', password: 'x' });
      expect(result).toMatchObject({ ok: false, code });
      expect((result as { message: string }).message).toMatch(expected);
      expect(calls.some((c) => c === 'send')).toBe(false);
    }
  });

  it('reports a code that could not be sent', async () => {
    const { signUp } = fakeSignUp({ send: err('too_many_requests') });
    expect(await startSignUp(signUp, { email: 'a@example.com', password: 'a-long-password' })).toMatchObject({ ok: false, message: expect.stringMatching(/Too many tries/) });
  });

  it('verifies the code (trimmed) and then signs in, telling Clerk not to navigate', async () => {
    const { signUp, calls } = fakeSignUp();
    expect(await verifySignUp(signUp, ' 424242 ')).toEqual({ ok: true, next: 'done' });
    expect(calls).toEqual(['verify:424242', 'finalize:function']);
  });

  it('tells the student when the code is wrong or has expired, and does not sign in', async () => {
    const wrong = fakeSignUp({ verify: err('form_code_incorrect') });
    expect(await verifySignUp(wrong.signUp, '000000')).toMatchObject({ ok: false, message: expect.stringMatching(/isn't right/) });
    expect(wrong.calls).not.toContain('finalize:function');
    expect(await verifySignUp(fakeSignUp({ verify: err('verification_expired') }).signUp, '1')).toMatchObject({ message: expect.stringMatching(/expired/) });
  });

  it('does not pretend to finish when Clerk still needs something this app cannot collect', async () => {
    const { signUp, calls } = fakeSignUp({ statusAfterVerify: 'missing_requirements' });
    expect(await verifySignUp(signUp, '424242')).toMatchObject({ ok: false, code: 'unsupported' });
    expect(calls).not.toContain('finalize:function');
  });

  it('can send the code again', async () => {
    const { signUp, calls } = fakeSignUp();
    expect(await resendSignUpCode(signUp)).toEqual({ ok: true, next: 'verify' });
    expect(calls).toEqual(['send']);
  });
});

describe('log in', () => {
  it('signs in when the password is right', async () => {
    const { signIn, calls } = fakeSignIn();
    expect(await startSignIn(signIn, { email: ' Amina@Example.com', password: 'secret123' })).toEqual({ ok: true, next: 'done' });
    expect(calls).toEqual(['password:amina@example.com', 'finalize:function']);
  });

  it('sends a code first on a phone Clerk does not know yet, and signs in once it is entered', async () => {
    const { signIn, calls } = fakeSignIn({ status: 'needs_client_trust' });
    expect(await startSignIn(signIn, { email: 'a@example.com', password: 'secret123' })).toEqual({ ok: true, next: 'verify' });
    expect(calls).toEqual(['password:a@example.com', 'mfa-send']);
    expect(await verifySignIn(signIn, '424242')).toEqual({ ok: true, next: 'done' });
    expect(calls.slice(2)).toEqual(['mfa-verify:424242', 'finalize:function']);
    expect(await resendSignInCode(signIn)).toEqual({ ok: true, next: 'verify' });
  });

  it('says the same thing for a wrong password and for an email with no account, so nobody can find out who has one', async () => {
    const messages: string[] = [];
    for (const code of ['form_password_incorrect', 'form_identifier_not_found']) {
      const { signIn, calls } = fakeSignIn({ password: err(code) });
      const result = await startSignIn(signIn, { email: 'a@example.com', password: 'x' });
      expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/don't match/) });
      messages.push((result as { message: string }).message);
      expect(calls).not.toContain('finalize:function');
    }
    expect(messages[0]).toBe(messages[1]);
  });

  it('says to slow down after too many tries', async () => {
    expect(await startSignIn(fakeSignIn({ password: err('too_many_requests') }).signIn, { email: 'a@example.com', password: 'x' })).toMatchObject({ message: expect.stringMatching(/Too many tries/) });
  });

  it('refuses, kindly, an account that needs a second factor the app cannot do', async () => {
    for (const status of ['needs_second_factor', 'needs_new_password', 'needs_identifier']) {
      expect(await startSignIn(fakeSignIn({ status }).signIn, { email: 'a@example.com', password: 'secret123' })).toMatchObject({ ok: false, code: 'unsupported' });
    }
  });

  it('does not sign in when the device code is wrong', async () => {
    const { signIn, calls } = fakeSignIn({ status: 'needs_client_trust', verifyMfa: err('form_code_incorrect') });
    await startSignIn(signIn, { email: 'a@example.com', password: 'secret123' });
    expect(await verifySignIn(signIn, '111111')).toMatchObject({ ok: false });
    expect(calls).not.toContain('finalize:function');
  });
});

describe('forgotten password', () => {
  it('sends a reset code, checks it, sets the new password and signs in', async () => {
    const { signIn, calls } = fakeSignIn();
    expect(await startPasswordReset(signIn, ' Amina@Example.com ')).toEqual({ ok: true, next: 'code' });
    expect(await verifyResetCode(signIn, '424242')).toEqual({ ok: true, next: 'newPassword' });
    expect(await submitNewPassword(signIn, 'brand-new-pass')).toEqual({ ok: true, next: 'done' });
    expect(calls).toEqual(['create:amina@example.com', 'reset-send', 'reset-verify:424242', 'reset-submit', 'finalize:function']);
    expect(await resendResetCode(signIn)).toEqual({ ok: true, next: 'code' });
  });

  it('looks exactly the same for an email with no account, so a reset cannot be used to find out who has one', async () => {
    const known = fakeSignIn();
    const unknown = fakeSignIn({ create: err('form_identifier_not_found') });
    expect(await startPasswordReset(known.signIn, 'a@example.com')).toEqual(await startPasswordReset(unknown.signIn, 'nobody@example.com'));
    expect(unknown.calls).toEqual(['create:nobody@example.com']); // and nothing was sent
  });

  it('gives a wrong code and the failure an unknown email would produce the very same message', async () => {
    const wrong = await verifyResetCode(fakeSignIn({ verifyReset: err('form_code_incorrect') }).signIn, '000000');
    const noAccount = await verifyResetCode(fakeSignIn({ verifyReset: err('resource_not_found') }).signIn, '000000');
    expect(wrong).toMatchObject({ ok: false, message: expect.stringMatching(/isn't right/) });
    expect((noAccount as { message: string }).message).toBe((wrong as { message: string }).message);
  });

  it('still tells the truth about a lost connection or too many tries at the code step', async () => {
    expect(await verifyResetCode(fakeSignIn({ verifyReset: err('network_error') }).signIn, '1')).toMatchObject({ message: expect.stringMatching(/internet connection/) });
  });

  it('does not say a new code failed to send for an email with no account, but does for a rate limit or no connection', async () => {
    expect(await resendResetCode(fakeSignIn({ sendReset: err('resource_not_found') }).signIn)).toEqual({ ok: true, next: 'code' });
    expect(await resendResetCode(fakeSignIn({ sendReset: err('too_many_requests') }).signIn)).toMatchObject({ ok: false, message: expect.stringMatching(/Too many tries/) });
    expect(await resendResetCode(fakeSignIn({ sendReset: err('network_error') }).signIn)).toMatchObject({ ok: false });
  });

  it('stops at each other step that fails, with a message', async () => {
    expect(await startPasswordReset(fakeSignIn({ create: err('too_many_requests') }).signIn, 'x@example.com')).toMatchObject({ ok: false, message: expect.stringMatching(/Too many tries/) });
    expect(await verifyResetCode(fakeSignIn({ verifyReset: err('form_code_incorrect') }).signIn, '1')).toMatchObject({ ok: false });
    const weak = fakeSignIn({ submit: err('form_password_pwned') });
    expect(await submitNewPassword(weak.signIn, 'password1')).toMatchObject({ ok: false, message: expect.stringMatching(/data leak/) });
    expect(weak.calls).not.toContain('finalize:function');
  });
});

describe('what the student is told when something goes wrong', () => {
  it('turns network trouble, from Clerk or from a thrown error, into a message about the connection', async () => {
    expect(friendlyAuthError({ code: 'network_error' }, 'sign-in')).toMatch(/internet connection/);
    const throwing = fakeSignIn();
    throwing.signIn.password = async () => {
      throw new Error('Network request failed');
    };
    expect(await startSignIn(throwing.signIn, { email: 'a@example.com', password: 'secret123' })).toMatchObject({ ok: false, message: expect.stringMatching(/internet connection/) });
  });

  it('falls back to a safe general sentence for anything it does not recognise, never to technical text', () => {
    expect(friendlyAuthError({ code: 'form_something_new', message: 'internal: technical details' }, 'sign-in')).toBe('Something went wrong. Please try again.');
    expect(friendlyAuthError(null, 'sign-up')).toBe('Something went wrong. Please try again.');
    for (const code of ['form_identifier_exists', 'form_password_pwned', 'verification_expired', 'too_many_requests', 'user_locked']) {
      expect(friendlyAuthError({ code, message: 'internal: something technical' }, 'sign-up')).not.toMatch(/internal|technical|form_/);
    }
  });

  it('reads the code from either shape Clerk uses for an error', () => {
    expect(friendlyAuthError({ errors: [{ code: 'form_code_incorrect' }] }, 'code')).toMatch(/isn't right/);
    expect(friendlyAuthError({ code: 'form_code_incorrect' }, 'code')).toMatch(/isn't right/);
  });

  // The shape Clerk really sends for a failed request (seen on a phone): the outer code is always "api_response_error",
  // and the reason is on the first item of `errors`. Reading only the outer code showed "Something went wrong" for all of these.
  const apiError = (code: string, longMessage: string) => ({ code: 'api_response_error', message: longMessage, errors: [{ code, message: longMessage, longMessage }] });

  it('finds the real reason inside an API response error, not the generic "api_response_error" on the outside', () => {
    expect(friendlyAuthError(apiError('form_identifier_exists', 'That email address is taken. Please try another.'), 'sign-up')).toMatch(/already has an account/);
    expect(friendlyAuthError(apiError('form_password_pwned', 'Password has been found in an online data breach.'), 'sign-up')).toMatch(/data leak/);
    expect(friendlyAuthError(apiError('form_password_incorrect', 'Password is incorrect. Try again, or use another method.'), 'sign-in')).toMatch(/don't match/);
    expect(errorCode(apiError('form_code_incorrect', 'Incorrect code'))).toBe('form_code_incorrect');
    expect(errorCode({ code: 'api_response_error' })).toBe('api_response_error');
  });

  it('keeps a password reset the same for an email with no account, even in the shape Clerk really sends', async () => {
    const unknown = { error: apiError('form_identifier_not_found', "Couldn't find your account.") };
    const noAccount = fakeSignIn({ create: unknown });
    expect(await startPasswordReset(noAccount.signIn, 'nobody@example.com')).toEqual({ ok: true, next: 'code' });
    expect(noAccount.calls).not.toContain('reset-send');
    // Resending for an email with no account says nothing more either.
    expect(await resendResetCode(fakeSignIn({ sendReset: { error: apiError('form_identifier_not_found', 'x') } }).signIn)).toEqual({ ok: true, next: 'code' });
  });

  it('is honest about a dropped connection while sending a reset code, instead of pretending the code was sent', async () => {
    const dropped = { error: { message: 'ClerkJS: Network error at "https://x.clerk.accounts.dev" - Error: fetch failed: The network connection was lost.' } };
    expect(await startPasswordReset(fakeSignIn({ create: dropped }).signIn, 'a@example.com')).toMatchObject({ ok: false, message: expect.stringMatching(/internet connection/) });
    expect(await resendResetCode(fakeSignIn({ sendReset: dropped }).signIn)).toMatchObject({ ok: false, message: expect.stringMatching(/internet connection/) });
  });

  it('tells the student the password length Clerk actually asks for, because it is a dashboard setting', () => {
    expect(friendlyAuthError(apiError('form_password_length_too_short', 'Passwords must be 15 characters or more.'), 'sign-up')).toBe('Use at least 15 characters for your password.');
    expect(friendlyAuthError({ code: 'form_password_length_too_short' }, 'sign-up')).toBe('Use at least 8 characters for your password.');
  });

  it('recognises a dropped connection that arrives as an error with no code', () => {
    const dropped = { message: 'ClerkJS: Network error at "https://example.clerk.accounts.dev/v1/client/sign_ins" - Error: fetch failed: The network connection was lost.' };
    expect(friendlyAuthError(dropped, 'sign-in')).toMatch(/internet connection/);
    expect(friendlyAuthError({ message: 'Network request failed' }, 'sign-in')).toMatch(/internet connection/);
    expect(friendlyAuthError({ message: 'some other problem' }, 'sign-in')).toBe('Something went wrong. Please try again.');
  });

  it('gives a sign-up its own password hint, but a log-in only ever says "don\'t match"', () => {
    expect(friendlyAuthError({ code: 'form_password_incorrect' }, 'sign-up')).toMatch(/Check your password/);
    expect(friendlyAuthError({ code: 'form_password_incorrect' }, 'sign-in')).toMatch(/don't match/);
  });
});
