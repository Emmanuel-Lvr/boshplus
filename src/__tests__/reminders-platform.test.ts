import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import { DAILY_ID, STREAK_ID, type PlannedNotification } from '@/reminders/plan';

const mockNotifications = {
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
  AndroidImportance: { DEFAULT: 5 },
  getPermissionsAsync: jest.fn<() => Promise<unknown>>(),
  requestPermissionsAsync: jest.fn<(options?: unknown) => Promise<unknown>>(),
  setNotificationChannelAsync: jest.fn<(id: string, channel: unknown) => Promise<unknown>>(async () => null),
  scheduleNotificationAsync: jest.fn<(request: unknown) => Promise<string>>(async () => 'id'),
  cancelScheduledNotificationAsync: jest.fn<(id: string) => Promise<void>>(async () => {}),
  getAllScheduledNotificationsAsync: jest.fn<() => Promise<{ identifier: string }[]>>(async () => []),
  setNotificationHandler: jest.fn<(handler: unknown) => void>(),
};
jest.mock('expo-notifications', () => mockNotifications);
// A development or store build, unless a test says it is Expo Go (which has no notifications module on Android).
let mockExpoGo = false;
jest.mock('expo', () => ({ isRunningInExpoGo: () => mockExpoGo }));

const daily: PlannedNotification = { id: DAILY_ID, title: 'Time to study', body: 'Go', trigger: { kind: 'daily', hour: 18, minute: 30 } };
const when = new Date(2026, 9, 8, 20, 0);
const streak: PlannedNotification = { id: STREAK_ID, title: 'Streak', body: 'Soon', trigger: { kind: 'date', date: when } };

const setOs = (os: 'ios' | 'android' | 'web') => jest.replaceProperty(Platform, 'OS', os);

/** The module keeps a little state (the Android channel, the foreground policy), so every test loads a fresh copy. */
const load = async () => {
  let platform!: typeof import('@/reminders/platform');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    platform = require('@/reminders/platform');
  });
  return platform;
};

