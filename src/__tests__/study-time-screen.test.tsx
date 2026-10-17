import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';

import StudyTimeScreen from '@/app/study-time';
import { dayKey } from '@/lib/progress';
import { useStudyTimer } from '@/lib/useStudyTimer';
import { useSettingsStore } from '@/store/settings';
import { markTouch } from '@/lib/activity';
import { secOf, useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }), useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <><View>{header as never}</View><View>{children as never}</View></> };
});

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<StudyTimeScreen />);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};

const today = dayKey();
beforeEach(() => {
  useStudyLog.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useUserStore.setState({ daily: {} });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
  jest.useRealTimers();
});

describe('the study time screen', () => {
  it('starts empty, with the goal and the explanation', () => {
    const text = textOf(render().root);
    expect(text).toContain('Study time');
    expect(text).toContain('0m');
    expect(text).toContain('of 2h 30m');
    expect(text).toContain('No streak yet');
    expect(text).toContain('No study time recorded');
    expect(text).toContain('Time counts while you study');
  });

  it('shows this week against the goal, and the streak', () => {
    useStudyLog.getState().setMinutes(today, 45);
    const text = textOf(render().root);
    expect(text).toContain('45m');
    expect(text).toContain('1-day streak');
    expect(text).toContain('Studied: 45m');
  });

  it('adds time to the chosen day with the quick buttons', () => {
    const r = render();
    press(r, (n) => n.props.accessibilityLabel === '+15m');
    press(r, (n) => n.props.accessibilityLabel === '+1h');
    expect(secOf(useStudyLog.getState().days[today])).toBe(75 * 60);
    expect(textOf(r.root)).toContain('Studied: 1h 15m');
  });

  it('clears a day\'s time', () => {
    useStudyLog.getState().setMinutes(today, 30);
    const r = render();
    press(r, (n) => textOf(n) === 'Clear time');
    expect(secOf(useStudyLog.getState().days[today])).toBe(0);
  });

  it('changes the weekly goal in half-hour steps', () => {
    const r = render();
    press(r, (n) => n.props.accessibilityLabel === 'Raise the weekly goal');
    expect(useStudyLog.getState().weeklyGoal).toBe(180);
    press(r, (n) => n.props.accessibilityLabel === 'Lower the weekly goal');
    press(r, (n) => n.props.accessibilityLabel === 'Lower the weekly goal');
    expect(useStudyLog.getState().weeklyGoal).toBe(120);
  });

  it('shows what the student did that day from the daily record', () => {
    useUserStore.setState({ daily: { [today]: { xp: 40, questions: 12, lessons: 2 } } });
    const text = textOf(render().root);
    expect(text).toContain('40 XP');
    expect(text).toContain('12 questions');
    expect(text).toContain('2 lessons');
  });

  it('saves a note when the student finishes writing it', () => {
    const r = render();
    const input = r.root.findAll((n) => typeof n.props.onEndEditing === 'function')[0];
    act(() => {
      input.props.onEndEditing({ nativeEvent: { text: 'Revised vectors' } });
    });
    expect(useStudyLog.getState().days[today].note).toBe('Revised vectors');
  });

  it('opens another month with the arrows', () => {
    const r = render();
    const before = textOf(r.root);
    press(r, (n) => n.props.accessibilityLabel === 'Previous month');
    expect(textOf(r.root)).not.toBe(before);
    press(r, (n) => n.props.accessibilityLabel === 'Next month');
    expect(textOf(r.root)).toBe(before);
  });

  it('opens a day from the heat map', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    useStudyLog.getState().setMinutes(dayKey(yesterday), 20);
    const r = render();
    expect(textOf(r.root)).toContain('No study time recorded');
    press(r, (n) => String(n.props.accessibilityLabel).includes('20m studied') && n.props.accessibilityState?.disabled !== undefined);
    expect(textOf(r.root)).toContain('Studied: 20m');
  });

  it('shows last week\'s report against the week before and the goal', () => {
    const daysAgo = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return dayKey(d);
    };
    // Same weekday last week and the week before that: always inside the last two full weeks.
    useStudyLog.getState().setMinutes(daysAgo(7), 180);
    useStudyLog.getState().setMinutes(daysAgo(14), 90);
    const text = textOf(render().root);
    expect(text).toContain('Last week');
    expect(text).toContain('Up 100% on the week before');
    expect(text).toContain('Goal met');
    expect(text).toContain('3h');
  });

  it('shows no report when there was no study in the last two weeks', () => {
    expect(textOf(render().root)).not.toContain('Goal missed');
    expect(textOf(render().root)).not.toContain('on the week before');
  });

  it('is written in French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render().root);
    expect(text).toContain("Temps d'étude");
    expect(text).toContain('Cette semaine');
  });
});

describe('the study timer', () => {
  function Probe() {
    useStudyTimer();
    return null;
  }
  const open = () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 19, 10, 0, 0));
    markTouch();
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
  const close = (r: ReactTestRenderer) =>
    act(() => {
      r.unmount();
    });
  const studied = () => secOf(useStudyLog.getState().days['2026-07-19']);

  it('counts the time a study screen was open and used, and saves it when the screen closes', () => {
    const r = open();
    wait(10_000);
    markTouch();
    wait(10_000);
    close(r);
    expect(studied()).toBe(20);
  });

  it('saves every half minute so a closed app loses little', () => {
    const r = open();
    wait(30_000);
    expect(studied()).toBe(30);
    close(r);
  });

  it('stops counting when the student has not touched the screen for a few minutes', () => {
    const r = open();
    wait(10 * 60_000);
    close(r);
    // The first three minutes after the last touch count (to the nearest look); the rest of the ten do not.
    expect(studied()).toBeGreaterThanOrEqual(175);
    expect(studied()).toBeLessThanOrEqual(185);
  });

  it('counts again from the next touch, not for the time away', () => {
    const r = open();
    wait(10 * 60_000);
    const before = studied();
    markTouch();
    wait(10_000);
    close(r);
    expect(studied() - before).toBeGreaterThanOrEqual(10);
    expect(studied() - before).toBeLessThan(20);
  });

  it('does not count time in the background, and counts again when the app comes back', () => {
    const listeners: ((s: string) => void)[] = [];
    const add = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
      listeners.push(fn);
      return { remove: () => undefined };
    }) as never);
    const r = open();
    wait(30_000);
    act(() => {
      listeners.forEach((l) => l('background'));
    });
    wait(600_000);
    act(() => {
      listeners.forEach((l) => l('active'));
    });
    wait(5_000);
    close(r);
    expect(studied()).toBeGreaterThanOrEqual(35);
    expect(studied()).toBeLessThan(60);
    add.mockRestore();
  });
});
