import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import GoalCelebrationScreen from '@/app/goal-celebration';
import { claimCelebration, dueCelebration, MIN_RECORD_MINUTES, mergeCelebrated, NOTHING_CELEBRATED, parseCelebrated } from '@/lib/goal-celebration';
import { dayKey } from '@/lib/progress';
import { useGoalCelebration } from '@/lib/useGoalCelebration';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';
import { mergeStudyLog } from '@/sync/merge';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn(), canGoBack: () => true }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));

// Sunday 19 July 2026: the week runs Monday 13th to today.
const TODAY = '2026-07-19';
const WEEK = '2026-07-13';
const none = NOTHING_CELEBRATED;

describe('when a celebration is due', () => {
  it('celebrates the weekly goal once the week adds up to it', () => {
    const m = { '2026-07-14': 90, '2026-07-16': 60 };
    expect(dueCelebration({ today: TODAY, minutesByDay: m, weeklyGoal: 150, celebrated: none })).toEqual({ kind: 'goal', week: WEEK, minutes: 150, goal: 150 });
    expect(dueCelebration({ today: TODAY, minutesByDay: m, weeklyGoal: 151, celebrated: none })).toBeNull();
  });
  it('does not count last week, or days after today', () => {
    expect(dueCelebration({ today: TODAY, minutesByDay: { '2026-07-10': 500, '2026-07-20': 500 }, weeklyGoal: 150, celebrated: none })).toBeNull();
  });
  it('shows the goal once a week', () => {
    const input = { today: TODAY, minutesByDay: { '2026-07-14': 200 }, weeklyGoal: 150 };
    expect(dueCelebration({ ...input, celebrated: { goalWeek: WEEK, bestDay: 999 } })).toBeNull();
    expect(dueCelebration({ ...input, celebrated: { goalWeek: '2026-07-06', bestDay: 999 } })).toMatchObject({ kind: 'goal' });
  });
  it('celebrates a best day when today beats every earlier day, but only from 30 minutes', () => {
    const earlier = { '2026-07-01': 40, '2026-07-02': 55 };
    expect(dueCelebration({ today: TODAY, minutesByDay: { ...earlier, [TODAY]: 56 }, weeklyGoal: 9999, celebrated: none })).toEqual({ kind: 'record', minutes: 56 });
    expect(dueCelebration({ today: TODAY, minutesByDay: { ...earlier, [TODAY]: 55 }, weeklyGoal: 9999, celebrated: none })).toBeNull();
    expect(dueCelebration({ today: TODAY, minutesByDay: { [TODAY]: MIN_RECORD_MINUTES - 1 }, weeklyGoal: 9999, celebrated: none })).toBeNull();
    expect(dueCelebration({ today: TODAY, minutesByDay: { [TODAY]: MIN_RECORD_MINUTES }, weeklyGoal: 9999, celebrated: none })).toEqual({ kind: 'record', minutes: 30 });
  });
  it('does not repeat a best day already celebrated, and celebrates only a higher one', () => {
    const m = { [TODAY]: 70 };
    expect(dueCelebration({ today: TODAY, minutesByDay: m, weeklyGoal: 9999, celebrated: { goalWeek: null, bestDay: 70 } })).toBeNull();
    expect(dueCelebration({ today: TODAY, minutesByDay: { [TODAY]: 80 }, weeklyGoal: 9999, celebrated: { goalWeek: null, bestDay: 70 } })).toEqual({ kind: 'record', minutes: 80 });
  });
  it('shows the goal first and the best day at the next look', () => {
    const input = { today: TODAY, minutesByDay: { [TODAY]: 160 }, weeklyGoal: 150 };
    const first = dueCelebration({ ...input, celebrated: none })!;
    expect(first.kind).toBe('goal');
    const second = dueCelebration({ ...input, celebrated: claimCelebration(none, first) });
    expect(second).toEqual({ kind: 'record', minutes: 160 });
    expect(dueCelebration({ ...input, celebrated: claimCelebration(claimCelebration(none, first), second!) })).toBeNull();
  });
});

describe('the record of what was celebrated', () => {
  it('never moves backwards', () => {
    const r = { goalWeek: WEEK, bestDay: 90 };
    expect(claimCelebration(r, { kind: 'goal', week: '2026-07-06', minutes: 1, goal: 1 })).toEqual(r);
    expect(claimCelebration(r, { kind: 'record', minutes: 40 })).toEqual(r);
    expect(claimCelebration(r, { kind: 'record', minutes: 100 }).bestDay).toBe(100);
  });
  it('is read carefully from storage or the network', () => {
    expect(parseCelebrated(null)).toEqual(none);
    expect(parseCelebrated({ goalWeek: 'soon', bestDay: -5 })).toEqual(none);
    expect(parseCelebrated({ goalWeek: WEEK, bestDay: 12.9 })).toEqual({ goalWeek: WEEK, bestDay: 12 });
    expect(parseCelebrated({ goalWeek: WEEK, bestDay: 99999 }).bestDay).toBe(0);
  });
  it('merges to the later week and the longer day, the same either way round', () => {
    const a = { goalWeek: '2026-07-06', bestDay: 90 };
    const b = { goalWeek: WEEK, bestDay: 40 };
    expect(mergeCelebrated(a, b)).toEqual({ goalWeek: WEEK, bestDay: 90 });
    expect(mergeCelebrated(b, a)).toEqual(mergeCelebrated(a, b));
    expect(mergeCelebrated(undefined, b)).toEqual(b);
  });
});