describe('the phone adapter', () => {
  beforeEach(() => {
    Object.values(mockNotifications).forEach((v) => typeof v === 'function' && 'mockClear' in v && (v as jest.Mock).mockClear());
  });
  afterEach(() => {
    jest.restoreAllMocks();
    mockExpoGo = false;
  });

  it('treats Expo Go on Android as having no reminders, without loading the module that is missing there', async () => {
    setOs('android');
    mockExpoGo = true;
    const { reminderPlatform, installForegroundPolicy } = await load();
    expect(await reminderPlatform.permission()).toBe('unsupported');
    expect(await reminderPlatform.request()).toBe('unsupported');
    await reminderPlatform.replace([daily]);
    await installForegroundPolicy();
    expect(await reminderPlatform.scheduledIds()).toEqual([]);
    expect(mockNotifications.getPermissionsAsync).not.toHaveBeenCalled();
    expect(mockNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(mockNotifications.setNotificationHandler).not.toHaveBeenCalled();
  });

  describe('what the phone says about permission', () => {
    it.each([
      ['iOS authorised', { granted: true, canAskAgain: true, ios: { status: 2 } }, 'granted'],
      ['iOS provisional', { granted: false, canAskAgain: true, ios: { status: 3 } }, 'granted'],
      ['iOS not asked yet', { granted: false, canAskAgain: true, ios: { status: 0 } }, 'undetermined'],
      ['iOS refused', { granted: false, canAskAgain: false, ios: { status: 1 } }, 'denied'],
    ])('reads %s', async (_name, response, expected) => {
      setOs('ios');
      mockNotifications.getPermissionsAsync.mockResolvedValue(response);
      expect(await (await load()).reminderPlatform.permission()).toBe(expected);
    });

    it('reads an Android phone from the plain answer, because it has no iOS status', async () => {
      setOs('android');
      mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
      expect(await (await load()).reminderPlatform.permission()).toBe('granted');
      mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
      expect(await (await load()).reminderPlatform.permission()).toBe('undetermined');
      mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
      expect(await (await load()).reminderPlatform.permission()).toBe('denied');
    });

    it('asks with the phone\'s own question, without a badge, and reports the answer', async () => {
      setOs('ios');
      mockNotifications.requestPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, ios: { status: 2 } });
      expect(await (await load()).reminderPlatform.request()).toBe('granted');
      expect(mockNotifications.requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
    });
  });

  describe('scheduling', () => {
    it('replaces its own two reminders and schedules the new ones with fixed ids, so one can never pile up on another', async () => {
      setOs('ios');
      await (await load()).reminderPlatform.replace([daily, streak]);
      expect(mockNotifications.cancelScheduledNotificationAsync.mock.calls.map((c) => c[0]).sort()).toEqual([DAILY_ID, STREAK_ID].sort());
      expect(mockNotifications.scheduleNotificationAsync.mock.calls.map((c) => c[0])).toEqual([
        { identifier: DAILY_ID, content: { title: 'Time to study', body: 'Go' }, trigger: { type: 'daily', hour: 18, minute: 30, channelId: 'reminders' } },
        { identifier: STREAK_ID, content: { title: 'Streak', body: 'Soon' }, trigger: { type: 'date', date: when, channelId: 'reminders' } },
      ]);
    });

    it('cancels the old ones before it schedules, and schedules nothing when the plan is empty', async () => {
      setOs('ios');
      await (await load()).reminderPlatform.replace([]);
      expect(mockNotifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(2);
      expect(mockNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    });

    it('cancels only its own reminders, never anything else the app may have scheduled', async () => {
      setOs('ios');
      await (await load()).reminderPlatform.cancel();
      expect(mockNotifications.cancelScheduledNotificationAsync.mock.calls.map((c) => c[0]).sort()).toEqual([DAILY_ID, STREAK_ID].sort());
    });

    it('makes the Android channel once, before anything is shown', async () => {
      setOs('android');
      const { reminderPlatform } = await load();
      await reminderPlatform.replace([daily]);
      await reminderPlatform.replace([daily]);
      expect(mockNotifications.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
      expect(mockNotifications.setNotificationChannelAsync).toHaveBeenCalledWith('reminders', { name: 'Study reminders', importance: 5 });
    });

    it('does not make a channel on iOS, which has none', async () => {
      setOs('ios');
      await (await load()).reminderPlatform.replace([daily]);
      expect(mockNotifications.setNotificationChannelAsync).not.toHaveBeenCalled();
    });

    it('lists what is scheduled, for the development log', async () => {
      setOs('ios');
      mockNotifications.getAllScheduledNotificationsAsync.mockResolvedValue([{ identifier: DAILY_ID }]);
      expect(await (await load()).reminderPlatform.scheduledIds()).toEqual([DAILY_ID]);
    });
  });

  describe('on the web, where there are no notifications to schedule', () => {
    it('does nothing and says it is unsupported, without loading the library', async () => {
      setOs('web');
      const { reminderPlatform, installForegroundPolicy } = await load();
      expect(await reminderPlatform.permission()).toBe('unsupported');
      expect(await reminderPlatform.request()).toBe('unsupported');
      await reminderPlatform.replace([daily]);
      await reminderPlatform.cancel();
      expect(await reminderPlatform.scheduledIds()).toEqual([]);
      await installForegroundPolicy();
      expect(mockNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();
      expect(mockNotifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
      expect(mockNotifications.setNotificationHandler).not.toHaveBeenCalled();
    });
  });

  describe('while the app is open', () => {
    it('does not show a reminder on top of the student who is already studying, and sets that up only once', async () => {
      setOs('ios');
      const { installForegroundPolicy } = await load();
      await installForegroundPolicy();
      await installForegroundPolicy();
      expect(mockNotifications.setNotificationHandler).toHaveBeenCalledTimes(1);
      const handler = (mockNotifications.setNotificationHandler.mock.calls[0][0] as { handleNotification: () => Promise<unknown> }).handleNotification;
      expect(await handler()).toEqual({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
    });
  });
});
