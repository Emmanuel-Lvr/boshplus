import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import NotificationsScreen from '@/app/notifications';
import { NotificationsError, createNotificationsApi, type NotificationJson, type NotificationsApi } from '@/notifications/api';
import { notificationText } from '@/notifications/present';
import { useUnreadStore } from '@/notifications/unread';
import { translate } from '@/i18n';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
let mockApi: jest.Mocked<NotificationsApi>;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/auth/config', () => ({ accountsEnabled: false }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <><View>{header as never}</View><View>{children as never}</View></> };
});
jest.mock('@/notifications/api', () => {
  const actual = jest.requireActual<typeof import('@/notifications/api')>('@/notifications/api');
  // Every call goes to whichever fake the current test set up.
  const forward: NotificationsApi = {
    list: (before) => mockApi.list(before),
    unread: () => mockApi.unread(),
    markRead: (ids) => mockApi.markRead(ids),
    remove: (id) => mockApi.remove(id),
    clear: () => mockApi.clear(),
    badge: (id) => mockApi.badge(id),
    goal: (week, minutes, goal) => mockApi.goal(week, minutes, goal),
    league: (path) => mockApi.league(path),
  };
  return { ...actual, notificationsApi: forward };
});
jest.mock('@/reminders', () => ({ remindersSupported: true }));

const ID1 = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const ID2 = '4a3c9d2f-6e5b-4f70-8b8c-2d3e4f5a6b7c';
const POST = '5b4d0e3a-7f6c-4a81-9c9d-3e4f5a6b7c8d';
const item = (over: Partial<NotificationJson> = {}): NotificationJson => ({
  id: ID1, kind: 'reply', actor: 'Ben', subject: 'Why is it -g?', body: 'Because it points down.', postId: POST, replyId: ID2, read: false, createdAt: new Date().toISOString(), ...over,
});

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const render = async () => {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<NotificationsScreen />);
  });
  await flush();
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => found.props.onPress());
};

beforeEach(() => {
  mockPush.mockClear();
  useUnreadStore.setState({ unread: 0 });
  useSettingsStore.setState({ language: 'en', reminders: true, streakAlert: false });
  mockApi = {
    list: jest.fn<NotificationsApi['list']>().mockResolvedValue({ items: [item(), item({ id: ID2, kind: 'like', actor: null, body: '', replyId: null, read: true })], next: null, unread: 1 }),
    unread: jest.fn<NotificationsApi['unread']>().mockResolvedValue(1),
    markRead: jest.fn<NotificationsApi['markRead']>().mockResolvedValue(0),
    remove: jest.fn<NotificationsApi['remove']>().mockResolvedValue(0),
    clear: jest.fn<NotificationsApi['clear']>().mockResolvedValue(undefined),
    badge: jest.fn<NotificationsApi['badge']>().mockResolvedValue(1),
    goal: jest.fn<NotificationsApi['goal']>().mockResolvedValue(1),
    league: jest.fn<NotificationsApi['league']>().mockResolvedValue(1),
  };
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});