describe('syncing it with the study log', () => {
  const adapter = storeAdapters().find((a) => a.key === 'studylog')!;
  beforeEach(() => wipeLocalAccountData());

  it('rides along in the study-log document and merges', () => {
    const merged = mergeStudyLog({ days: {}, celebrated: { goalWeek: '2026-07-06', bestDay: 10 } }, { days: {}, celebrated: { goalWeek: WEEK, bestDay: 5 } });
    expect(merged.celebrated).toEqual({ goalWeek: WEEK, bestDay: 10 });
  });
  it('is read from and applied to the phone, and an older copy never un-celebrates', () => {
    useStudyLog.setState({ celebrated: { goalWeek: WEEK, bestDay: 60 } });
    expect(adapter.read()).toMatchObject({ celebrated: { goalWeek: WEEK, bestDay: 60 } });
    adapter.apply({ celebrated: { goalWeek: '2026-06-01', bestDay: 20 } });
    expect(useStudyLog.getState().celebrated).toEqual({ goalWeek: WEEK, bestDay: 60 });
    adapter.apply({ celebrated: { goalWeek: '2026-07-20', bestDay: 90 } });
    expect(useStudyLog.getState().celebrated).toEqual({ goalWeek: '2026-07-20', bestDay: 90 });
    adapter.apply({ celebrated: 'junk' });
    expect(useStudyLog.getState().celebrated).toEqual({ goalWeek: '2026-07-20', bestDay: 90 });
  });
  it('is forgotten when the account is wiped', () => {
    useStudyLog.setState({ celebrated: { goalWeek: WEEK, bestDay: 60 } });
    wipeLocalAccountData();
    expect(useStudyLog.getState().celebrated).toEqual(none);
  });
});

describe('Home looking for a celebration', () => {
  function Probe() {
    useGoalCelebration();
    return null;
  }
  const open = () => {
    jest.useFakeTimers();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Probe />);
    });
    return r;
  };
  const wait = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  beforeEach(() => {
    mockPush.mockClear();
    useStudyLog.getState().reset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens the goal celebration once the week is done, and claims it so it never shows twice', () => {
    useStudyLog.getState().setMinutes(dayKey(), 400);
    useStudyLog.getState().setWeeklyGoal(150);
    const r = open();
    wait(1000);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).toMatchObject({ pathname: '/goal-celebration', params: { kind: 'goal', goal: '150' } });
    act(() => {
      r.unmount();
    });
    const again = open();
    wait(1000);
    // The goal was claimed; the best day (400 minutes today) is next.
    expect(mockPush.mock.calls[1][0]).toMatchObject({ params: { kind: 'record', minutes: '400' } });
    act(() => {
      again.unmount();
    });
    const third = open();
    wait(1000);
    expect(mockPush).toHaveBeenCalledTimes(2);
    act(() => {
      third.unmount();
    });
  });
  it('does nothing when there is nothing to celebrate, or when Home is left at once', () => {
    const r = open();
    wait(1000);
    expect(mockPush).not.toHaveBeenCalled();
    act(() => {
      r.unmount();
    });
    useStudyLog.getState().setMinutes(dayKey(), 400);
    const left = open();
    act(() => {
      left.unmount();
    });
    wait(1000);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('the celebration screen', () => {
  const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
  const mounted: ReactTestRenderer[] = [];
  const render = () => {
    jest.useFakeTimers();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<GoalCelebrationScreen />);
    });
    mounted.push(r);
    return r;
  };
  beforeEach(() => {
    mockBack.mockClear();
    useSettingsStore.setState({ language: 'en' });
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) =>
      act(() => {
        r.unmount();
      }),
    );
    jest.useRealTimers();
  });
  const tap = (r: ReactTestRenderer) =>
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function')[0].props.onPress();
    });

  it('says the goal was reached, with the time', () => {
    mockParams = { kind: 'goal', minutes: '195', goal: '150' };
    const text = textOf(render().root);
    expect(text).toContain('Weekly goal reached!');
    expect(text).toContain('3h 15m this week: you hit your 2h 30m goal.');
  });
  it('says it was a best day', () => {
    mockParams = { kind: 'record', minutes: '95' };
    const text = textOf(render().root);
    expect(text).toContain('New best day!');
    expect(text).toContain('1h 35m today');
  });
  it('ignores a tap at first, closes on a later tap, and closes by itself after a few seconds', () => {
    mockParams = { kind: 'goal', minutes: '195', goal: '150' };
    const r = render();
    tap(r);
    expect(mockBack).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(700);
    });
    tap(r);
    expect(mockBack).toHaveBeenCalledTimes(1);
    mockBack.mockClear();
    const r2 = render();
    act(() => {
      jest.advanceTimersByTime(4600);
    });
    expect(mockBack).toHaveBeenCalled();
    expect(r2).toBeTruthy();
  });
  it('closes straight away for a made-up link', () => {
    mockParams = { kind: 'hack', minutes: '5' };
    render();
    expect(mockBack).toHaveBeenCalled();
    mockBack.mockClear();
    mockParams = { kind: 'goal', minutes: '-3' };
    render();
    expect(mockBack).toHaveBeenCalled();
  });
  it('is written in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    mockParams = { kind: 'record', minutes: '95' };
    expect(textOf(render().root)).toContain('Nouveau meilleur jour !');
  });
});
