import { Platform } from 'react-native';

import { loadNotifications, type Notifications } from '@/lib/notifications-module';

import { DAILY_ID, STREAK_ID, type PlannedNotification } from './plan';

/**
 * The only file that talks to expo-notifications. It is loaded on demand and only on a phone, so the web build and the
 * server (which render the app too) never touch native code, and tests can swap in a fake with the same shape.
 */

/** `granted`: reminders may be shown. `denied`: the student (or their phone) said no, and the app may not ask again. `undetermined`: not asked yet. */
export type ReminderPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface ReminderPlatform {
  /** The current permission, without asking. */
  permission: () => Promise<ReminderPermission>;
  /** Shows the phone's permission question (once, the first time). */
  request: () => Promise<ReminderPermission>;
  /** Makes the phone's scheduled reminders exactly `planned`: our two are replaced, anything else is left alone. */
  replace: (planned: PlannedNotification[]) => Promise<void>;
  /** Removes both of our reminders. */
  cancel: () => Promise<void>;
  /** What is scheduled now, for the development log. */
  scheduledIds: () => Promise<string[]>;
}

const CHANNEL = 'reminders';
let channelReady = false;



function permissionOf(n: Notifications, status: Awaited<ReturnType<Notifications['getPermissionsAsync']>>): ReminderPermission {
  const ios = status.ios?.status;
  const iosAllowed = ios === n.IosAuthorizationStatus.AUTHORIZED || ios === n.IosAuthorizationStatus.PROVISIONAL || ios === n.IosAuthorizationStatus.EPHEMERAL;
  if (status.granted || iosAllowed) return 'granted';
  // iOS reports "not determined" until the question has been asked; Android says canAskAgain while it still can.
  if (ios === n.IosAuthorizationStatus.NOT_DETERMINED || (ios === undefined && status.canAskAgain)) return 'undetermined';
  return 'denied';
}

/** Android needs a channel before anything is shown; iOS has none. Made once per run. */
async function prepare(n: Notifications): Promise<void> {
  if (Platform.OS !== 'android' || channelReady) return;
  await n.setNotificationChannelAsync(CHANNEL, { name: 'Study reminders', importance: n.AndroidImportance.DEFAULT });
  channelReady = true;
}

export const reminderPlatform: ReminderPlatform = {
  permission: async () => {
    if (Platform.OS === 'web') return 'unsupported';
    const n = await loadNotifications();
    if (!n) return 'unsupported';
    return permissionOf(n, await n.getPermissionsAsync());
  },

  request: async () => {
    if (Platform.OS === 'web') return 'unsupported';
    const n = await loadNotifications();
    if (!n) return 'unsupported';
    await prepare(n);
    return permissionOf(n, await n.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } }));
  },

  replace: async (planned) => {
    if (Platform.OS === 'web') return;
    const n = await loadNotifications();
    if (!n) return;
    await prepare(n);
    await Promise.all([n.cancelScheduledNotificationAsync(DAILY_ID), n.cancelScheduledNotificationAsync(STREAK_ID)]);
    for (const item of planned) {
      const trigger =
        item.trigger.kind === 'daily'
          ? { type: n.SchedulableTriggerInputTypes.DAILY, hour: item.trigger.hour, minute: item.trigger.minute, channelId: CHANNEL }
          : { type: n.SchedulableTriggerInputTypes.DATE, date: item.trigger.date, channelId: CHANNEL };
      await n.scheduleNotificationAsync({ identifier: item.id, content: { title: item.title, body: item.body }, trigger });
    }
  },

  cancel: async () => {
    if (Platform.OS === 'web') return;
    const n = await loadNotifications();
    if (!n) return;
    await Promise.all([n.cancelScheduledNotificationAsync(DAILY_ID), n.cancelScheduledNotificationAsync(STREAK_ID)]);
  },

  scheduledIds: async () => {
    if (Platform.OS === 'web') return [];
    const n = await loadNotifications();
    if (!n) return [];
    return (await n.getAllScheduledNotificationsAsync()).map((s) => s.identifier);
  },
};

/** While the student is inside the app they are already studying: a reminder that arrives then is not shown. Set once. */
let handlerSet = false;
export async function installForegroundPolicy(): Promise<void> {
  if (Platform.OS === 'web' || handlerSet) return;
  handlerSet = true;
  const n = await loadNotifications();
  if (!n) return;
  n.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
  });
}