describe('the words of a notification', () => {
  const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate('en', key, vars);
  it('says who replied, and shows a preview of the reply', () => {
    expect(notificationText(item(), t)).toEqual({ title: 'Ben replied to your question', detail: '“Because it points down.”' });
  });
  it('says who chose the answer', () => {
    expect(notificationText(item({ kind: 'answer', actor: 'Ada', body: '' }), t)).toEqual({ title: 'Ada chose your reply as the answer', detail: 'Why is it -g?' });
  });
  it('words a like on a question differently from a like on a reply, without a name', () => {
    expect(notificationText(item({ kind: 'like', actor: null, replyId: null }), t).title).toBe('Someone liked your question');
    expect(notificationText(item({ kind: 'like', actor: null }), t).title).toBe('Someone liked your reply');
  });
  it('shows an announcement as it was written', () => {
    expect(notificationText(item({ kind: 'announcement', actor: null, subject: 'Mocks are live', body: 'Open Practice.', postId: null, replyId: null }), t)).toEqual({ title: 'Mocks are live', detail: 'Open Practice.' });
  });
  it('words badges, weekly goals and league results from their codes', () => {
    const own = { actor: null, postId: null, replyId: null };
    expect(notificationText(item({ ...own, kind: 'badge', subject: 'streak7', body: '' }), t).title).toBe('You earned the 7-Day Streak badge');
    expect(notificationText(item({ ...own, kind: 'goal', subject: '2026-11-09', body: '185/180' }), t)).toEqual({ title: 'You reached your weekly goal', detail: '3 h 5 min studied of your 3 h goal.' });
    expect(notificationText(item({ ...own, kind: 'league', subject: '45', body: '3/12' }), t)).toEqual({ title: "You finished #3 in Week 45's league", detail: 'Rank 3 of 12 on your course. A new week has started.' });
    expect(notificationText(item({ ...own, kind: 'league', subject: '45', body: '1/12' }), t).title).toBe("You won Week 45's league!");
  });
  it('is written in French too', () => {
    expect(notificationText(item(), (k, v) => translate('fr', k, v)).title).toBe('Ben a répondu à ta question');
  });
});

describe('the API client', () => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const make = (f: jest.Mock<typeof fetch>, token: string | null = 'tok') => createNotificationsApi(async () => token, f as unknown as typeof fetch);

  it('sends the session token and pages with the cursor', async () => {
    const f = jest.fn<typeof fetch>().mockResolvedValue(reply(200, { items: [item()], next: '2026-10-09T10:00:00.000Z', unread: 4 }));
    const page = await make(f).list('2026-10-09T11:00:00.000Z');
    expect(page).toMatchObject({ next: '2026-10-09T10:00:00.000Z', unread: 4 });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe('/api/notifications?before=2026-10-09T11%3A00%3A00.000Z');
    expect(((init as RequestInit).headers as Record<string, string>).authorization).toBe('Bearer tok');
  });

  it('asks only for the count, marks read and deletes with the right bodies', async () => {
    const f = jest.fn<typeof fetch>().mockResolvedValue(reply(200, { unread: 2 }));
    const api = make(f);
    expect(await api.unread()).toBe(2);
    expect(String(f.mock.calls[0][0])).toBe('/api/notifications?count=1');
    await api.markRead([ID1]);
    expect(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body))).toEqual({ action: 'read', ids: [ID1] });
    await api.markRead(null);
    expect(JSON.parse(String((f.mock.calls[2][1] as RequestInit).body))).toEqual({ action: 'read' });
    await api.remove(ID2);
    expect(JSON.parse(String((f.mock.calls[3][1] as RequestInit).body))).toEqual({ action: 'delete', id: ID2 });
    await api.clear();
    expect(JSON.parse(String((f.mock.calls[4][1] as RequestInit).body))).toEqual({ action: 'clear' });
  });

  it('reports no token as 401, no network as status 0, and the server\'s own message otherwise', async () => {
    await expect(make(jest.fn<typeof fetch>(), null).list()).rejects.toMatchObject({ status: 401 });
    await expect(make(jest.fn<typeof fetch>().mockRejectedValue(new Error('x'))).list()).rejects.toMatchObject({ status: 0, code: 'offline' });
    await expect(make(jest.fn<typeof fetch>().mockResolvedValue(reply(429, { error: 'too_many', message: 'Slow down.' }))).list()).rejects.toMatchObject({ status: 429, message: 'Slow down.' });
  });
});

