import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { NotificationBell, badgeLabel } from '@/components/layout/NotificationBell';
import { useUnreadStore } from '@/notifications/unread';
import { useSessionStore } from '@/store/session';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/auth/config', () => ({ accountsEnabled: false }));
jest.mock('@/notifications/api', () => ({
  NotificationsError: class extends Error {},
  notificationsApi: { unread: () => new Promise(() => undefined) },
}));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
/** Only the visible characters of the badge (the text component may add invisible ones). */
const badge = (r: ReactTestRenderer) => textOf(r.root).replace(/[^0-9A-Za-z+]/g, '');
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<NotificationBell />);
  });
  mounted.push(r);
  return r;
};
const button = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.props.onPress === 'function')[0];

beforeEach(() => {
  mockPush.mockClear();
  useSessionStore.setState({ signedIn: true });
  useUnreadStore.setState({ unread: 0 });
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});

describe('the bell', () => {
  it('shows no badge when nothing is new', () => {
    const r = render();
    expect(button(r).props.accessibilityLabel).toBe('Notifications');
    expect(badge(r)).toBe('');
  });

  it('shows the count on a badge and says it aloud', () => {
    useUnreadStore.setState({ unread: 3 });
    const r = render();
    expect(badge(r)).toBe('3');
    expect(button(r).props.accessibilityLabel).toBe('Notifications, 3 unread');
  });

  it('follows the count as it changes, and goes away at zero', () => {
    useUnreadStore.setState({ unread: 2 });
    const r = render();
    act(() => useUnreadStore.setState({ unread: 7 }));
    expect(badge(r)).toBe('7');
    act(() => useUnreadStore.setState({ unread: 0 }));
    expect(badge(r)).toBe('');
  });

  it('caps the badge at 99+', () => {
    expect(badgeLabel(9)).toBe('9');
    expect(badgeLabel(99)).toBe('99');
    expect(badgeLabel(100)).toBe('99+');
    expect(badgeLabel(4000)).toBe('99+');
  });

  it('opens the inbox', () => {
    const r = render();
    act(() => button(r).props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/notifications');
  });
});
