/** @jest-environment node */
import { beforeEach, describe, expect, it } from '@jest/globals';

import {
  clampGoal,
  formatDuration,
  goalPercent,
  heatLevel,
  heatmap,
  minutesOf,
  monthGrid,
  shiftMonth,
  studyStreak,
  totals,
  weekMinutes,
  weekStart,
} from '@/lib/study-time';
import { minutesByDay, secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';

// Sunday 19 July 2026: the day in the design this tracker follows.
const TODAY = '2026-07-19';

describe('heat levels and durations', () => {
  it('steps from none to heavy', () => {
    expect([0, 1, 14, 15, 29, 30, 59, 60, 300].map(heatLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it('turns seconds into whole minutes', () => {
    expect([0, 59, 60, 119, -5].map(minutesOf)).toEqual([0, 0, 1, 1, 0]);
  });
  it('writes a duration the short way', () => {
    expect([0, 45, 60, 85, 150, -3].map(formatDuration)).toEqual(['0m', '45m', '1h', '1h 25m', '2h 30m', '0m']);
  });
});

describe('weeks', () => {
  it('start on Monday', () => {
    expect(weekStart('2026-07-19')).toBe('2026-07-13'); // Sunday
    expect(weekStart('2026-07-13')).toBe('2026-07-13'); // Monday
    expect(weekStart('2026-07-16')).toBe('2026-07-13'); // Thursday
    expect(weekStart('2026-03-01')).toBe('2026-02-23'); // across a month
  });
  it('add up Monday to today only', () => {
    const m = { '2026-07-12': 99, '2026-07-13': 10, '2026-07-15': 20, '2026-07-19': 5, '2026-07-20': 500 };
    expect(weekMinutes(TODAY, m)).toBe(35);
    expect(weekMinutes('2026-07-14', m)).toBe(10);
  });
});

describe('the heat map', () => {
  const map = heatmap(TODAY, { '2026-07-19': 70, '2026-07-13': 20, '2026-01-01': 5 });
  it('is 26 weeks of 7 days, Monday first, ending with the week of today', () => {
    expect(map.columns).toHaveLength(26);
    expect(map.columns.every((c) => c.length === 7)).toBe(true);
    expect(map.columns[25][0].key).toBe('2026-07-13');
    expect(map.columns[25][6].key).toBe('2026-07-19');
    expect(map.columns[0][0].key).toBe('2026-01-19');
  });
  it('carries each day\'s minutes and level, and marks days after today', () => {
    expect(map.columns[25][6]).toMatchObject({ minutes: 70, level: 4, future: false });
    expect(map.columns[25][0]).toMatchObject({ minutes: 20, level: 2 });
    const later = heatmap('2026-07-15', {}).columns[25];
    expect(later.map((c) => c.future)).toEqual([false, false, false, true, true, true, true]);
  });
  it('labels each month once, above its first week', () => {
    const labels = map.months.map((m) => m.month);
    expect(labels).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(map.months[0].column).toBe(0);
  });
});

describe('the month calendar', () => {
  it('covers July 2026 in five Monday-first weeks with the neighbours greyed', () => {
    const weeks = monthGrid(2026, 6);
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toEqual({ key: '2026-06-29', day: 29, inMonth: false });
    expect(weeks[0][2]).toEqual({ key: '2026-07-01', day: 1, inMonth: true });
    expect(weeks[4][4]).toEqual({ key: '2026-07-31', day: 31, inMonth: true });
    expect(weeks[4][6]).toEqual({ key: '2026-08-02', day: 2, inMonth: false });
  });
  it('uses six weeks when the month needs them, and four when it fits (February 2027)', () => {
    expect(monthGrid(2026, 2)).toHaveLength(6); // March 2026 starts on a Sunday
    expect(monthGrid(2027, 1)).toHaveLength(4);
  });
  it('rolls the year over', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
  });
});

describe('streaks and totals', () => {
  it('counts the days in a row up to today', () => {
    expect(studyStreak(TODAY, { '2026-07-19': 5, '2026-07-18': 5, '2026-07-17': 1, '2026-07-15': 9 })).toBe(3);
  });
  it('does not break while today is still empty', () => {
    expect(studyStreak(TODAY, { '2026-07-18': 5, '2026-07-17': 5 })).toBe(2);
  });
  it('is zero after a missed day', () => {
    expect(studyStreak(TODAY, { '2026-07-17': 5 })).toBe(0);
    expect(studyStreak(TODAY, {})).toBe(0);
  });
  it('totals the minutes, the active days and the best day (the later one on a tie)', () => {
    expect(totals({ a: 10, '2026-07-01': 40, '2026-07-02': 40, z: 0 })).toEqual({ totalMinutes: 90, activeDays: 3, best: { key: '2026-07-02', minutes: 40 } });
    expect(totals({})).toEqual({ totalMinutes: 0, activeDays: 0, best: null });
  });
});

describe('the weekly goal', () => {
  it('stays in half-hour steps within limits', () => {
    expect([0, 10, 44, 46, 150, 5000, NaN].map(clampGoal)).toEqual([30, 30, 30, 60, 150, 1440, 150]);
  });
  it('shows how much is done, never more than 100', () => {
    expect([goalPercent(0, 150), goalPercent(75, 150), goalPercent(400, 150), goalPercent(10, 0)]).toEqual([0, 50, 100, 0]);
  });
});

describe('the study log', () => {
  beforeEach(() => useStudyLog.getState().reset());

  it('adds seconds to the day they were studied, and ignores nonsense', () => {
    const log = useStudyLog.getState();
    log.addSeconds(90, new Date(2026, 6, 19, 10, 0));
    log.addSeconds(45, new Date(2026, 6, 19, 22, 0));
    log.addSeconds(-5, new Date(2026, 6, 19));
    log.addSeconds(NaN, new Date(2026, 6, 19));
    log.addSeconds(0.4, new Date(2026, 6, 19));
    expect(secOf(useStudyLog.getState().days['2026-07-19'])).toBe(135);
    expect(Object.keys(useStudyLog.getState().days['2026-07-19'].by)).toEqual([useUserStore.getState().deviceId]);
    expect(minutesByDay(useStudyLog.getState().days)).toEqual({ '2026-07-19': 2 });
  });

  it('sets a day by hand, within a day\'s limits, and keeps a dated zero when it is cleared', () => {
    const log = useStudyLog.getState();
    log.setMinutes('2026-07-18', 45);
    expect(minutesByDay(useStudyLog.getState().days)['2026-07-18']).toBe(45);
    log.setMinutes('2026-07-18', 99999);
    expect(minutesByDay(useStudyLog.getState().days)['2026-07-18']).toBe(16 * 60);
    log.setMinutes('2026-07-18', 0);
    expect(secOf(useStudyLog.getState().days['2026-07-18'])).toBe(0);
    expect(Object.keys(useStudyLog.getState().days['2026-07-18'].by)).toHaveLength(1);
  });

  it('keeps a note with the day, tidied and short, and keeps an emptied note as a dated blank (so an older note elsewhere cannot come back)', () => {
    const log = useStudyLog.getState();
    log.setNote('2026-07-17', '  Maths   with\nAda  ');
    expect(useStudyLog.getState().days['2026-07-17']).toMatchObject({ by: {}, note: 'Maths with Ada' });
    log.setNote('2026-07-17', 'x'.repeat(500));
    expect(useStudyLog.getState().days['2026-07-17'].note).toHaveLength(200);
    log.setNote('2026-07-17', '   ');
    expect(useStudyLog.getState().days['2026-07-17'].note).toBe('');
  });

  it('keeps a note when time is cleared', () => {
    const log = useStudyLog.getState();
    log.setMinutes('2026-07-16', 30);
    log.setNote('2026-07-16', 'Past paper');
    log.setMinutes('2026-07-16', 0);
    expect(useStudyLog.getState().days['2026-07-16']).toMatchObject({ note: 'Past paper' });
    expect(secOf(useStudyLog.getState().days['2026-07-16'])).toBe(0);
  });

  it('takes up only this phone\'s share when a day is set by hand: another phone\'s time stays', () => {
    useStudyLog.setState({ days: { '2026-07-15': { by: { other: [600, 1] } } } });
    const log = useStudyLog.getState();
    log.setMinutes('2026-07-15', 25);
    expect(secOf(useStudyLog.getState().days['2026-07-15'])).toBe(25 * 60);
    expect(useStudyLog.getState().days['2026-07-15'].by.other).toEqual([600, 1]);
    log.setMinutes('2026-07-15', 5);
    expect(secOf(useStudyLog.getState().days['2026-07-15'])).toBe(600);
  });

  it('stops adding past a day\'s limit across phones', () => {
    useStudyLog.setState({ days: { '2026-07-14': { by: { other: [16 * 3600 - 10, 1] } } } });
    useStudyLog.getState().addSeconds(100, new Date(2026, 6, 14, 9));
    expect(secOf(useStudyLog.getState().days['2026-07-14'])).toBe(16 * 3600);
  });

  it('dates the goal when it changes', () => {
    useStudyLog.getState().setWeeklyGoal(180);
    expect(useStudyLog.getState().goalAt).toBeGreaterThan(0);
  });

  it('keeps the weekly goal valid, and resets everything', () => {
    const log = useStudyLog.getState();
    log.setWeeklyGoal(200);
    expect(useStudyLog.getState().weeklyGoal).toBe(210);
    log.setMinutes('2026-07-16', 30);
    log.reset();
    expect(useStudyLog.getState()).toMatchObject({ days: {}, weeklyGoal: 150, goalAt: 0 });
  });

  it('forgets the oldest days beyond about 400', () => {
    const log = useStudyLog.getState();
    for (let i = 0; i < 410; i += 1) log.setMinutes(`2025-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}x${i}`, 1);
    expect(Object.keys(useStudyLog.getState().days).length).toBeLessThanOrEqual(400);
  });
});
