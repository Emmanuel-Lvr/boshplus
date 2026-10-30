import { describe, expect, it } from '@jest/globals';

import { STRINGS } from '@/i18n/strings';
import { DAILY_ID, formatReminderTime, planReminders, REMINDER_TIMES, STREAK_ALERT_MINUTES, STREAK_ID, streakAlertMinutes, type ReminderInput } from '@/reminders/plan';

/** Wednesday 7 October 2026, 15:00 on the phone's own clock unless a test says otherwise. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 9, day, hour, minute);
const TODAY = '2026-10-07';

type Overrides = Partial<Omit<ReminderInput, 'settings'>> & { settings?: Partial<ReminderInput['settings']> };

const input = (over: Overrides = {}): ReminderInput => ({
  signedIn: true,
  language: 'en',
  streak: 0,
  lastActive: null,
  now: at(7, 15),
  ...over,
  settings: { reminders: false, reminderMinutes: 18 * 60, streakAlert: false, ...over.settings },
});

const only = (planned: ReturnType<typeof planReminders>, id: string) => planned.find((p) => p.id === id);

describe('planning study reminders', () => {
  it('plans nothing unless the student asked for something', () => {
    expect(planReminders(input())).toEqual([]);
    expect(planReminders(input({ streak: 5, lastActive: TODAY }))).toEqual([]);
  });

  it('plans nothing on a phone where nobody is signed in, even with everything switched on', () => {
    expect(planReminders(input({ signedIn: false, streak: 5, settings: { reminders: true, streakAlert: true } }))).toEqual([]);
  });

  describe('the daily reminder', () => {
    it('repeats every day at the chosen time', () => {
      const [daily, ...rest] = planReminders(input({ settings: { reminders: true, reminderMinutes: 16 * 60 + 30 } }));
      expect(rest).toEqual([]);
      expect(daily).toMatchObject({ id: DAILY_ID, trigger: { kind: 'daily', hour: 16, minute: 30 } });
      expect(daily.title).toBe(STRINGS.en['reminder.dailyTitle']);
    });

    it('is written in the language the student chose', () => {
      const [daily] = planReminders(input({ language: 'fr', settings: { reminders: true } }));
      expect(daily.title).toBe(STRINGS.fr['reminder.dailyTitle']);
      expect(Object.values(STRINGS.fr)).toContain(daily.body);
    });

    it('says something different from one day to the next, from a small set of messages', () => {
      const bodies = new Set<string>();
      for (let day = 1; day <= 12; day++) bodies.add(planReminders(input({ now: at(day, 15), settings: { reminders: true } }))[0].body);
      expect(bodies.size).toBe(3);
      for (const body of bodies) expect([STRINGS.en['reminder.daily1'], STRINGS.en['reminder.daily2'], STRINGS.en['reminder.daily3']]).toContain(body);
    });

    it('never puts the student\'s name on the lock screen', () => {
      const [daily] = planReminders(input({ settings: { reminders: true } }));
      expect(`${daily.title} ${daily.body}`).not.toMatch(/\{|Student/);
    });
  });

  describe('the streak alert', () => {
    const alertFor = (over: Overrides) => only(planReminders(input({ ...over, settings: { streakAlert: true, ...over.settings } })), STREAK_ID);

    it('has nothing to protect when there is no streak', () => {
      expect(alertFor({ streak: 0, lastActive: null })).toBeUndefined();
    });

    it('goes this evening when the streak is alive and nothing has been studied today', () => {
      const planned = alertFor({ streak: 4, lastActive: '2026-10-06', now: at(7, 15) });
      expect(planned?.trigger).toEqual({ kind: 'date', date: at(7, 20) });
      expect(planned?.title).toBe(STRINGS.en['reminder.streakTitle']);
      expect(planned?.body).toBe('Your 4-day streak is about to end. One quick question keeps it alive.');
    });

    it('moves to tomorrow evening once the student has studied today', () => {
      const planned = alertFor({ streak: 4, lastActive: TODAY, now: at(7, 15) });
      expect(planned?.trigger).toEqual({ kind: 'date', date: at(8, 20) });
    });

    it('also moves to tomorrow when the student studied late in the evening, after the alert time', () => {
      expect(alertFor({ streak: 4, lastActive: TODAY, now: at(7, 22, 30) })?.trigger).toEqual({ kind: 'date', date: at(8, 20) });
    });

    it('stays quiet once it is too late tonight: by tomorrow the streak will be over', () => {
      expect(alertFor({ streak: 4, lastActive: '2026-10-06', now: at(7, 20, 30) })).toBeUndefined();
      // An alert needs more than a minute to spare, or it would arrive while the phone is still being unlocked.
      expect(alertFor({ streak: 4, lastActive: '2026-10-06', now: at(7, 19, 58) })?.trigger).toEqual({ kind: 'date', date: at(7, 20) });
      expect(alertFor({ streak: 4, lastActive: '2026-10-06', now: at(7, 19, 59) })).toBeUndefined();
    });

    it('says "1-day" for a streak of one, and works across the end of a month', () => {
      expect(alertFor({ streak: 1, lastActive: '2026-10-06' })?.body).toBe(STRINGS.en['reminder.streakOne']);
      const endOfMonth = alertFor({ streak: 3, lastActive: '2026-10-31', now: new Date(2026, 9, 31, 12) });
      expect(endOfMonth?.trigger).toEqual({ kind: 'date', date: new Date(2026, 10, 1, 20, 0) });
    });

    it('is written in French for a French student', () => {
      const planned = alertFor({ language: 'fr', streak: 3, lastActive: '2026-10-06' });
      expect(planned?.title).toBe(STRINGS.fr['reminder.streakTitle']);
      expect(planned?.body).toBe(STRINGS.fr['reminder.streakMany'].replace('{days}', '3'));
    });

    it('can be on while the daily reminder is off, and the other way round', () => {
      expect(planReminders(input({ streak: 2, lastActive: '2026-10-06', settings: { streakAlert: true } })).map((p) => p.id)).toEqual([STREAK_ID]);
      expect(planReminders(input({ streak: 2, lastActive: '2026-10-06', settings: { reminders: true } })).map((p) => p.id)).toEqual([DAILY_ID]);
      expect(planReminders(input({ streak: 2, lastActive: '2026-10-06', settings: { reminders: true, streakAlert: true } })).map((p) => p.id)).toEqual([DAILY_ID, STREAK_ID]);
    });
  });

  describe('keeping the two apart', () => {
    it('leaves the streak alert at 8 pm when the daily reminder is not near it', () => {
      for (const minutes of [7 * 60, 12 * 60 + 30, 16 * 60, 18 * 60, 21 * 60 + 31, 22 * 60]) expect(streakAlertMinutes(minutes)).toBe(STREAK_ALERT_MINUTES);
      expect(streakAlertMinutes(null)).toBe(STREAK_ALERT_MINUTES);
    });

    it('moves the streak alert at least 90 minutes after a daily reminder that is close to 8 pm, and never past 11 pm', () => {
      expect(streakAlertMinutes(19 * 60)).toBe(20 * 60 + 30);
      expect(streakAlertMinutes(20 * 60)).toBe(21 * 60 + 30);
      expect(streakAlertMinutes(20 * 60 + 30)).toBe(22 * 60);
      expect(streakAlertMinutes(21 * 60 + 29)).toBe(22 * 60 + 59);
      // Exactly 90 minutes apart is already far enough.
      expect(streakAlertMinutes(21 * 60 + 30)).toBe(STREAK_ALERT_MINUTES);
      expect(streakAlertMinutes(18 * 60 + 30)).toBe(STREAK_ALERT_MINUTES);
    });

    it('never plans the two notifications closer than 90 minutes on the same evening, for any daily time', () => {
      for (let minutes = 0; minutes < 24 * 60; minutes += 15) {
        const gap = Math.abs(streakAlertMinutes(minutes) - minutes);
        expect(gap).toBeGreaterThanOrEqual(90);
        expect(streakAlertMinutes(minutes)).toBeLessThanOrEqual(23 * 60);
      }
    });

    it('uses the shifted time in the plan', () => {
      const planned = planReminders(input({ streak: 2, lastActive: '2026-10-06', settings: { reminders: true, reminderMinutes: 20 * 60, streakAlert: true } }));
      expect(only(planned, STREAK_ID)?.trigger).toEqual({ kind: 'date', date: at(7, 21, 30) });
    });
  });
});

describe('showing a time', () => {
  it('writes 12-hour times in English, with 12 for noon and midnight', () => {
    expect(formatReminderTime(7 * 60, 'en')).toBe('7:00 am');
    expect(formatReminderTime(12 * 60 + 30, 'en')).toBe('12:30 pm');
    expect(formatReminderTime(18 * 60, 'en')).toBe('6:00 pm');
    expect(formatReminderTime(0, 'en')).toBe('12:00 am');
    expect(formatReminderTime(12 * 60, 'en')).toBe('12:00 pm');
  });

  it('writes 24-hour times in French', () => {
    expect(formatReminderTime(18 * 60, 'fr')).toBe('18 h 00');
    expect(formatReminderTime(7 * 60 + 5, 'fr')).toBe('7 h 05');
  });

  it('offers times that are all valid, in order, and includes the default of 6 pm', () => {
    expect([...REMINDER_TIMES]).toEqual([...REMINDER_TIMES].sort((a, b) => a - b));
    for (const minutes of REMINDER_TIMES) expect(minutes).toBeLessThan(24 * 60);
    expect(REMINDER_TIMES).toContain(18 * 60);
  });
});
