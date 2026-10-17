import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { TodayCard } from '@/components/home/TodayCard';
import { addDays, advanceStreak, dayKey, gapCovered, liveStreak } from '@/lib/progress';
import { dayToFreeze, earnedAfter, heldFreezes, MAX_FREEZES, withFrozenDay } from '@/lib/streak-freeze';
import { useAcademicStore } from '@/store/academic';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';
import { mergeProgress } from '@/sync/merge';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const T = '2026-07-19';
const D = (n: number) => addDays(T, n);

describe('streaks with covered days', () => {
  it('knows when every day between two days is covered', () => {
    expect(gapCovered(D(-2), T, [D(-1)])).toBe(true);
    expect(gapCovered(D(-3), T, [D(-1)])).toBe(false);
    expect(gapCovered(D(-1), T, [])).toBe(true);
    expect(gapCovered(D(-3), T, [D(-2), D(-1)])).toBe(true);
  });
  it('carries a streak across a covered day, and breaks it across an uncovered one', () => {
    expect(advanceStreak(6, D(-2), T, [D(-1)])).toBe(7);
    expect(advanceStreak(6, D(-2), T, [])).toBe(1);
    expect(advanceStreak(6, D(-1), T)).toBe(7);
    expect(advanceStreak(6, T, T)).toBe(6);
    expect(advanceStreak(6, null, T)).toBe(1);
  });
  it('keeps a streak alive while the gap is covered', () => {
    expect(liveStreak(6, D(-1), T)).toBe(6);
    expect(liveStreak(6, D(-2), T)).toBe(0);
    expect(liveStreak(6, D(-2), T, [D(-1)])).toBe(6);
    expect(liveStreak(6, T, T)).toBe(6);
    expect(liveStreak(6, null, T)).toBe(0);
  });
});

describe('the freeze rules', () => {
  it('earns one at each multiple of 5, never above two held', () => {
    expect(earnedAfter(0, [], 4, 5)).toBe(1);
    expect(earnedAfter(1, [], 9, 10)).toBe(2);
    expect(earnedAfter(2, [], 14, 15)).toBe(2);
    expect(earnedAfter(2, [D(-9)], 14, 15)).toBe(3);
    expect(earnedAfter(0, [], 5, 5)).toBe(0);
    expect(earnedAfter(0, [], 1, 2)).toBe(0);
    expect(earnedAfter(0, [], 7, 1)).toBe(0);
    expect(MAX_FREEZES).toBe(2);
  });
  it('counts freezes held as earned minus used', () => {
    expect(heldFreezes(2, [D(-3)])).toBe(1);
    expect(heldFreezes(1, [D(-3), D(-9)])).toBe(0);
  });
  const base = { streak: 6, lastActive: D(-2), today: T, earned: 1, frozenDays: [] as string[] };
  it('covers yesterday only when exactly that day was missed, a freeze is held and the streak is worth saving', () => {
    expect(dayToFreeze(base)).toBe(D(-1));
    expect(dayToFreeze({ ...base, earned: 0 })).toBeNull();
    expect(dayToFreeze({ ...base, streak: 1 })).toBeNull();
    expect(dayToFreeze({ ...base, lastActive: D(-3) })).toBeNull();
    expect(dayToFreeze({ ...base, lastActive: D(-1) })).toBeNull();
    expect(dayToFreeze({ ...base, lastActive: T })).toBeNull();
    expect(dayToFreeze({ ...base, lastActive: null })).toBeNull();
    expect(dayToFreeze({ ...base, frozenDays: [D(-1)], earned: 5 })).toBeNull();
  });
  it('keeps the covered days sorted and free of repeats', () => {
    expect(withFrozenDay(['2026-07-10'], '2026-07-05')).toEqual(['2026-07-05', '2026-07-10']);
    expect(withFrozenDay(['2026-07-10'], '2026-07-10')).toEqual(['2026-07-10']);
  });
});

