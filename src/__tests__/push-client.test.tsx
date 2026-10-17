import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { PushAlertsRow } from '@/components/settings/PushAlertsRow';
import { createPushApi } from '@/push/api';
import { enablePushAlerts, offerPushAfterAsking, startPush, stopPushForThisPhone, type PushDeps } from '@/push';
import { postIdOf, type PushPlatform } from '@/push/platform';
import type { ReminderPlatform } from '@/reminders/platform';
import { useSettingsStore } from '@/store/settings';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/auth/config', () => ({ accountsEnabled: false }));
jest.mock('@/reminders', () => {
  const actual = jest.requireActual<typeof import('@/reminders')>('@/reminders');
  return { ...actual, remindersSupported: true };
});

const TOKEN = 'ExponentPushToken[abcdefghijklmnopqrstuv]';

function fakes(over: { token?: string | null; os?: 'ios' | 'android' | null; permission?: 'granted' | 'denied' | 'undetermined'; request?: 'granted' | 'denied' } = {}) {
  const handlers: { open?: (id: string | null) => void; arrive?: () => void } = {};
  const stops = { open: jest.fn(), arrive: jest.fn() };
  const platform: PushPlatform = {
    os: over.os === undefined ? 'ios' : over.os,
    token: jest.fn<PushPlatform['token']>().mockResolvedValue(over.token === undefined ? TOKEN : over.token),
    onOpen: (h) => {
      handlers.open = h;
      return stops.open;
    },
    onArrive: (h) => {
      handlers.arrive = h;
      return stops.arrive;
    },
  };
  const api = { register: jest.fn<PushDeps['api']['register']>().mockResolvedValue(undefined), unregister: jest.fn<PushDeps['api']['unregister']>().mockResolvedValue(undefined) };
  const open = jest.fn<PushDeps['open']>();
  const refreshBell = jest.fn<PushDeps['refreshBell']>();
  const deps: PushDeps = { platform, api, open, refreshBell, language: () => 'fr' };
  let permission = over.permission ?? 'granted';
  const reminders: ReminderPlatform = {
    permission: jest.fn(async () => permission),
    request: jest.fn(async () => {
      permission = over.request ?? 'granted';
      return permission;
    }),
    replace: jest.fn(async () => undefined),
    cancel: jest.fn(async () => undefined),
    scheduledIds: jest.fn(async () => []),
  };
  return { deps, handlers, stops, api, open, refreshBell, reminders };
}
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  useSettingsStore.setState({ pushAlerts: true, language: 'en' });
});
afterEach(async () => {
  // Forget the token a test registered, so one test does not leak into the next.
  await stopPushForThisPhone(fakes({ token: null }).deps);
});

describe('postIdOf', () => {
  it('takes only a sensible string', () => {
    expect(postIdOf({ postId: 'abc' })).toBe('abc');
    for (const bad of [null, undefined, {}, { postId: 5 }, { postId: '' }, { postId: 'x'.repeat(100) }, 'abc']) expect(postIdOf(bad)).toBeNull();
  });
});

describe('starting phone alerts', () => {
  it('registers this phone with its system and language', async () => {
    const f = fakes();
    startPush(f.deps);
    await settle();
    expect(f.api.register).toHaveBeenCalledWith(TOKEN, 'ios', 'fr');
  });
  it('does nothing when alerts are off, the phone has no token, or it is not a phone', async () => {
    useSettingsStore.setState({ pushAlerts: false });
    const off = fakes();
    startPush(off.deps);
    await settle();
    expect(off.api.register).not.toHaveBeenCalled();
    useSettingsStore.setState({ pushAlerts: true });
    const none = fakes({ token: null });
    startPush(none.deps);
    await settle();
    expect(none.api.register).not.toHaveBeenCalled();
    const web = fakes({ os: null });
    startPush(web.deps);
    await settle();
    expect(web.api.register).not.toHaveBeenCalled();
  });
  it('carries on quietly when the server cannot be reached', async () => {
    const f = fakes();
    f.api.register.mockRejectedValue(new Error('offline'));
    startPush(f.deps);
    await expect(settle()).resolves.not.toThrow();
  });
  it('opens the discussion when an alert is tapped, and refreshes the bell when one arrives', async () => {
    const f = fakes();
    startPush(f.deps);
    f.handlers.open?.('post-1');
    f.handlers.arrive?.();
    expect(f.open).toHaveBeenCalledWith('post-1');
    expect(f.refreshBell).toHaveBeenCalledTimes(1);
  });
  it('stops listening when stopped, and does not register if stopped before the token came', async () => {
    const f = fakes();
    const stop = startPush(f.deps);
    stop();
    await settle();
    expect(f.stops.open).toHaveBeenCalled();
    expect(f.stops.arrive).toHaveBeenCalled();
    expect(f.api.register).not.toHaveBeenCalled();
  });
});

