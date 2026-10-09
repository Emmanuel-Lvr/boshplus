import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Linking } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PremiumScreen from '@/app/premium';
import { CommunityError } from '@/community/api';
import { LEGAL } from '@/legal/documents';
import { createPremiumApi, type PremiumApi } from '@/premium/api';
import { isPremiumNow, usePremiumStore } from '@/premium/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// The page frame and the glow animate with the native animation library, which does not load under Jest.
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('@/components/ui/motion', () => ({ Glow: () => null, Bounce: ({ children }: { children?: unknown }) => <>{children as never}</>, Pulse: ({ children }: { children?: unknown }) => <>{children as never}</> }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));
// The screen asks the server on open; here the server is a stand-in.
const mockRefresh = jest.fn<() => Promise<string>>();
jest.mock('@/premium/refresh', () => ({ refreshPremium: () => mockRefresh(), usePremiumRefresh: () => undefined }));
jest.mock('@/sync/auth', () => ({ getAuthProvider: () => ({ userId: () => 'user_abc123', getToken: async () => 'tok' }), currentToken: async () => 'tok', onAuthChange: () => () => undefined }));

const NOW = Date.parse('2026-10-09T12:00:00Z');
const reset = () => usePremiumStore.getState().reset();

describe('isPremiumNow', () => {
  it('is false until the server has said yes', () => {
    expect(isPremiumNow({ premium: false, expiresAt: null }, NOW)).toBe(false);
  });
  it('is true with no end date, and until the end date passes', () => {
    expect(isPremiumNow({ premium: true, expiresAt: null }, NOW)).toBe(true);
    expect(isPremiumNow({ premium: true, expiresAt: '2026-10-09T12:00:01Z' }, NOW)).toBe(true);
    expect(isPremiumNow({ premium: true, expiresAt: '2026-10-09T12:00:00Z' }, NOW)).toBe(false);
    expect(isPremiumNow({ premium: true, expiresAt: '2026-01-01T00:00:00Z' }, NOW)).toBe(false);
  });
  it('treats an unreadable end date as no end date rather than locking a paying student out', () => {
    expect(isPremiumNow({ premium: true, expiresAt: 'later' }, NOW)).toBe(true);
  });
});

describe('the Premium store', () => {
  beforeEach(reset);
  it('keeps only what applies: no source or end date without Premium', () => {
    usePremiumStore.getState().setFromServer({ premium: false, source: 'manual', expiresAt: '2027-01-01T00:00:00Z' }, 5);
    expect(usePremiumStore.getState()).toMatchObject({ premium: false, source: null, expiresAt: null, checkedAt: 5 });
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: '2027-01-01T00:00:00Z' }, 6);
    expect(usePremiumStore.getState()).toMatchObject({ premium: true, source: 'manual', expiresAt: '2027-01-01T00:00:00Z', checkedAt: 6 });
  });
  it('can be forgotten', () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    reset();
    expect(usePremiumStore.getState()).toMatchObject({ premium: false, checkedAt: null });
  });
});

describe('the Premium API client', () => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const make = (f: jest.Mock<typeof fetch>, token: string | null = 'tok') => createPremiumApi(async () => token, f as unknown as typeof fetch);

  it('sends the token and returns what the server says', async () => {
    const f = jest.fn<typeof fetch>().mockResolvedValue(reply(200, { premium: true, source: 'manual', expiresAt: '2026-11-08T00:00:00.000Z' }));
    expect(await make(f).get()).toEqual({ premium: true, source: 'manual', expiresAt: '2026-11-08T00:00:00.000Z' });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe('/api/premium');
    expect(((init as RequestInit).headers as Record<string, string>).authorization).toBe('Bearer tok');
  });
  it('fails without calling the server when nobody is signed in, and on any answer that is not clearly yes or no', async () => {
    const f = jest.fn<typeof fetch>();
    await expect(make(f, null).get()).rejects.toMatchObject({ status: 401 });
    expect(f).not.toHaveBeenCalled();
    f.mockResolvedValueOnce(reply(200, { premium: 'yes' }));
    await expect(make(f).get()).rejects.toBeInstanceOf(CommunityError);
    f.mockResolvedValueOnce(reply(503, { error: 'not_configured', message: 'Accounts are not set up on the server yet.' }));
    await expect(make(f).get()).rejects.toMatchObject({ status: 503, code: 'not_configured' });
    f.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(make(f).get()).rejects.toMatchObject({ status: 0, code: 'offline' });
  });
});