describe('the user store', () => {
  beforeEach(() => wipeLocalAccountData());

  it('earns a freeze when a quiz takes the streak to 5, and not again the same day', () => {
    useUserStore.setState({ streak: 4, lastActive: addDays(dayKey(), -1) });
    const input = { academicPath: 'GCE_AL' as const, xp: 10, answered: 5, correct: 4, source: 'quiz' as const };
    useUserStore.getState().completeSession(input);
    expect(useUserStore.getState()).toMatchObject({ streak: 5, freezesEarned: 1 });
    useUserStore.getState().completeSession(input);
    expect(useUserStore.getState()).toMatchObject({ streak: 5, freezesEarned: 1 });
  });

  it('covers a missed day on the next visit, then continues the streak when the student studies', () => {
    useUserStore.setState({ streak: 6, lastActive: addDays(dayKey(), -2), freezesEarned: 1, frozenDays: [] });
    expect(useUserStore.getState().applyStreakFreeze()).toBe(addDays(dayKey(), -1));
    expect(useUserStore.getState().frozenDays).toEqual([addDays(dayKey(), -1)]);
    expect(heldFreezes(useUserStore.getState().freezesEarned, useUserStore.getState().frozenDays)).toBe(0);
    // Asked again, it does nothing more.
    expect(useUserStore.getState().applyStreakFreeze()).toBeNull();
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 10, answered: 5, correct: 4, source: 'quiz' });
    expect(useUserStore.getState().streak).toBe(7);
  });

  it('lets the streak break when there is no freeze', () => {
    useUserStore.setState({ streak: 6, lastActive: addDays(dayKey(), -2), freezesEarned: 0 });
    expect(useUserStore.getState().applyStreakFreeze()).toBeNull();
    useUserStore.getState().completeSession({ academicPath: 'GCE_AL', xp: 10, answered: 5, correct: 4, source: 'quiz' });
    expect(useUserStore.getState().streak).toBe(1);
  });

  it('is forgotten when the account is wiped from the phone', () => {
    useUserStore.setState({ freezesEarned: 2, frozenDays: ['2026-07-01'] });
    wipeLocalAccountData();
    expect(useUserStore.getState()).toMatchObject({ freezesEarned: 0, frozenDays: [] });
  });
});

describe('syncing freezes', () => {
  const progress = storeAdapters().find((a) => a.key === 'progress')!;
  beforeEach(() => wipeLocalAccountData());

  it('merges so no freeze is lost or doubled', () => {
    const a = { freezesEarned: 1, frozenDays: ['2026-07-01'] };
    const b = { freezesEarned: 1, frozenDays: ['2026-07-03'] };
    const m = mergeProgress(a, b);
    expect(m).toMatchObject({ freezesEarned: 1, frozenDays: ['2026-07-01', '2026-07-03'] });
    expect(mergeProgress(b, a)).toEqual(m);
    expect(mergeProgress(m, a)).toEqual(m);
    expect(mergeProgress({}, { freezesEarned: 3 })).toMatchObject({ freezesEarned: 3, frozenDays: [] });
  });

  it('is read from and applied to the phone, checked like everything from the network', () => {
    useUserStore.setState({ freezesEarned: 2, frozenDays: ['2026-07-01'] });
    expect(progress.read()).toMatchObject({ freezesEarned: 2, frozenDays: ['2026-07-01'] });
    progress.apply({ freezesEarned: 3, frozenDays: ['2026-07-02', 'junk', 5, '2026-07-02', '2026-06-30'] });
    expect(useUserStore.getState()).toMatchObject({ freezesEarned: 3, frozenDays: ['2026-06-30', '2026-07-02'] });
    progress.apply({ freezesEarned: -4, frozenDays: 'nope' });
    expect(useUserStore.getState()).toMatchObject({ freezesEarned: 3, frozenDays: ['2026-06-30', '2026-07-02'] });
  });
});

describe('the freeze on the Today card', () => {
  const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
  const mounted: ReactTestRenderer[] = [];
  const render = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<TodayCard />);
    });
    mounted.push(r);
    return r;
  };
  beforeEach(() => {
    wipeLocalAccountData();
    useStudyLog.getState().reset();
    useRevisionStore.getState().reset();
    useSettingsStore.setState({ language: 'en' });
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) =>
      act(() => {
        r.unmount();
      }),
    );
  });

  it('says how many freezes are held', () => {
    useUserStore.setState({ freezesEarned: 1, frozenDays: [] });
    expect(textOf(render().root)).toContain('1 streak freeze');
    act(() => {
      useUserStore.setState({ freezesEarned: 2 });
    });
    expect(textOf(mounted[0].root)).toContain('2 streak freezes');
  });

  it('shows nothing about freezes when none are held and none were used', () => {
    expect(textOf(render().root)).not.toContain('freeze');
  });

  it('tells the student a freeze saved yesterday, until they study again', () => {
    useUserStore.setState({ streak: 6, lastActive: addDays(dayKey(), -2), freezesEarned: 1, frozenDays: [addDays(dayKey(), -1)] });
    expect(textOf(render().root)).toContain('A streak freeze saved your streak yesterday');
    act(() => {
      useUserStore.setState({ lastActive: dayKey() });
    });
    expect(textOf(mounted[0].root)).not.toContain('saved your streak');
  });

  it('is written in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    useUserStore.setState({ freezesEarned: 1, frozenDays: [] });
    expect(textOf(render().root)).toContain('1 gel de série');
  });
});