describe('the notifications screen', () => {
  it('lists what came in, shows the unread ones apart and tells the bell the count', async () => {
    const r = await render();
    const text = textOf(r.root);
    expect(text).toContain('Ben replied to your question');
    expect(text).toContain('Someone liked your question');
    expect(r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Unread')).toHaveLength(1);
    expect(useUnreadStore.getState().unread).toBe(1);
  });

  it('opens the discussion and marks the notification read when it is tapped', async () => {
    const r = await render();
    press(r, (n) => String(n.props.accessibilityLabel).startsWith('Ben replied'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/discussion', params: { id: POST } });
    expect(mockApi.markRead).toHaveBeenCalledWith([ID1]);
    expect(r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Unread')).toHaveLength(0);
  });

  it('opens nothing for an announcement, but still marks it read', async () => {
    mockApi.list.mockResolvedValue({ items: [item({ kind: 'announcement', actor: null, subject: 'Mocks are live', body: 'Open Practice.', postId: null, replyId: null })], next: null, unread: 1 });
    const r = await render();
    press(r, (n) => String(n.props.accessibilityLabel).startsWith('Mocks are live'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockApi.markRead).toHaveBeenCalledWith([ID1]);
  });

  it('marks everything read at once', async () => {
    const r = await render();
    press(r, (n) => textOf(n) === 'Mark all as read');
    expect(mockApi.markRead).toHaveBeenCalledWith(null);
    expect(useUnreadStore.getState().unread).toBe(0);
  });

  it('removes one notification', async () => {
    const r = await render();
    press(r, (n) => n.props.accessibilityLabel === 'Remove this notification');
    expect(mockApi.remove).toHaveBeenCalledWith(ID1);
    expect(textOf(r.root)).not.toContain('Ben replied to your question');
  });

  it('asks before clearing everything, and clears when confirmed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const r = await render();
    press(r, (n) => n.props.accessibilityLabel === 'Clear all');
    expect(mockApi.clear).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons.find((b) => b.text === 'Clear all')!.onPress!());
    expect(mockApi.clear).toHaveBeenCalled();
    expect(textOf(r.root)).toContain('No notifications yet');
    alert.mockRestore();
  });

  it('shows a friendly empty state', async () => {
    mockApi.list.mockResolvedValue({ items: [], next: null, unread: 0 });
    const r = await render();
    expect(textOf(r.root)).toContain('No notifications yet');
  });

  it('says so when it cannot load, and tries again on request', async () => {
    mockApi.list.mockRejectedValueOnce(new NotificationsError(0, 'offline', 'Could not load your notifications. Check your connection and try again.'));
    const r = await render();
    expect(textOf(r.root)).toContain('Could not load your notifications');
    press(r, (n) => /try again/i.test(textOf(n)) && n.props.accessibilityRole === 'button');
    await flush();
    expect(mockApi.list).toHaveBeenCalledTimes(2);
    expect(textOf(r.root)).toContain('Ben replied to your question');
  });

  it('puts the list back as the server has it when a change is refused', async () => {
    mockApi.remove.mockRejectedValueOnce(new NotificationsError(500, 'server', 'x'));
    const r = await render();
    press(r, (n) => n.props.accessibilityLabel === 'Remove this notification');
    await flush();
    await flush();
    expect(mockApi.list).toHaveBeenCalledTimes(2);
    expect(textOf(r.root)).toContain('Ben replied to your question');
  });

  it('offers to turn on reminders while both are off, and not otherwise', async () => {
    useSettingsStore.setState({ reminders: false, streakAlert: false });
    const r = await render();
    expect(textOf(r.root)).toContain('Get study reminders');
    press(r, (n) => /Turn on reminders/.test(textOf(n)) && n.props.accessibilityRole === 'button');
    expect(mockPush).toHaveBeenCalledWith('/settings/alerts');
    act(() => r.unmount());
    useSettingsStore.setState({ reminders: true });
    expect(textOf((await render()).root)).not.toContain('Get study reminders');
  });

  it('shows more when there is another page', async () => {
    mockApi.list.mockResolvedValueOnce({ items: [item()], next: '2026-10-09T10:00:00.000Z', unread: 1 }).mockResolvedValueOnce({ items: [item({ id: ID2, body: 'Older one', read: true })], next: null, unread: 1 });
    const r = await render();
    press(r, (n) => textOf(n) === 'Show more');
    await flush();
    expect(mockApi.list).toHaveBeenLastCalledWith('2026-10-09T10:00:00.000Z');
    expect(textOf(r.root)).toContain('Older one');
  });
});
