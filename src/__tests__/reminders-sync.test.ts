import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AppState } from 'react-native';

import { ensureReminderPermission, startReminders, syncReminders, type ReminderDeps } from '@/reminders';
import { DAILY_ID, STREAK_ID, type PlannedNotification } from '@/reminders/plan';
import type { ReminderPermission, ReminderPlatform } from '@/reminders/platform';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

// The real notifications library is not needed here: a fake phone records what it is told.
jest.mock('@/reminders/platform', () => ({ reminderPlatform: {}, installForegroundPolicy: jest.fn(async () => {}) }));

const NOW = new Date(2026, 9, 7, 15, 0);

function fakePhone(permission: ReminderPermission = 'granted') {
  const log: string[] = [];
  const state = { permission, scheduled: [] as PlannedNotification[], requestAnswer: 'granted' as ReminderPermission, failWith: null as Error | null };
  const platform: ReminderPlatform = {
    permission: async () => state.permission,
    request: async () => {
      log.push('request');
      state.permission = state.requestAnswer;
      return state.permission;
    },
    replace: async (planned) => {
      if (state.failWith) throw state.failWith;
      log.push(`replace:${planned.map((p) => p.id).join('+') || 'none'}`);
      state.scheduled = planned;
    },
    cancel: async () => {
      log.push('cancel');
      state.scheduled = [];
    },
    scheduledIds: async () => state.scheduled.map((p) => p.id),
  };
  const deps: ReminderDeps = { platform, now: () => NOW };
  return { platform, deps, log, state };
}

const settings = (patch: Partial<ReturnType<typeof useSettingsStore.getState>> = {}) => useSettingsStore.setState({ reminders: false, reminderMinutes: 18 * 60, streakAlert: false, language: 'en', ...patch });

describe('keeping the phone\'s schedule matching the settings', () => {
  beforeEach(() => {
    settings();
    useSessionStore.setState({ signedIn: true });
    useUserStore.setState({ streak: 0, lastActive: null });
  });

  it('schedules the daily reminder when it is switched on and the phone allows notifications', async () => {
    settings({ reminders: true, reminderMinutes: 7 * 60 });
    const { deps, state, log } = fakePhone('granted');
    await syncReminders(deps);
    expect(log).toEqual(['replace:' + DAILY_ID]);
    expect(state.scheduled[0].trigger).toEqual({ kind: 'daily', hour: 7, minute: 0 });
  });

  it('schedules both when both are on and a streak is alive', async () => {
    settings({ reminders: true, streakAlert: true });
    useUserStore.setState({ streak: 3, lastActive: '2026-10-06' });
    const { deps, log } = fakePhone('granted');
    await syncReminders(deps);
    expect(log).toEqual([`replace:${DAILY_ID}+${STREAK_ID}`]);
  });

  it('clears everything when the student has nothing switched on', async () => {
    const { deps, log } = fakePhone('granted');
    await syncReminders(deps);
    expect(log).toEqual(['cancel']);
  });

  it('clears everything on a phone where nobody is signed in', async () => {
    settings({ reminders: true, streakAlert: true });
    useSessionStore.setState({ signedIn: false });
    const { deps, log, state } = fakePhone('granted');
    state.scheduled = [{ id: DAILY_ID } as PlannedNotification];
    await syncReminders(deps);
    expect(log).toEqual(['cancel']);
    expect(state.scheduled).toEqual([]);
  });

  it('schedules nothing, and removes what was there, when notifications are turned off in the phone\'s own settings', async () => {
    settings({ reminders: true });
    const { deps, log } = fakePhone('denied');
    await syncReminders(deps);
    expect(log).toEqual(['cancel']);
  });

  it('never asks the phone for permission by itself: only the switches in Settings do that', async () => {
    settings({ reminders: true });
    const { deps, log } = fakePhone('undetermined');
    await syncReminders(deps);
    expect(log).not.toContain('request');
    expect(log).toEqual(['cancel']);
  });

  it('plans from the streak as it is now: a streak that has already ended gets no alert', async () => {
    settings({ streakAlert: true });
    useUserStore.setState({ streak: 9, lastActive: '2026-10-01' });
    const { deps, log } = fakePhone('granted');
    await syncReminders(deps);
    expect(log).toEqual(['replace:none']);
  });

  it('does not throw when the phone refuses to schedule, so a failure never takes the app down', async () => {
    settings({ reminders: true });
    const { deps, state } = fakePhone('granted');
    state.failWith = new Error('native module unavailable');
    await expect(syncReminders(deps)).resolves.toBeUndefined();
  });

  it('runs passes one at a time, in the order they were asked for', async () => {
    settings({ reminders: true });
    const order: string[] = [];
    const { deps, platform } = fakePhone('granted');
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    platform.replace = async (planned) => {
      order.push(`start:${planned[0]?.id}`);
      await gate;
      order.push('end');
    };
    const first = syncReminders(deps);
    const second = syncReminders(deps);
    // Give the first pass time to reach the phone. The second must still be waiting behind it.
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(order).toEqual(['start:' + DAILY_ID]);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['start:' + DAILY_ID, 'end', 'start:' + DAILY_ID, 'end']);
  });
});

