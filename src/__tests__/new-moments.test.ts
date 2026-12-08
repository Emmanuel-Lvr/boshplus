import { describe, expect, it } from '@jest/globals';

import { climbSteps } from '@/components/moments/NewMoments';
import { countdownKey, daysBetween, freezeKey, freezeToShow, homeExtraFor, isPerfect, leagueResultKey, recapKey, recapWorthIt, weekRecap, welcomeBackKey } from '@/lib/new-moments';
import { parseLeagueQuery } from '@/server/league';

const base = {
  seen: [] as string[],
  today: '2026-12-09',
  now: new Date(2026, 11, 9, 10),
  frozenDays: [] as string[],
  streak: 4,
  longestStreak: 9,
  lastActive: '2026-12-08' as string | null,
  daysLeft: 45 as number | null,
  examDate: '2027-01-23' as string | null,
  recapWorth: true,
};

describe('days between two dates', () => {
  it('counts calendar days, across months', () => {
    expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2);
    expect(daysBetween('2026-12-02', '2026-12-02')).toBe(0);
    expect(daysBetween('2026-12-05', '2026-12-02')).toBe(-3);
  });
});

describe('the streak freeze moment', () => {
  it('shows the newest covered day once, while it is recent', () => {
    expect(freezeToShow(['2026-12-01', '2026-12-08'], [], '2026-12-09')).toBe('2026-12-08');
    expect(freezeToShow(['2026-12-07'], [], '2026-12-09')).toBe('2026-12-07');
    expect(freezeToShow(['2026-12-08'], [freezeKey('2026-12-08')], '2026-12-09')).toBeNull();
  });

  it('does not play for an old freeze (for example one synced from another phone)', () => {
    expect(freezeToShow(['2026-12-01'], [], '2026-12-09')).toBeNull();
    expect(freezeToShow([], [], '2026-12-09')).toBeNull();
  });
});

describe('the welcome back moment', () => {
  it('welcomes a student back after 3 or more days with no streak, once per break', () => {
    expect(welcomeBackKey({ streak: 0, longestStreak: 21, lastActive: '2026-12-05', today: '2026-12-09' })).toBe('back:2026-12-05');
    expect(welcomeBackKey({ streak: 0, longestStreak: 21, lastActive: '2026-12-06', today: '2026-12-09' })).toBe('back:2026-12-06');
  });

  it('stays quiet for a short gap, a live streak or a brand-new student', () => {
    expect(welcomeBackKey({ streak: 0, longestStreak: 21, lastActive: '2026-12-07', today: '2026-12-09' })).toBeNull();
    expect(welcomeBackKey({ streak: 3, longestStreak: 21, lastActive: '2026-12-01', today: '2026-12-09' })).toBeNull();
    expect(welcomeBackKey({ streak: 0, longestStreak: 0, lastActive: null, today: '2026-12-09' })).toBeNull();
  });
});

describe('the perfect quiz', () => {
  it('needs every answer right on at least 5 questions', () => {
    expect(isPerfect(10, 10)).toBe(true);
    expect(isPerfect(5, 5)).toBe(true);
    expect(isPerfect(4, 4)).toBe(false);
    expect(isPerfect(9, 10)).toBe(false);
    expect(isPerfect(0, 0)).toBe(false);
  });
});

describe('the exam countdown milestones', () => {
  it('plays on 100, 60, 30, 7 and 1 days left, per exam date', () => {
    expect(countdownKey(30, '2027-01-08')).toBe('count:2027-01-08:30');
    expect(countdownKey(1, '2027-01-08')).toBe('count:2027-01-08:1');
    expect(countdownKey(31, '2027-01-08')).toBeNull();
    expect(countdownKey(0, '2027-01-08')).toBeNull();
    expect(countdownKey(null, null)).toBeNull();
  });
});

describe('the Sunday recap', () => {
  it('opens from 5 p.m. on Sunday, keyed by the week’s Monday', () => {
    expect(recapKey(new Date(2026, 11, 13, 18), '2026-12-13')).toBe('recap:2026-12-07');
    expect(recapKey(new Date(2026, 11, 13, 16), '2026-12-13')).toBeNull();
    expect(recapKey(new Date(2026, 11, 12, 20), '2026-12-12')).toBeNull();
  });

  it('adds up the week from the study and daily logs, and finds the best day', () => {
    const r = weekRecap('2026-12-13', { '2026-12-07': 20, '2026-12-10': 52, '2026-12-12': 30, '2026-12-06': 99 }, { '2026-12-08': { lessons: 2, questions: 30 }, '2026-12-10': { lessons: 1, questions: 15 }, '2026-12-01': { lessons: 9, questions: 9 } });
    expect(r.from).toBe('2026-12-07');
    expect(r.minutes).toBe(102);
    expect(r.best).toBe(3);
    expect(r.lessons).toBe(3);
    expect(r.questions).toBe(45);
    expect(recapWorthIt(r)).toBe(true);
    const empty = weekRecap('2026-12-13', {}, {});
    expect(empty.best).toBeNull();
    expect(recapWorthIt(empty)).toBe(false);
  });
});

describe('which Home moment plays', () => {
  it('plays at most one, the most important first', () => {
    expect(homeExtraFor({ ...base, frozenDays: ['2026-12-08'], daysLeft: 30 })).toEqual({ kind: 'freeze', key: 'freeze:2026-12-08', day: '2026-12-08' });
    expect(homeExtraFor({ ...base, streak: 0, lastActive: '2026-12-02', daysLeft: 30 })).toEqual({ kind: 'back', key: 'back:2026-12-02' });
    expect(homeExtraFor({ ...base, daysLeft: 30 })).toEqual({ kind: 'countdown', key: 'count:2027-01-23:30', daysLeft: 30 });
    expect(homeExtraFor({ ...base, today: '2026-12-13', now: new Date(2026, 11, 13, 19), lastActive: '2026-12-13' })).toEqual({ kind: 'recap', key: 'recap:2026-12-07' });
    expect(homeExtraFor(base)).toBeNull();
  });

  it('moves on to the next one once a moment has played', () => {
    const seen = ['freeze:2026-12-08'];
    expect(homeExtraFor({ ...base, seen, frozenDays: ['2026-12-08'], daysLeft: 30 })).toMatchObject({ kind: 'countdown' });
  });

  it('skips a recap for a week with nothing in it', () => {
    expect(homeExtraFor({ ...base, today: '2026-12-13', now: new Date(2026, 11, 13, 19), lastActive: '2026-12-13', recapWorth: false })).toBeNull();
  });
});

describe('the League week result', () => {
  it('is remembered per course and week', () => {
    expect(leagueResultKey('GCE_OL', '2026-11-30')).toBe('league:GCE_OL:2026-11-30');
  });

  it('can ask the server for the week that just ended', () => {
    expect(parseLeagueQuery(new URLSearchParams('path=GCE_OL&week=last'))).toEqual({ path: 'GCE_OL', last: true });
  });
});

describe('counters that climb', () => {
  it('steps up without repeating a value', () => {
    expect(climbSteps(10)).toEqual([0, 3, 5, 8, 10]);
    expect(climbSteps(2)).toEqual([0, 1, 2]);
    expect(climbSteps(4, 12, 4)).toEqual([12, 10, 8, 6, 4]);
  });
});