describe('switching alerts on and off', () => {
  it('asks for permission when needed, then registers', async () => {
    const f = fakes({ permission: 'undetermined', request: 'granted' });
    expect(await enablePushAlerts(f.deps, f.reminders)).toBe('granted');
    expect(f.reminders.request).toHaveBeenCalled();
    expect(f.api.register).toHaveBeenCalledWith(TOKEN, 'ios', 'fr');
  });
  it('says blocked, and registers nothing, when the phone says no', async () => {
    const f = fakes({ permission: 'denied' });
    expect(await enablePushAlerts(f.deps, f.reminders)).toBe('blocked');
    expect(f.api.register).not.toHaveBeenCalled();
  });
  it('takes the registered phone off the server when switched off or signed out', async () => {
    const f = fakes();
    await enablePushAlerts(f.deps, f.reminders);
    await stopPushForThisPhone(f.deps);
    expect(f.api.unregister).toHaveBeenCalledWith(TOKEN);
    f.api.unregister.mockClear();
    await stopPushForThisPhone(f.deps); // asks the phone for its token again; still unregisters, never throws
    expect(f.api.unregister).toHaveBeenCalledTimes(1);
  });
  it('is quiet when the server cannot be reached while stopping', async () => {
    const f = fakes();
    f.api.unregister.mockRejectedValue(new Error('offline'));
    await expect(stopPushForThisPhone(f.deps)).resolves.toBeUndefined();
  });
});

describe('offering alerts after a question is asked', () => {
  it('shows the phone\'s permission question once, when it has not been asked', async () => {
    const f = fakes({ permission: 'undetermined' });
    await offerPushAfterAsking(f.deps, f.reminders);
    expect(f.reminders.request).toHaveBeenCalledTimes(1);
    expect(f.api.register).toHaveBeenCalled();
    await offerPushAfterAsking(f.deps, f.reminders);
    expect(f.reminders.request).toHaveBeenCalledTimes(1);
  });
  it('never asks when alerts are off, or the phone was already asked', async () => {
    useSettingsStore.setState({ pushAlerts: false });
    const off = fakes({ permission: 'undetermined' });
    await offerPushAfterAsking(off.deps, off.reminders);
    expect(off.reminders.request).not.toHaveBeenCalled();
    useSettingsStore.setState({ pushAlerts: true });
    const denied = fakes({ permission: 'denied' });
    await offerPushAfterAsking(denied.deps, denied.reminders);
    expect(denied.reminders.request).not.toHaveBeenCalled();
  });
});

describe('the API client', () => {
  const make = (f: jest.Mock<typeof fetch>, token: string | null = 'tok') => createPushApi(async () => token, f as unknown as typeof fetch);
  it('sends the session token and the right bodies', async () => {
    const f = jest.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    await make(f).register(TOKEN, 'android', 'en');
    await make(f).unregister(TOKEN);
    expect(String(f.mock.calls[0][0])).toBe('/api/push');
    expect(((f.mock.calls[0][1] as RequestInit).headers as Record<string, string>).authorization).toBe('Bearer tok');
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body))).toEqual({ action: 'register', token: TOKEN, platform: 'android', language: 'en' });
    expect(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body))).toEqual({ action: 'unregister', token: TOKEN });
  });
  it('fails when signed out or when the server refuses', async () => {
    await expect(make(jest.fn<typeof fetch>(), null).register(TOKEN, 'ios', 'en')).rejects.toThrow();
    await expect(make(jest.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 401 }))).unregister(TOKEN)).rejects.toThrow();
  });
});

describe('the Settings row', () => {
  const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
  const mounted: ReactTestRenderer[] = [];
  const render = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PushAlertsRow />);
    });
    mounted.push(r);
    return r;
  };
  afterEach(() => {
    mounted.splice(0).forEach((r) =>
      act(() => {
        r.unmount();
      }),
    );
  });

  it('shows the switch with its words', () => {
    const text = textOf(render().root);
    expect(text).toContain('Alerts about your questions');
  });
  it('switches off at once', async () => {
    const r = render();
    const sw = r.root.findAll((n) => typeof n.props.onValueChange === 'function')[0];
    await act(async () => {
      sw.props.onValueChange(false);
    });
    expect(useSettingsStore.getState().pushAlerts).toBe(false);
  });
  it('tells the student how to allow alerts when the phone refuses, and stays off', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    useSettingsStore.setState({ pushAlerts: false });
    const r = render();
    const sw = r.root.findAll((n) => typeof n.props.onValueChange === 'function')[0];
    // The phone in tests has no notifications at all, so asking comes back blocked.
    await act(async () => {
      sw.props.onValueChange(true);
    });
    expect(useSettingsStore.getState().pushAlerts).toBe(false);
    expect(alert).toHaveBeenCalled();
    alert.mockRestore();
  });
});
