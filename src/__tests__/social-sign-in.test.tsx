import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useSocialSignIn, type SocialOutcome, type SocialSignIn } from '@/auth/useSocialSignIn';

/* Google and Apple sign-in: which Clerk strategy each button starts, and what the screen is told when it comes back. */
jest.mock('@/auth/config', () => ({ accountsEnabled: true, CLERK_PUBLISHABLE_KEY: 'pk_test', GOOGLE_WEB_CLIENT_ID: 'web-client.apps.googleusercontent.com' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn(), warmUpAsync: jest.fn(async () => {}), coolDownAsync: jest.fn(async () => {}) }));

type FlowResult = { createdSessionId: string | null; setActive?: (p: { session: string }) => Promise<void>; signUp?: { createdSessionId: string | null }; authSessionResult: { type: string } | null };
const mockStart = jest.fn<(p: { strategy: string }) => Promise<FlowResult>>();
jest.mock('@clerk/expo', () => ({ useSSO: () => ({ startSSOFlow: (p: { strategy: string }) => mockStart(p) }) }));

// Android's own Google account picker (Clerk's native module), and whether this build has that module.
const mockPicker = jest.fn<() => Promise<Omit<FlowResult, 'authSessionResult'>>>();
jest.mock('@clerk/expo/google', () => ({ useSignInWithGoogle: () => ({ startGoogleAuthenticationFlow: () => mockPicker() }) }));
let mockHasModule = true;
jest.mock('expo', () => ({ requireOptionalNativeModule: () => (mockHasModule ? {} : null) }));

const mockSetActive = jest.fn(async (_p: { session: string }) => {});

const mounted: ReactTestRenderer[] = [];
function mount(onSignedIn: (o: SocialOutcome) => void) {
  const out: { current?: SocialSignIn } = {};
  const Probe = () => {
    out.current = useSocialSignIn(onSignedIn);
    return null;
  };
  act(() => {
    mounted.push(create(<Probe />));
  });
  return () => out.current as SocialSignIn;
}
const settle = () => act(async () => {});

describe('Continue with Google / Apple', () => {
  beforeEach(() => {
    mockStart.mockReset();
    mockSetActive.mockClear();
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
  });

  it('starts the right Clerk strategy for each provider', async () => {
    mockStart.mockResolvedValue({ createdSessionId: null, authSessionResult: { type: 'cancel' } });
    const social = mount(() => {});
    expect(social().available).toBe(true);
    act(() => social().start('google'));
    await settle();
    act(() => social().start('apple'));
    await settle();
    expect(mockStart.mock.calls.map(([p]) => p.strategy)).toEqual(['oauth_google', 'oauth_apple']);
  });

  it('signs in an existing account and says so', async () => {
    mockStart.mockResolvedValue({ createdSessionId: 'sess_1', setActive: mockSetActive, signUp: { createdSessionId: null }, authSessionResult: { type: 'success' } });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('google'));
    await settle();
    expect(mockSetActive).toHaveBeenCalledWith({ session: 'sess_1' });
    expect(onSignedIn).toHaveBeenCalledWith('existing');
    expect(social().busy).toBeNull();
  });

  it('tells the screen when the provider made a brand-new account', async () => {
    mockStart.mockResolvedValue({ createdSessionId: 'sess_2', setActive: mockSetActive, signUp: { createdSessionId: 'sess_2' }, authSessionResult: { type: 'success' } });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('apple'));
    await settle();
    expect(onSignedIn).toHaveBeenCalledWith('new');
  });

  it('says nothing when the student closes the sheet', async () => {
    mockStart.mockResolvedValue({ createdSessionId: null, authSessionResult: { type: 'dismiss' } });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('apple'));
    await settle();
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(social().error).toBeNull();
  });

  it('explains when the account still needs something, and when the request fails', async () => {
    mockStart.mockResolvedValueOnce({ createdSessionId: null, authSessionResult: { type: 'success' } });
    const social = mount(() => {});
    act(() => social().start('google'));
    await settle();
    expect(social().error).toContain('Google');

    mockStart.mockRejectedValueOnce({ errors: [{ code: 'network_error' }] });
    act(() => social().start('google'));
    await settle();
    expect(social().error).toMatch(/internet/i);
  });

  it('ignores a second tap while one sign-in is open', async () => {
    let finish!: (r: FlowResult) => void;
    mockStart.mockReturnValueOnce(new Promise<FlowResult>((resolve) => (finish = resolve)));
    const social = mount(() => {});
    act(() => social().start('google'));
    expect(social().busy).toBe('google');
    act(() => social().start('apple'));
    expect(mockStart).toHaveBeenCalledTimes(1);
    await act(async () => finish({ createdSessionId: null, authSessionResult: { type: 'cancel' } }));
    expect(social().busy).toBeNull();
  });
});