describe('asking the phone for permission', () => {
  it('does not ask again when the phone has already said yes', async () => {
    const { platform, log } = fakePhone('granted');
    expect(await ensureReminderPermission(platform)).toBe('granted');
    expect(log).toEqual([]);
  });

  it('asks the first time, and reports what the student answered', async () => {
    const yes = fakePhone('undetermined');
    expect(await ensureReminderPermission(yes.platform)).toBe('granted');
    expect(yes.log).toEqual(['request']);
    const no = fakePhone('undetermined');
    no.state.requestAnswer = 'denied';
    expect(await ensureReminderPermission(no.platform)).toBe('blocked');
  });

  it('does not ask again after a refusal: it can only point the student to the phone\'s settings', async () => {
    const { platform, log } = fakePhone('denied');
    expect(await ensureReminderPermission(platform)).toBe('blocked');
    expect(log).toEqual([]);
  });

  it('counts a phone that cannot do notifications, or a failed question, as blocked', async () => {
    expect(await ensureReminderPermission(fakePhone('unsupported').platform)).toBe('blocked');
    const broken = fakePhone('undetermined');
    broken.platform.permission = async () => {
      throw new Error('boom');
    };
    expect(await ensureReminderPermission(broken.platform)).toBe('blocked');
  });
});

describe('re-planning while the app runs', () => {
  let stop: (() => void) | undefined;
  let handler: ((state: string) => void) | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    settings();
    useSessionStore.setState({ signedIn: true });
    useUserStore.setState({ streak: 0, lastActive: null });
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: (state: string) => void) => {
      handler = listener;
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => {
    stop?.();
    stop = undefined;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const settle = async () => {
    await jest.advanceTimersByTimeAsync(1000);
  };

  it('plans once when the app starts', async () => {
    const { deps, log } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    expect(log).toEqual(['cancel']);
  });

  it('plans again after the student switches the reminder on, once, however many changes came together', async () => {
    const { deps, log } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    log.length = 0;
    useSettingsStore.getState().setReminders(true);
    useSettingsStore.getState().setReminderMinutes(21 * 60);
    useSettingsStore.getState().setReminderMinutes(16 * 60);
    await settle();
    expect(log).toEqual(['replace:' + DAILY_ID]);
  });

  it('plans again when the language changes, because the messages are written in it', async () => {
    settings({ reminders: true });
    const { deps, log, state } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    log.length = 0;
    useSettingsStore.getState().setLanguage('fr');
    await settle();
    expect(log).toEqual(['replace:' + DAILY_ID]);
    expect(state.scheduled[0].title).toContain('réviser');
  });

  it('plans again when the student studies, so tonight\'s streak alert moves to tomorrow', async () => {
    settings({ streakAlert: true });
    useUserStore.setState({ streak: 3, lastActive: '2026-10-06' });
    const { deps, state } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    expect(state.scheduled[0].trigger).toEqual({ kind: 'date', date: new Date(2026, 9, 7, 20, 0) });
    useUserStore.setState({ streak: 4, lastActive: '2026-10-07' });
    await settle();
    expect(state.scheduled[0].trigger).toEqual({ kind: 'date', date: new Date(2026, 9, 8, 20, 0) });
  });

  it('removes the reminders when the student signs out', async () => {
    settings({ reminders: true });
    const { deps, log, state } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    expect(state.scheduled).toHaveLength(1);
    log.length = 0;
    useSessionStore.setState({ signedIn: false });
    await settle();
    expect(log).toEqual(['cancel']);
    expect(state.scheduled).toEqual([]);
  });

  it('ignores changes that have nothing to do with reminders', async () => {
    settings({ reminders: true });
    const { deps, log } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    log.length = 0;
    useSettingsStore.getState().setSoundEffects(false);
    useSettingsStore.getState().setOllieTips(false);
    await settle();
    expect(log).toEqual([]);
  });

  it('looks again when the app comes back to the front, in case the phone\'s settings changed meanwhile', async () => {
    settings({ reminders: true });
    const { deps, log, state } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    log.length = 0;
    state.permission = 'denied';
    handler?.('background');
    await settle();
    expect(log).toEqual([]);
    handler?.('active');
    await settle();
    expect(log).toEqual(['cancel']);
  });

  it('stops listening when it is stopped', async () => {
    settings();
    const { deps, log } = fakePhone('granted');
    stop = startReminders(deps);
    await settle();
    stop();
    stop = undefined;
    log.length = 0;
    useSettingsStore.getState().setReminders(true);
    await settle();
    expect(log).toEqual([]);
  });
});