describe('refreshPremium', () => {
  beforeEach(reset);
  const apiOf = (get: PremiumApi['get']): PremiumApi => ({ get });
  const real = jest.requireActual<typeof import('@/premium/refresh')>('@/premium/refresh');

  it('stores the server\'s answer, and takes Premium away when the server says it is gone', async () => {
    expect(await real.refreshPremium(apiOf(async () => ({ premium: true, source: 'manual', expiresAt: null })))).toBe('updated');
    expect(usePremiumStore.getState().premium).toBe(true);
    expect(await real.refreshPremium(apiOf(async () => ({ premium: false, source: null, expiresAt: null })))).toBe('updated');
    expect(usePremiumStore.getState().premium).toBe(false);
  });
  it('keeps what the phone knows when the server cannot be reached', async () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    expect(await real.refreshPremium(apiOf(async () => Promise.reject(new CommunityError(0, 'offline', 'x'))))).toBe('kept');
    expect(await real.refreshPremium(apiOf(async () => Promise.reject(new CommunityError(503, 'unavailable', 'x'))))).toBe('kept');
    expect(usePremiumStore.getState().premium).toBe(true);
  });
  it('reports a signed-out phone without changing anything', async () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    expect(await real.refreshPremium(apiOf(async () => Promise.reject(new CommunityError(401, 'unauthorized', 'x'))))).toBe('signed-out');
    expect(usePremiumStore.getState().premium).toBe(true);
  });
});

describe('the Premium screen', () => {
  const mounted: ReactTestRenderer[] = [];
  const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
  const render = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PremiumScreen />);
    });
    mounted.push(r);
    return r;
  };
  beforeEach(() => {
    reset();
    mockRefresh.mockReset();
    mockRefresh.mockResolvedValue('kept');
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
    jest.restoreAllMocks();
  });

  it('says plainly that Premium is not on sale yet, lists only what exists, and sells nothing', () => {
    const text = textOf(render().root);
    expect(text).toContain('Premium is not on sale yet');
    expect(text).toContain('More AI practice papers');
    expect(text).toContain('PDF downloads');
    expect(text).toContain('Free for everyone');
    for (const lie of ['42,000', 'Certificate', 'Streak Shield', 'Mock Exams', 'Money-back', 'XAF', 'Start 7-Day', 'Offline Mode Pro']) expect(text).not.toContain(lie);
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('opens an e-mail to the owner with the student\'s account id, so Premium can be switched on for them', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    const r = render();
    const button = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Ask for early access'), { deep: true })[0];
    act(() => button.props.onPress());
    const url = String(open.mock.calls[0][0]);
    expect(url.startsWith(`mailto:${LEGAL.contactEmail}?`)).toBe(true);
    expect(decodeURIComponent(url)).toContain('My account id: user_abc123');
  });

  it('shows the end date for a student who has Premium', () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: '2099-03-04T00:00:00Z' });
    const text = textOf(render().root);
    expect(text).toContain('You have Premium');
    expect(text).toContain('Active until 4 March 2099');
    expect(text).not.toContain('not on sale yet');
  });

  it('says so when Premium has no end date', () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: null });
    expect(textOf(render().root)).toContain('It has no end date.');
  });

  it('does not show Premium that has already ended', () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: '2020-01-01T00:00:00Z' });
    expect(textOf(render().root)).toContain('not on sale yet');
  });
});