describe('Continue with Google on Android', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockHasModule = true;
    mockStart.mockReset();
    mockPicker.mockReset();
    mockSetActive.mockClear();
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
    jest.restoreAllMocks();
  });

  it('uses the phone’s account picker, not the browser', async () => {
    mockPicker.mockResolvedValue({ createdSessionId: 'sess_3', setActive: mockSetActive, signUp: { createdSessionId: null } });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('google'));
    await settle();
    expect(mockStart).not.toHaveBeenCalled();
    expect(mockSetActive).toHaveBeenCalledWith({ session: 'sess_3' });
    expect(onSignedIn).toHaveBeenCalledWith('existing');
  });

  it('tells the screen when the picker made a brand-new account', async () => {
    mockPicker.mockResolvedValue({ createdSessionId: 'sess_4', setActive: mockSetActive, signUp: { createdSessionId: 'sess_4' } });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('google'));
    await settle();
    expect(onSignedIn).toHaveBeenCalledWith('new');
  });

  it('closing the picker says nothing and opens no browser', async () => {
    mockPicker.mockResolvedValue({ createdSessionId: null, setActive: mockSetActive });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('google'));
    await settle();
    expect(mockStart).not.toHaveBeenCalled();
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(social().error).toBeNull();
    expect(social().busy).toBeNull();
  });

  it('falls back to the browser when the picker cannot be used on this phone', async () => {
    mockPicker.mockRejectedValue({ code: 'NO_SAVED_CREDENTIAL_FOUND', message: 'No Google account' });
    mockStart.mockResolvedValue({ createdSessionId: 'sess_5', setActive: mockSetActive, signUp: { createdSessionId: null }, authSessionResult: { type: 'success' } });
    const onSignedIn = jest.fn();
    const social = mount(onSignedIn);
    act(() => social().start('google'));
    await settle();
    expect(mockStart).toHaveBeenCalledWith({ strategy: 'oauth_google' });
    expect(onSignedIn).toHaveBeenCalledWith('existing');
  });

  it('shows a real failure instead of opening the browser', async () => {
    mockPicker.mockRejectedValue({ errors: [{ code: 'network_error' }] });
    const social = mount(() => {});
    act(() => social().start('google'));
    await settle();
    expect(mockStart).not.toHaveBeenCalled();
    expect(social().error).toMatch(/internet/i);
  });

  it('uses the browser in a build without the module (Expo Go), and for Apple', async () => {
    mockHasModule = false;
    mockStart.mockResolvedValue({ createdSessionId: null, authSessionResult: { type: 'cancel' } });
    const social = mount(() => {});
    act(() => social().start('google'));
    await settle();
    mockHasModule = true;
    act(() => social().start('apple'));
    await settle();
    expect(mockPicker).not.toHaveBeenCalled();
    expect(mockStart.mock.calls.map(([p]) => p.strategy)).toEqual(['oauth_google', 'oauth_apple']);
  });
});
