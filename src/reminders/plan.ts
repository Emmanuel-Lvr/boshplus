import { translate } from '@/i18n';
import { addDays, dayKey } from '@/lib/progress';
import type { Language } from '@/store/settings';

/**
 * What the student's phone should be told to remind them of, as plain data. Pure rules (no notifications library, no
 * stores, no clock of its own: `now` is passed in) so every case can be tested. src/reminders/index.ts turns the plan into
 * real scheduled notifications.
 *
 * There are two kinds, both opt-in:
 *  - the daily reminder: repeats every day at the chosen time;
 *  - the streak alert: ONE notification, only while a streak is alive and nothing has been studied today. It is planned
 *    again whenever the student opens the app or studies, so it moves to tomorrow evening each time they are active, and
 *    if they stop coming back it fires once and then stays quiet: a lapsed student is not nagged.
 */

export const DAILY_ID = 'study-reminder';
export const STREAK_ID = 'streak-alert';

/** Where the streak alert normally goes: 8 pm, when school is over and the day is nearly done (minutes after midnight). */
export const STREAK_ALERT_MINUTES = 20 * 60;
/** The two notifications are never closer together than this. */
const MIN_GAP_MINUTES = 90;
/** Nothing is sent later than this. */
const LATEST_MINUTES = 23 * 60;

export interface ReminderSettings {
  reminders: boolean;
  reminderMinutes: number;
  streakAlert: boolean;
}

export interface ReminderInput {
  settings: ReminderSettings;
  /** Nobody gets reminders on a phone that is signed out: it could be someone else's. */
  signedIn: boolean;
  language: Language;
  /** The live streak (zero once a day has been missed) and the last day the student studied (`YYYY-MM-DD`). */
  streak: number;
  lastActive: string | null;
  now: Date;
}

export type PlannedTrigger = { kind: 'daily'; hour: number; minute: number } | { kind: 'date'; date: Date };

export interface PlannedNotification {
  id: typeof DAILY_ID | typeof STREAK_ID;
  title: string;
  body: string;
  trigger: PlannedTrigger;
}

/** The time the streak alert goes, moved later when the daily reminder is close to it, so the two never arrive together. */
export function streakAlertMinutes(dailyMinutes: number | null): number {
  if (dailyMinutes === null) return STREAK_ALERT_MINUTES;
  const clash = dailyMinutes > STREAK_ALERT_MINUTES - MIN_GAP_MINUTES && dailyMinutes < STREAK_ALERT_MINUTES + MIN_GAP_MINUTES;
  return clash ? Math.min(dailyMinutes + MIN_GAP_MINUTES, LATEST_MINUTES) : STREAK_ALERT_MINUTES;
}

const atMinutes = (day: string, minutes: number): Date => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
};

/** Which of the three daily messages: it changes from day to day so the reminder does not read the same every time. */
function dailyVariant(day: string): 1 | 2 | 3 {
  const [, m, d] = day.split('-').map(Number);
  return (((m * 31 + d) % 3) + 1) as 1 | 2 | 3;
}

function streakAlert(input: ReminderInput, dailyMinutes: number | null): PlannedNotification | null {
  const { streak, lastActive, now, language } = input;
  if (!input.settings.streakAlert || streak <= 0) return null;
  const today = dayKey(now);
  const minutes = streakAlertMinutes(dailyMinutes);
  const todays = atMinutes(today, minutes);

  let when: Date;
  if (lastActive === today) {
    // Studied today, so the streak is safe tonight. It is next at risk tomorrow evening.
    when = atMinutes(addDays(today, 1), minutes);
  } else if (todays.getTime() > now.getTime() + 60_000) {
    // Not yet today, and the alert time has not come: tonight.
    when = todays;
  } else {
    // Not studied today and it is already too late for tonight's alert. By tomorrow the streak will have ended: nothing to protect.
    return null;
  }
  return {
    id: STREAK_ID,
    title: translate(language, 'reminder.streakTitle'),
    body: streak === 1 ? translate(language, 'reminder.streakOne') : translate(language, 'reminder.streakMany', { days: streak }),
    trigger: { kind: 'date', date: when },
  };
}

/** Everything the phone should have scheduled right now. An empty list means "nothing": the caller then cancels whatever was there. */
export function planReminders(input: ReminderInput): PlannedNotification[] {
  if (!input.signedIn) return [];
  const { settings, language, now } = input;
  const planned: PlannedNotification[] = [];

  const dailyMinutes = settings.reminders ? settings.reminderMinutes : null;
  if (dailyMinutes !== null) {
    planned.push({
      id: DAILY_ID,
      title: translate(language, 'reminder.dailyTitle'),
      body: translate(language, `reminder.daily${dailyVariant(dayKey(now))}`),
      trigger: { kind: 'daily', hour: Math.floor(dailyMinutes / 60), minute: dailyMinutes % 60 },
    });
  }
  const alert = streakAlert(input, dailyMinutes);
  if (alert) planned.push(alert);
  return planned;
}

/** "6:00 pm" in English, "18 h 00" in French. */
export function formatReminderTime(minutes: number, language: Language): string {
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, '0');
  if (language === 'fr') return `${h} h ${m}`;
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

/** The times offered in Settings (minutes after midnight): before school, lunch, after school, evening, night. */
export const REMINDER_TIMES = [7 * 60, 12 * 60 + 30, 16 * 60, 18 * 60, 21 * 60] as const;
