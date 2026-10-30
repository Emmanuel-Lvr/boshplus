import { AppState, Platform } from 'react-native';

import { dayKey, liveStreak } from '@/lib/progress';
import { useSessionStore } from '@/store/session';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

import { planReminders, type ReminderInput } from './plan';
import { installForegroundPolicy, reminderPlatform, type ReminderPlatform } from './platform';

/**
 * Study reminders: notifications the phone shows by itself, scheduled here and kept up to date. Everything is local:
 * nothing about a reminder is sent to our server, and they are separate for each phone (the choices are not synced).
 *
 * `startReminders()` keeps the phone's schedule matching what the student asked for. It re-plans when the app opens or
 * comes to the front, and when a setting, the language, the sign-in or the student's streak changes.
 */

export interface ReminderDeps {
  platform: ReminderPlatform;
  now: () => Date;
}

const defaults: ReminderDeps = { platform: reminderPlatform, now: () => new Date() };

/** Reminders need a phone: there is nothing to schedule on the web. */
export const remindersSupported = Platform.OS !== 'web';

/** What the plan is made from, read straight from the stores. */
export function readReminderInput(now: Date): ReminderInput {
  const { reminders, reminderMinutes, streakAlert, language } = useSettingsStore.getState();
  const { streak, lastActive, frozenDays } = useUserStore.getState();
  return {
    settings: { reminders, reminderMinutes, streakAlert },
    signedIn: useSessionStore.getState().signedIn,
    language,
    streak: liveStreak(streak, lastActive, dayKey(now), frozenDays),
    lastActive,
    now,
  };
}

/** One pass runs at a time, in order, so two quick changes cannot leave the phone half-scheduled. */
let queue: Promise<void> = Promise.resolve();

/** Makes the phone's scheduled reminders match the student's settings right now. Never throws. */
export function syncReminders(deps: ReminderDeps = defaults): Promise<void> {
  const pass = async () => {
    try {
      const input = readReminderInput(deps.now());
      const wanted = input.settings.reminders || input.settings.streakAlert;
      // Nobody asked for reminders, or nobody is signed in on this phone: make sure none is left scheduled.
      if (!wanted || !input.signedIn) return await deps.platform.cancel();
      // Reminders switched on, then notifications turned off in the phone's own settings: nothing can be shown.
      if ((await deps.platform.permission()) !== 'granted') return await deps.platform.cancel();
      await deps.platform.replace(planReminders(input));
      if (__DEV__ && process.env.NODE_ENV !== 'test') console.log('[reminders] scheduled:', (await deps.platform.scheduledIds()).join(', ') || 'nothing');
    } catch (error) {
      if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[reminders] could not schedule:', error);
    }
  };
  queue = queue.then(pass, pass);
  return queue;
}

/** How long to wait after a change before re-planning, so a burst of changes is planned once. */
const SETTLE_MS = 800;

export function startReminders(deps: ReminderDeps = defaults): () => void {
  void installForegroundPolicy();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncReminders(deps), SETTLE_MS);
  };

  const unsubscribe = [
    useSettingsStore.subscribe((s, p) => {
      if (s.reminders !== p.reminders || s.reminderMinutes !== p.reminderMinutes || s.streakAlert !== p.streakAlert || s.language !== p.language) soon();
    }),
    useUserStore.subscribe((s, p) => {
      if (s.streak !== p.streak || s.lastActive !== p.lastActive) soon();
    }),
    useSessionStore.subscribe((s, p) => {
      if (s.signedIn !== p.signedIn) soon();
    }),
  ];
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') soon();
  });

  void syncReminders(deps);
  return () => {
    clearTimeout(timer);
    unsubscribe.forEach((u) => u());
    app.remove();
  };
}

/**
 * Asks the phone for permission to show notifications, the first time it is needed. `blocked` means reminders cannot work
 * until the student allows them in the phone's own settings (the app may not ask a second time).
 */
export async function ensureReminderPermission(platform: ReminderPlatform = reminderPlatform): Promise<'granted' | 'blocked'> {
  try {
    let permission = await platform.permission();
    if (permission === 'undetermined') permission = await platform.request();
    return permission === 'granted' ? 'granted' : 'blocked';
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[reminders] could not ask for permission:', error);
    return 'blocked';
  }
}
