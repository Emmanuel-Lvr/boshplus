import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useAccountLogIn, useDeviceLogIn, type LogInController } from '@/auth/useLogInController';
import { useAccountSignUp, useDeviceSignUp, type SignUpController } from '@/auth/useSignUpController';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useUserStore } from '@/store/user';

/* The controllers are the glue between the screens and the flows (which have their own tests), so the flows are scripted here. */
const mockFlow = {
  startSignUp: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  verifySignUp: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  resendSignUpCode: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  startSignIn: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  verifySignIn: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  resendSignInCode: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  startPasswordReset: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  verifyResetCode: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  resendResetCode: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
  submitNewPassword: jest.fn<(...a: unknown[]) => Promise<unknown>>(),
};
jest.mock('@/auth/flows', () => ({
  startSignUp: (...a: unknown[]) => mockFlow.startSignUp(...a),
  verifySignUp: (...a: unknown[]) => mockFlow.verifySignUp(...a),
  resendSignUpCode: (...a: unknown[]) => mockFlow.resendSignUpCode(...a),
  startSignIn: (...a: unknown[]) => mockFlow.startSignIn(...a),
  verifySignIn: (...a: unknown[]) => mockFlow.verifySignIn(...a),
  resendSignInCode: (...a: unknown[]) => mockFlow.resendSignInCode(...a),
  startPasswordReset: (...a: unknown[]) => mockFlow.startPasswordReset(...a),
  verifyResetCode: (...a: unknown[]) => mockFlow.verifyResetCode(...a),
  resendResetCode: (...a: unknown[]) => mockFlow.resendResetCode(...a),
  submitNewPassword: (...a: unknown[]) => mockFlow.submitNewPassword(...a),
}));

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

let mockSignedIn = false;
let mockUser: { primaryEmailAddress: { emailAddress: string } } | null = null;
jest.mock('@clerk/expo', () => ({
  useSignUp: () => ({ signUp: {} }),
  useSignIn: () => ({ signIn: {} }),
  useAuth: () => ({ isSignedIn: mockSignedIn }),
  useUser: () => ({ user: mockUser }),
}));

const mockWaitForSync = jest.fn<() => Promise<'synced' | 'failed' | 'timeout'>>();
const mockSyncNow = jest.fn();
jest.mock('@/sync', () => ({ waitForSync: () => mockWaitForSync(), syncNow: () => mockSyncNow() }));

const ok = <N extends string>(next: N) => ({ ok: true as const, next });
const no = (message: string) => ({ ok: false as const, message });

const mounted: ReactTestRenderer[] = [];
function mount<T>(use: () => T): { now: () => T; rerender: () => void } {
  const out: { current: T | undefined } = { current: undefined };
  const Probe = () => {
    out.current = use();
    return null;
  };
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(<Probe />);
  });
  mounted.push(renderer);
  return { now: () => out.current as T, rerender: () => act(() => renderer.update(<Probe />)) };
}

beforeEach(() => {
  jest.clearAllMocks();
  Object.values(mockFlow).forEach((f) => f.mockReset());
  mockSignedIn = false;
  mockUser = null;
  useSessionStore.setState({ signedIn: false });
  useUserStore.setState({ email: null, name: 'Student' });
  useAcademicStore.setState({ profile: null });
});
afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

