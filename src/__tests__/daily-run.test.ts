import { describe, expect, it } from '@jest/globals';

import { dailyRun, dailyWeek, lastSevenDays } from '@/lib/daily-run';
import { wipeLocalAccountData } from '@/sync/documents';
import { useDailyQuestion } from '@/store/dailyQuestion';

describe('the daily question run of days', () => {
  it('counts days in a row ending today', () => {
    expect(dailyRun(['2026-12-05', '2026-12-06', '2026-12-07'], '2026-12-07')).toBe(3);
  });

  it('keeps yesterday’s run while today is still open, and stops at a missed day', () => {
    expect(dailyRun(['2026-12-03', '2026-12-05', '2026-12-06'], '2026-12-07')).toBe(2);
    expect(dailyRun(['2026-12-04'], '2026-12-07')).toBe(0);
    expect(dailyRun([], '2026-12-07')).toBe(0);
  });

  it('runs across a month end, in any order', () => {
    expect(dailyRun(['2026-12-01', '2026-11-30', '2026-11-29'], '2026-12-01')).toBe(3);
  });

  it('shows the week from Monday to Sunday with today marked', () => {
    // 7 December 2026 is a Monday; 13 December a Sunday.
    const monday = dailyWeek(['2026-12-07'], '2026-12-07');
    expect(monday.map((d) => d.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(monday[0]).toEqual({ day: '2026-12-07', on: true, today: true });
    const sunday = dailyWeek(['2026-12-10', '2026-12-12'], '2026-12-13');
    expect(sunday[0].day).toBe('2026-12-07');
    expect(sunday.filter((d) => d.on).map((d) => d.day)).toEqual(['2026-12-10', '2026-12-12']);
    expect(sunday[6]).toEqual({ day: '2026-12-13', on: false, today: true });
  });
});

describe('the last seven days', () => {
  it('ends today and keeps yesterday in sight on a Monday', () => {
    const strip = lastSevenDays(['2026-12-05', '2026-12-06'], '2026-12-07');
    expect(strip.map((d) => d.day)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
    expect(strip.map((d) => d.on)).toEqual([false, false, false, false, true, true, false]);
    expect(strip.filter((d) => d.today).map((d) => d.day)).toEqual(['2026-12-07']);
  });
});

describe('the daily question record', () => {
  it('records a day once and is wiped with the account', () => {
    useDailyQuestion.getState().markAnswered('2026-12-07');
    useDailyQuestion.getState().markAnswered('2026-12-07');
    useDailyQuestion.getState().markAnswered('2026-12-06');
    expect(useDailyQuestion.getState().days).toEqual(['2026-12-06', '2026-12-07']);
    wipeLocalAccountData();
    expect(useDailyQuestion.getState().days).toEqual([]);
  });
});
