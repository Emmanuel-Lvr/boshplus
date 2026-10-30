/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { dailyTarget, dueCount, hasReport, MIN_DAILY_MINUTES, reportLine, todayPlan, weeklyReport } from '@/lib/today';

describe('the daily target', () => {
  it('spreads the weekly goal over seven days, rounded up to 5 minutes', () => {
    expect([150, 210, 300, 420].map(dailyTarget)).toEqual([25, 30, 45, 60]);
  });
  it('never asks for less than ten minutes', () => {
    expect(dailyTarget(30)).toBe(MIN_DAILY_MINUTES);
    expect(dailyTarget(0)).toBe(MIN_DAILY_MINUTES);
  });
});

describe('the plan for today', () => {
  const base = { weeklyGoal: 150, due: 0, examDays: null as number | null };
  it('asks for review first when cards are due', () => {
    expect(todayPlan({ ...base, minutesToday: 40, due: 12 }).action).toBe('revise');
  });
  it('asks for more study while time is left, and is done once the target is met', () => {
    expect(todayPlan({ ...base, minutesToday: 10 })).toMatchObject({ action: 'learn', target: 25, done: 10, left: 15, percent: 40 });
    expect(todayPlan({ ...base, minutesToday: 25 })).toMatchObject({ action: 'done', left: 0, percent: 100 });
    expect(todayPlan({ ...base, minutesToday: 90 })).toMatchObject({ left: 0, percent: 100 });
  });
  it('carries the exam countdown and cleans odd numbers', () => {
    expect(todayPlan({ ...base, minutesToday: -4, due: -2.7, examDays: 30 })).toMatchObject({ done: 0, due: 0, examDays: 30 });
    expect(todayPlan({ ...base, minutesToday: 3.6, due: 4.9 })).toMatchObject({ done: 4, due: 4 });
  });
});

describe('cards due', () => {
  it('counts cards due today or earlier, not later', () => {
    const cards = { a: { due: '2026-10-16' }, b: { due: '2026-10-17' }, c: { due: '2026-10-18' } };
    expect(dueCount(cards, '2026-10-17')).toBe(2);
    expect(dueCount({}, '2026-10-17')).toBe(0);
  });
});

describe('last week\'s report', () => {
  // Sunday 19 July 2026, so the last full week is Monday 6 to Sunday 12 July.
  const TODAY = '2026-07-19';
  const minutes = {
    '2026-06-29': 30, '2026-07-01': 30, // the week before: 60
    '2026-07-06': 60, '2026-07-08': 45, '2026-07-12': 45, // last week: 150
    '2026-07-13': 500, // this week: not counted
  };
  it('looks at the last full week, Monday to Sunday', () => {
    const r = weeklyReport('2026-07-19', minutes, 150);
    expect(r).toMatchObject({ from: '2026-07-06', total: 150, previous: 60, activeDays: 3, goalMet: true });
    expect(r.days).toEqual([60, 0, 45, 0, 0, 0, 45]);
    expect(r.best).toEqual({ key: '2026-07-06', minutes: 60 });
  });
  it('compares with the week before, and says nothing when there was none', () => {
    expect(weeklyReport(TODAY, minutes, 150).changePercent).toBe(150);
    expect(weeklyReport(TODAY, { '2026-07-08': 30 }, 150).changePercent).toBeNull();
    expect(weeklyReport(TODAY, { '2026-07-01': 30, '2026-07-08': 15 }, 150).changePercent).toBe(-50);
  });
  it('is the same report on any day of the current week', () => {
    expect(weeklyReport('2026-07-13', minutes, 150)).toEqual(weeklyReport('2026-07-19', minutes, 150));
  });
  it('knows when the goal was missed and when there is nothing to show', () => {
    expect(weeklyReport(TODAY, minutes, 300).goalMet).toBe(false);
    const empty = weeklyReport(TODAY, {}, 150);
    expect(hasReport(empty)).toBe(false);
    expect(empty.best).toBeNull();
    expect(hasReport(weeklyReport(TODAY, { '2026-07-01': 5 }, 150))).toBe(true);
  });
  it('writes one line, or nothing', () => {
    const words = { up: 'up {n}%', down: 'down {n}%', same: 'same as before' };
    expect(reportLine(weeklyReport(TODAY, minutes, 150), words)).toBe('2h 30m, up 150%');
    expect(reportLine(weeklyReport(TODAY, { '2026-07-01': 60, '2026-07-08': 30 }, 150), words)).toBe('30m, down 50%');
    expect(reportLine(weeklyReport(TODAY, { '2026-07-01': 60, '2026-07-08': 60 }, 150), words)).toBe('1h, same as before');
    expect(reportLine(weeklyReport(TODAY, { '2026-07-08': 20 }, 150), words)).toBe('20m');
    expect(reportLine(weeklyReport(TODAY, {}, 150), words)).toBeNull();
  });
});
