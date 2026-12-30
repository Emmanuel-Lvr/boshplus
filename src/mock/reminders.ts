import { Platform } from 'react-native';

import { t, type StringKey } from '@/i18n';
import { loadNotifications } from '@/lib/notifications-module';
import { useSettingsStore } from '@/store/settings';

import { hour, myPapers, startsAt, subjectName } from './rules';
import { serverNow, useMock } from './store';
import type { MockDay } from './types';

/**
 * The two reminders of a booked Mock Exam Day, shown by the phone itself: the evening before at 18:00 and half an hour before the
 * student's first paper. They are separate from the daily study reminders and only exist while a seat is booked.
 */

const MIN = 60_000;
const CHANNEL = 'mock-day';

export interface MockReminder {
  id: string;
  at: number;
  title: StringKey;
  body: string;
}

/** The reminders still to come for a booked day (none without a seat). */
export function planMockReminders(day: MockDay | null, now: number): MockReminder[] {
  const mine = day ? myPapers(day) : [];
  if (!day || mine.length === 0) return [];
  const first = mine[0];
  const words = { subject: subjectName(first, useSettingsStore.getState().language), time: hour(first.startsAt) };
  // 18:00 in Cameroon (17:00 UTC) on the day before.
  const eve = Date.parse(`${day.day}T17:00:00Z`) - 24 * 60 * MIN;
  return [
    { id: 'mock-eve', at: eve, title: 'mock.remindEve' as const, body: t('mock.remindEveBody', words) },
    { id: 'mock-morning', at: startsAt(first) - 30 * MIN, title: 'mock.remindMorning' as const, body: t('mock.remindMorningBody', words) },
  ].filter((r) => r.at > now + MIN);
}

export async function clearMockReminders(): Promise<void> {
  try {
    if (Platform.OS === 'web') return;
    const n = await loadNotifications();
    if (n) await Promise.all(['mock-eve', 'mock-morning'].map((id) => n.cancelScheduledNotificationAsync(id)));
  } catch {
    // Nothing was scheduled, or notifications are not available here.
  }
}

/** Makes the phone's mock-day reminders match the booked seat. Resolves to whether reminders are allowed on this phone. Never asks. */
export async function syncMockReminders(): Promise<'on' | 'off' | 'unsupported'> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    const n = await loadNotifications();
    if (!n) return 'unsupported';
    await clearMockReminders();
    const permission = await n.getPermissionsAsync();
    if (!permission.granted && permission.ios?.status !== n.IosAuthorizationStatus.PROVISIONAL) return 'off';
    const { day, offset } = useMock.getState();
    if (Platform.OS === 'android') await n.setNotificationChannelAsync(CHANNEL, { name: t('mock.title'), importance: n.AndroidImportance.HIGH });
    for (const r of planMockReminders(day, serverNow())) {
      // The phone's own clock fires it, so the server's time is turned back into the phone's.
      await n.scheduleNotificationAsync({ identifier: r.id, content: { title: t(r.title), body: r.body }, trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: new Date(r.at - offset), channelId: CHANNEL } });
    }
    return 'on';
  } catch {
    return 'unsupported';
  }
}
