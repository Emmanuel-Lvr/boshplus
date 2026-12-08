import { router } from 'expo-router';

import { useForumSignal } from '@/community/signal';
import { playEvent } from '@/lib/sounds';
import { ensureReminderPermission } from '@/reminders';
import { reminderPlatform, type ReminderPlatform } from '@/reminders/platform';
import { notificationsApi } from '@/notifications/api';
import { useUnreadStore } from '@/notifications/unread';
import { useSettingsStore } from '@/store/settings';
import { pushApi, type PushApi } from './api';
import { pushPlatform, type PushPlatform } from './platform';

/** What the alerts need: the phone, our server, how to open a discussion and how to refresh the bell. Swapped in tests. */
export interface PushDeps {
  platform: PushPlatform;
  api: PushApi;
  open: (postId: string | null) => void;
  refreshBell: () => void;
  language: () => 'en' | 'fr';
}

const defaults: PushDeps = {
  platform: pushPlatform,
  api: pushApi,
  open: (postId) => router.push(postId ? { pathname: '/discussion', params: { id: postId } } : '/notifications'),
  refreshBell: () => {
    useForumSignal.getState().bump();
    notificationsApi.unread().then((n) => useUnreadStore.getState().set(n), () => undefined);
  },
  language: () => useSettingsStore.getState().language,
};

/** The token this run registered, so signing out or switching alerts off can take exactly this phone off the server. */
let registered: string | null = null;

/**
 * Registers this phone for alerts about the signed-in student's questions (when the student has alerts on and the phone has
 * given permission; it never asks by itself), opens the right discussion when an alert is tapped, and refreshes the bell when
 * one arrives. Returns how to stop. Failures are quiet: alerts are a convenience, and the inbox always has everything.
 */
export function startPush(deps: PushDeps = defaults): () => void {
  let stopped = false;
  void (async () => {
    if (!useSettingsStore.getState().pushAlerts || !deps.platform.os) return;
    const token = await deps.platform.token();
    if (stopped || !token) return;
    try {
      await deps.api.register(token, deps.platform.os, deps.language());
      registered = token;
    } catch {
      // Offline or signed out: tried again the next time the app starts.
    }
  })();
  const stopOpen = deps.platform.onOpen(deps.open);
  const stopArrive = deps.platform.onArrive(() => {
    // The phone shows no banner while the app is open, so a soft sound says something new is in the bell.
    playEvent('notification.arrive');
    deps.refreshBell();
  });
  return () => {
    stopped = true;
    stopOpen();
    stopArrive();
  };
}

/** Registers this phone now (after permission was given). Returns false when it could not (no token, offline). */
async function registerNow(deps: PushDeps): Promise<boolean> {
  if (!deps.platform.os) return false;
  const token = await deps.platform.token();
  if (!token) return false;
  try {
    await deps.api.register(token, deps.platform.os, deps.language());
    registered = token;
    return true;
  } catch {
    return false;
  }
}

/** Switching alerts on in Settings: asks the phone for permission if it has not been asked, then registers. `blocked`: the phone says no. */
export async function enablePushAlerts(deps: PushDeps = defaults, reminders: ReminderPlatform = reminderPlatform): Promise<'granted' | 'blocked'> {
  const answer = await ensureReminderPermission(reminders);
  if (answer === 'granted') await registerNow(deps);
  return answer;
}

/**
 * Right after a student asks a question is when alerts make sense ("tell me when someone answers"), so that is when the phone's
 * permission question is shown, once. Nothing happens if alerts are off, the phone was already asked, or it cannot show them.
 */
export async function offerPushAfterAsking(deps: PushDeps = defaults, reminders: ReminderPlatform = reminderPlatform): Promise<void> {
  if (!useSettingsStore.getState().pushAlerts) return;
  try {
    if ((await reminders.permission()) !== 'undetermined') return;
  } catch {
    return;
  }
  await enablePushAlerts(deps, reminders);
}

/** Takes this phone off the student's alerts (switching them off, or signing out). Quiet when there is nothing to remove. */
export async function stopPushForThisPhone(deps: PushDeps = defaults): Promise<void> {
  const token = registered ?? (await deps.platform.token());
  registered = null;
  if (!token) return;
  try {
    await deps.api.unregister(token);
  } catch {
    // Not reachable now: the phone moves to the next student who signs in, and an old one's alerts end when its token is rejected.
  }
}
