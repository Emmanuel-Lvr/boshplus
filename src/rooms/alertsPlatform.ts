import { Platform } from 'react-native';

import { reminderPlatform, type ReminderPermission } from '@/reminders/platform';

import { ROOM_ALERT_PREFIX } from './alerts';

/**
 * The only file that schedules a study room's alerts. Like the study reminders it loads expo-notifications on demand and
 * only on a phone, and tests swap in a fake with the same shape. Our alerts have their own identifiers (the prefix), so
 * replacing or cancelling them never touches the study reminders, and the reverse.
 */

export interface ScheduledRoomAlert {
  id: string;
  /** When it goes, in the phone's clock. */
  at: Date;
  title: string;
  body: string;
}

export interface RoomAlertPlatform {
  /** The current permission, without asking. */
  permission: () => Promise<ReminderPermission>;
  /** Shows the phone's permission question (once, the first time). */
  request: () => Promise<ReminderPermission>;
  /** Makes the room's scheduled alerts exactly `alerts`. */
  replace: (alerts: ScheduledRoomAlert[]) => Promise<void>;
  /** Removes every alert of a room. */
  cancel: () => Promise<void>;
}

const CHANNEL = 'study-room';
let channelReady = false;

type Notifications = typeof import('expo-notifications');

async function load(): Promise<Notifications> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications');
}

async function prepare(n: Notifications): Promise<void> {
  if (Platform.OS !== 'android' || channelReady) return;
  await n.setNotificationChannelAsync(CHANNEL, { name: 'Study room', importance: n.AndroidImportance.HIGH });
  channelReady = true;
}

async function cancelOurs(n: Notifications): Promise<void> {
  const scheduled = await n.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((s) => s.identifier.startsWith(ROOM_ALERT_PREFIX)).map((s) => n.cancelScheduledNotificationAsync(s.identifier)));
}

export const roomAlertPlatform: RoomAlertPlatform = {
  permission: () => reminderPlatform.permission(),
  request: () => reminderPlatform.request(),

  replace: async (alerts) => {
    if (Platform.OS === 'web') return;
    const n = await load();
    await prepare(n);
    await cancelOurs(n);
    for (const a of alerts) {
      await n.scheduleNotificationAsync({
        identifier: a.id,
        content: { title: a.title, body: a.body, sound: true },
        trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: a.at, channelId: CHANNEL },
      });
    }
  },

  cancel: async () => {
    if (Platform.OS === 'web') return;
    const n = await load();
    await cancelOurs(n);
  },
};
