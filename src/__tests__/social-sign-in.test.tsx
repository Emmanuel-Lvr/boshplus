import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useSocialSignIn, type SocialOutcome, type SocialSignIn } from '@/auth/useSocialSignIn';

/* Google and Apple sign-in: which Clerk strategy each button starts, and what the screen is told when it comes back. */
jest.mock('@/auth/config', () => ({ accountsEnabled: true, CLERK_PUBLISHABLE_KEY: 'pk_test' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn(), warmUpAsync: jest.fn(async () => {}), coolDownAsync: jest.fn(async () => {}) }));

type FlowResult = { createdSessionId: string | null; setActive?: (p: { session: string }) => Promise<void>; signUp?: { createdSessionId: string | null }; authSessionResult: { type: string } | null };
const mockStart = jest.fn<(p: { strategy: string }) => Promise<FlowResult>>();
jest.mock('@clerk/expo', () => ({ useSSO: () => ({ startSSOFlow: (p: { strategy: string }) => mockStart(p) }) }));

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
