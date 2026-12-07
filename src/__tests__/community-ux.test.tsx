import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import CommunityScreen from '@/app/(tabs)/community';
import { signInAgain } from '@/auth/reauth';
import { CommunityError } from '@/community/api';
import { useAcademicStore } from '@/store/academic';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
const mockReload = jest.fn();
const mockSignOutStudent = jest.fn<(o: { wipe: boolean }) => Promise<void>>();
let mockAccounts = false;
let mockFeedError: CommunityError | null = null;
let mockBoardError: CommunityError | null = null;

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/auth/config', () => ({
  get accountsEnabled() {
    return mockAccounts;
  },
}));
jest.mock('@/auth/signout', () => ({ signOutStudent: (o: { wipe: boolean }) => mockSignOutStudent(o) }));
jest.mock('@/sync', () => ({ syncNow: jest.fn(), waitForSync: jest.fn(async () => true) }));
jest.mock('@/notifications/unread', () => ({ useUnreadCount: () => 0, useUnreadStore: (pick: (s: { loaded: boolean }) => unknown) => pick({ loaded: true }) }));
// Each slot of the screen scaffold is labelled, so the tests can say where the switcher sits.
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Screen: ({ header, belowHeader, overlay, children }: { header?: unknown; belowHeader?: unknown; overlay?: unknown; children?: unknown }) => (
      <>
        <View testID="slot-header">{header as never}</View>
        <View testID="slot-below-header">{belowHeader as never}</View>
        {overlay ? <View testID="slot-overlay">{overlay as never}</View> : null}
        <View testID="slot-body">{children as never}</View>
      </>
    ),
  };
});
jest.mock('@/community/activity', () => ({ useActivity: () => ({ total: 0, items: [] }) }));
jest.mock('@/community/useFeed', () => ({
  useDebounced: (v: string) => v,
  useFeed: () => ({
    posts: [],
    status: mockFeedError ? 'error' : 'ready',
    error: mockFeedError,
    hasMore: false,
    loadingMore: false,
    moreFailed: false,
    reload: mockReload,
    loadMore: jest.fn(),
    patch: jest.fn(),
  }),
}));
jest.mock('@/league/useBoard', () => ({
  useBoard: () => ({ status: mockBoardError ? 'error' : 'loading', board: null, error: mockBoardError, refresh: jest.fn(), reload: mockReload }),
}));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<CommunityScreen />);
  });
  mounted.push(r);
  return r;
};
const slot = (r: ReactTestRenderer, id: string) => r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0] ?? null;
const pressable = (r: ReactTestRenderer | ReactTestInstance, text: string) => {
  const root = 'root' in r ? r.root : r;
  return root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0] ?? null;
};
const tabs = (node: ReactTestInstance) => node.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function');
/** The switcher's tabs, described by what a student sees: label, and whether it is the open one. */
const switcherOf = (node: ReactTestInstance) => tabs(node).map((t) => `${t.props.accessibilityLabel}${t.props.accessibilityState?.selected ? ' (open)' : ''}`);

const expired = () => new CommunityError(401, 'unauthorized', 'Please sign in again.');
const offline = () => new CommunityError(0, 'offline', 'Could not reach the community. Check your connection and try again.');

beforeEach(() => {
  mockAccounts = false;
  mockFeedError = null;
  mockBoardError = null;
  useSettingsStore.setState({ language: 'en', leagueJoined: false });
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
  useSessionStore.setState({ signedIn: true, logInNext: false });
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  mockPush.mockClear();
  mockReload.mockClear();
  mockSignOutStudent.mockReset();
  jest.restoreAllMocks();
});

describe('the Weekly League / Student Forum switcher', () => {
  it('is the same switcher, in the same place at the top of both tabs', () => {
    const r = render();
    expect(switcherOf(slot(r, 'slot-body')!)).toEqual(['Study Square (open)', 'Weekly League']);

    act(() => tabs(slot(r, 'slot-body')!)[1].props.onPress());
    expect(switcherOf(slot(r, 'slot-body')!)).toEqual(['Study Square', 'Weekly League (open)']);

    act(() => tabs(slot(r, 'slot-body')!)[0].props.onPress());
    expect(switcherOf(slot(r, 'slot-body')!)).toEqual(['Study Square (open)', 'Weekly League']);
  });
});

describe('when the forum cannot load', () => {
  it('offers Try again when offline, and hides Ask Question', () => {
    mockFeedError = offline();
    const r = render();
    expect(slot(r, 'slot-overlay')).toBeNull();
    expect(pressable(r, 'Ask a question')).toBeNull();
    act(() => pressable(r, 'Try again').props.onPress());
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(pressable(r, 'Sign in again')).toBeNull();
  });

  it('invites the student to sign in, instead of an error, when the login has expired', () => {
    mockFeedError = expired();
    const r = render();
    expect(textOf(r.root)).toContain('Your Class Is Here');
    expect(textOf(r.root)).not.toContain('Please sign in again.');
    act(() => pressable(r, 'Sign in to join').props.onPress());
    // Without accounts the placeholder session simply ends; the intro then opens Log In.
    expect(useSessionStore.getState()).toMatchObject({ signedIn: false, logInNext: true });
  });

  it('shows Ask a question again once the forum loads', () => {
    const r = render();
    expect(pressable(r, 'Ask a question')).not.toBeNull();
  });
});

describe('when the league cannot load', () => {
  it('invites the student to sign in when the login has expired', () => {
    mockBoardError = expired();
    const r = render();
    act(() => tabs(slot(r, 'slot-body')!)[1].props.onPress());
    expect(textOf(r.root)).toContain('Your Class Is Here');
    expect(pressable(r, 'Sign in to join')).not.toBeNull();
  });

  it('offers Try again when the league cannot load for another reason', () => {
    mockBoardError = new CommunityError(500, 'server', 'Something went wrong.');
    const r = render();
    act(() => tabs(slot(r, 'slot-body')!)[1].props.onPress());
    act(() => pressable(r, 'Try again').props.onPress());
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  it('offers Try again even for an error that is not worth retrying automatically', () => {
    mockBoardError = new CommunityError(404, 'missing', 'The league is not set up yet.');
    const r = render();
    act(() => tabs(slot(r, 'slot-body')!)[1].props.onPress());
    expect(pressable(r, 'Try again')).not.toBeNull();
    expect(pressable(r, 'Sign in again')).toBeNull();
  });
});

describe('signing in again', () => {
  it('signs out with accounts WITHOUT wiping the phone, so progress is merged back on log-in', async () => {
    mockAccounts = true;
    mockSignOutStudent.mockResolvedValue();
    await signInAgain();
    expect(mockSignOutStudent).toHaveBeenCalledWith({ wipe: false });
    expect(useSessionStore.getState().logInNext).toBe(true);
  });

  it('says so, and stays put, when signing out fails', async () => {
    mockAccounts = true;
    mockSignOutStudent.mockRejectedValue(new Error('offline'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockFeedError = expired();
    const r = render();
    await act(async () => {
      pressable(r, 'Sign in to join').props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(alert).toHaveBeenCalledWith('Sign in again', expect.stringContaining('Could not sign you out'));
    expect(useSessionStore.getState().logInNext).toBe(false);
  });
});