describe('sign-up with an account', () => {
  const input = { name: 'Amina Bello', email: 'Amina@Example.com', password: 'longenough1' };

  it('moves to the code step and saves nothing until the email is confirmed', async () => {
    mockFlow.startSignUp.mockResolvedValue(ok('verify'));
    const h = mount<SignUpController>(useAccountSignUp);
    await act(async () => h.now().submit(input));
    expect(h.now()).toMatchObject({ step: 'code', codeEmail: 'amina@example.com', busy: false, error: null });
    expect(useUserStore.getState().email).toBeNull();
    expect(useSessionStore.getState().signedIn).toBe(false);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('shows what went wrong, and stays on the form, when the account cannot be made', async () => {
    mockFlow.startSignUp.mockResolvedValue(no('That email already has an account. Try logging in instead.'));
    const h = mount<SignUpController>(useAccountSignUp);
    await act(async () => h.now().submit(input));
    expect(h.now()).toMatchObject({ step: 'form', error: expect.stringMatching(/already has an account/) });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('saves the profile, signs in and opens the app only once the code is accepted', async () => {
    mockFlow.startSignUp.mockResolvedValue(ok('verify'));
    mockFlow.verifySignUp.mockResolvedValueOnce(no("That code isn’t right. Check it and try again.")).mockResolvedValueOnce(ok('done'));
    const h = mount<SignUpController>(useAccountSignUp);
    await act(async () => h.now().submit(input));

    await act(async () => h.now().verify('111111'));
    expect(h.now().error).toMatch(/isn’t right/);
    expect(useSessionStore.getState().signedIn).toBe(false);

    await act(async () => h.now().verify('222222'));
    expect(useUserStore.getState()).toMatchObject({ name: 'Amina', email: 'amina@example.com' });
    expect(useSessionStore.getState().signedIn).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/you-are-in' }));
  });

  it('finishes straight away when the account needs no email confirmation', async () => {
    mockFlow.startSignUp.mockResolvedValue(ok('done'));
    const h = mount<SignUpController>(useAccountSignUp);
    await act(async () => h.now().submit(input));
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/you-are-in' }));
  });

  it('lets the student go back to fix the email, without losing the error-free form', async () => {
    mockFlow.startSignUp.mockResolvedValue(ok('verify'));
    const h = mount<SignUpController>(useAccountSignUp);
    await act(async () => h.now().submit(input));
    act(() => h.now().backToForm());
    expect(h.now()).toMatchObject({ step: 'form', error: null });
  });

  it('ignores a second press while the first is still working', async () => {
    let release!: (v: unknown) => void;
    mockFlow.startSignUp.mockReturnValue(new Promise((r) => (release = r)));
    const h = mount<SignUpController>(useAccountSignUp);
    act(() => h.now().submit(input));
    expect(h.now().busy).toBe(true);
    act(() => h.now().submit(input));
    expect(mockFlow.startSignUp).toHaveBeenCalledTimes(1);
    await act(async () => release(ok('verify')));
    expect(h.now().busy).toBe(false);
  });

  it('does not create a second account for someone already signed in: it only finishes their setup', async () => {
    mockSignedIn = true;
    mockUser = { primaryEmailAddress: { emailAddress: 'amina@example.com' } };
    const h = mount<SignUpController>(useAccountSignUp);
    expect(h.now().signedInEmail).toBe('amina@example.com');
    await act(async () => h.now().submit({ name: 'Amina Bello', email: 'someone-else@example.com', password: '' }));
    expect(mockFlow.startSignUp).not.toHaveBeenCalled();
    expect(useUserStore.getState().email).toBe('amina@example.com');
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/you-are-in' }));
  });
});

describe('sign-up without accounts', () => {
  it('keeps the old placeholder: filling in the form is enough', () => {
    const h = mount<SignUpController>(useDeviceSignUp);
    act(() => h.now().submit({ name: 'Amina Bello', email: 'amina@example.com', password: 'x' }));
    expect(useSessionStore.getState().signedIn).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/you-are-in' }));
  });
});

describe('log-in with an account', () => {
  it('shows the failure and stays on the form', async () => {
    mockFlow.startSignIn.mockResolvedValue(no("That email and password don’t match. Check them and try again."));
    const h = mount<LogInController>(useAccountLogIn);
    await act(async () => h.now().logIn('a@example.com', 'wrong'));
    expect(h.now()).toMatchObject({ step: 'form', error: expect.stringMatching(/don’t match/) });
  });

  it('asks for the emailed code on a new phone, then waits for the progress to arrive', async () => {
    mockFlow.startSignIn.mockResolvedValue(ok('verify'));
    mockFlow.verifySignIn.mockResolvedValue(ok('done'));
    mockWaitForSync.mockReturnValue(new Promise(() => {}));
    const h = mount<LogInController>(useAccountLogIn);
    await act(async () => h.now().logIn(' A@Example.com ', 'secret123'));
    expect(h.now()).toMatchObject({ step: 'code', email: 'a@example.com' });

    await act(async () => h.now().verifyCode('123456'));
    mockSignedIn = true; // Clerk reports the new session
    h.rerender();
    expect(h.now().step).toBe('restoring');
    expect(mockSyncNow).toHaveBeenCalled();
  });

  it('opens the app by itself when the progress arrives (the app needs a profile), but sends an account with none to finish setting up', async () => {
    mockSignedIn = true;
    mockWaitForSync.mockResolvedValue('synced');
    useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: [] } });
    mount<LogInController>(useAccountLogIn);
    await act(async () => {});
    expect(mockReplace).not.toHaveBeenCalled();

    useAcademicStore.setState({ profile: null });
    mount<LogInController>(useAccountLogIn);
    await act(async () => {});
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/journey');
  });

  it('says so when the progress could not be fetched, and tries again on request', async () => {
    mockSignedIn = true;
    mockWaitForSync.mockResolvedValueOnce('failed').mockReturnValueOnce(new Promise(() => {}));
    const h = mount<LogInController>(useAccountLogIn);
    await act(async () => {});
    expect(h.now()).toMatchObject({ step: 'restoring', restoreFailed: true });

    await act(async () => h.now().retryRestore());
    expect(h.now().restoreFailed).toBe(false);
    expect(mockWaitForSync).toHaveBeenCalledTimes(2);
  });

  it('walks through a password reset, going on to the code step even for an email with no account', async () => {
    mockFlow.startPasswordReset.mockResolvedValue(ok('code'));
    mockFlow.verifyResetCode.mockResolvedValue(ok('newPassword'));
    mockFlow.submitNewPassword.mockResolvedValue(ok('done'));
    const h = mount<LogInController>(useAccountLogIn);

    act(() => h.now().forgotPassword());
    expect(h.now().step).toBe('resetEmail');
    await act(async () => h.now().sendResetCode('Nobody@Example.com'));
    expect(h.now()).toMatchObject({ step: 'resetCode', email: 'nobody@example.com' });
    await act(async () => h.now().verifyReset('123456'));
    expect(h.now().step).toBe('newPassword');
    await act(async () => h.now().saveNewPassword('brandnew123'));
    expect(mockFlow.submitNewPassword).toHaveBeenCalledWith(expect.anything(), 'brandnew123');
  });

  it('goes back to the form from any step and clears the error', async () => {
    mockFlow.startSignIn.mockResolvedValue(no('x'));
    const h = mount<LogInController>(useAccountLogIn);
    await act(async () => h.now().logIn('a@example.com', 'p'));
    act(() => h.now().forgotPassword());
    act(() => h.now().back());
    expect(h.now()).toMatchObject({ step: 'form', error: null });
  });
});

describe('log-in without accounts', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('refuses an email that is not saved on this phone, and accepts the saved one without checking the password', () => {
    useUserStore.setState({ email: 'amina@example.com' });
    const h = mount<LogInController>(useDeviceLogIn);
    act(() => h.now().logIn('other@example.com', 'x'));
    expect(h.now().error).toMatch(/couldn’t find an account/);
    expect(mockReplace).not.toHaveBeenCalled();

    act(() => h.now().logIn('Amina@Example.com', 'anything'));
    expect(h.now()).toMatchObject({ busy: true, error: null });
    act(() => void jest.advanceTimersByTime(1000));
    expect(useSessionStore.getState().signedIn).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
  });
});
