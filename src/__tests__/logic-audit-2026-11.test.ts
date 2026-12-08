import { beforeEach, describe, expect, it } from '@jest/globals';

import { useEduStore } from '@/edu/store';
import { advanceStreak, dayKey } from '@/lib/progress';
import { useMilestoneStore } from '@/notifications/milestones';
import { useScanFavourites } from '@/smartscan/favourites';
import { useOllieStore } from '@/store/ollie';
import { useSavedCards } from '@/store/savedCards';
import { useScanStore } from '@/store/scan';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

/** The November 2026 logic audit: each test pins one bug that was found and fixed. */

const reset = (): void => {
  useUserStore.setState({ totalXp: 0, xpLedger: {}, deviceId: 'dTest', streak: 0, longestStreak: 0, lastActive: null, daily: {}, scores: {}, lastReward: null, frozenDays: [], freezesEarned: 0 });
};

describe('streak', () => {
  it('keeps the streak when the last active day is later than today (synced from a phone ahead, or a clock set back)', () => {
    expect(advanceStreak(7, '2026-11-24', '2026-11-23')).toBe(7);
    expect(advanceStreak(7, '2026-11-23', '2026-11-23')).toBe(7);
    expect(advanceStreak(7, '2026-11-22', '2026-11-23')).toBe(8);
    expect(advanceStreak(7, '2026-11-20', '2026-11-23')).toBe(1);
  });

  it('never moves the last active day backwards when studying', () => {
    reset();
    const ahead = '2999-01-01';
    useUserStore.setState({ streak: 5, lastActive: ahead });
    useUserStore.getState().completeSession({ academicPath: 'GCE_OL', xp: 10, answered: 2, correct: 2, source: 'quiz' });
    expect(useUserStore.getState().streak).toBe(5);
    expect(useUserStore.getState().lastActive).toBe(ahead);
  });
});

describe('XP earned outside a quiz or lesson', () => {
  beforeEach(reset);

  it("counts towards today's XP (weekly chart, league) without moving the streak", () => {
    useUserStore.getState().grantXp(30);
    const s = useUserStore.getState();
    const today = s.daily[dayKey()];
    expect(s.totalXp).toBe(30);
    expect(today.xp).toBe(30);
    expect(today.by?.dTest.xp).toBe(30);
    expect(today.questions).toBe(0);
    expect(s.streak).toBe(0);
    expect(s.lastActive).toBeNull();
  });

  it('adds to a day that already has study in it', () => {
    useUserStore.getState().completeSession({ academicPath: 'GCE_OL', xp: 20, answered: 4, correct: 3, source: 'quiz' });
    useUserStore.getState().grantXp(15);
    const today = useUserStore.getState().daily[dayKey()];
    expect(today.xp).toBe(35);
    expect(today.questions).toBe(4);
    expect(today.by?.dTest).toMatchObject({ xp: 35, questions: 4 });
  });

  it('ignores zero, negative and non-number amounts', () => {
    useUserStore.getState().grantXp(0);
    useUserStore.getState().grantXp(-5);
    useUserStore.getState().grantXp(Number.NaN);
    expect(useUserStore.getState().totalXp).toBe(0);
    expect(useUserStore.getState().daily).toEqual({});
  });
});

describe('best scores', () => {
  beforeEach(reset);

  it('does not let an empty quiz (0 of 0) block every later result', () => {
    const { recordScore } = useUserStore.getState();
    recordScore('lesson:x', 0, 0);
    expect(useUserStore.getState().scores['lesson:x']).toBeUndefined();
    recordScore('lesson:x', 3, 5);
    recordScore('lesson:x', 4, 5);
    recordScore('lesson:x', 2, 5);
    expect(useUserStore.getState().scores['lesson:x']).toEqual({ correct: 4, total: 5 });
  });

  it('replaces a stored 0-of-0 left by an older version', () => {
    useUserStore.setState({ scores: { 'unit:y': { correct: 0, total: 0 } } });
    useUserStore.getState().recordScore('unit:y', 1, 4);
    expect(useUserStore.getState().scores['unit:y']).toEqual({ correct: 1, total: 4 });
  });
});


describe('signing out', () => {
  it("clears every store that holds the student's own data, so the next student on the phone starts clean", () => {

    useEduStore.setState({ books: [{ id: 'b' } as never], papers: [{ id: 'p' } as never], quizzes: [{ id: 'q' } as never] });
    useScanFavourites.setState({ items: [{ id: 1 } as never] });
    useScanStore.setState({ history: [{ id: 's', text: 'my question' } as never] });
    useSavedCards.setState({ cards: { GCE_OL: [{ id: 'c' } as never] } });
    useOllieStore.setState({ lastShown: { welcome: 1 } as never, snoozedUntil: { welcome: Number.MAX_SAFE_INTEGER } as never, count: 3 });
    useMilestoneStore.setState({ badges: ['streak7'] as never, leagueAsked: '2026-11-16' });

    wipeLocalAccountData();

    expect(useEduStore.getState()).toMatchObject({ books: [], papers: [], quizzes: [] });
    expect(useScanFavourites.getState().items).toEqual([]);
    expect(useScanStore.getState().history).toEqual([]);
    expect(useSavedCards.getState().cards).toEqual({});
    expect(useOllieStore.getState()).toMatchObject({ lastShown: {}, snoozedUntil: {}, count: 0 });
    // Back to "first look", so the next student's old badges are noted rather than sent, and their new ones do get sent.
    expect(useMilestoneStore.getState()).toMatchObject({ badges: null, leagueAsked: null });
  });
});
