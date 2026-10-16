import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import StreakCelebrationScreen from '@/app/streak-celebration';
import { playSound } from '@/lib/sounds';
import { addDays, shouldCelebrateStreak, STREAK_CELEBRATION_DAYS } from '@/lib/progress';
import { useUserStore } from '@/store/user';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack, canGoBack: () => true }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

describe('shouldCelebrateStreak', () => {
  const today = '2026-10-16';
  it('celebrates the day the streak reaches 5', () => {
    expect(STREAK_CELEBRATION_DAYS).toBe(5);
    expect(shouldCelebrateStreak(5, null, today)).toBe(true);
    // Shown on an earlier run of 5 days (the streak broke since): this is a new one.
    expect(shouldCelebrateStreak(5, addDays(today, -20), today)).toBe(true);
  });
  it('celebrates once a day, and never for other lengths', () => {
    expect(shouldCelebrateStreak(5, today, today)).toBe(false);
    expect(shouldCelebrateStreak(4, null, today)).toBe(false);
    expect(shouldCelebrateStreak(6, null, today)).toBe(false);
  });
});

describe('the celebration screen', () => {
  it('cheers the student by name, plays the streak sound and closes back to the reward', () => {
    useUserStore.setState({ name: 'Ada' });
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
          <StreakCelebrationScreen />
        </SafeAreaProvider>,
      );
    });
    mounted.push(r);
    const text = textOf(r.root);
    expect(text).toContain('5-Day Streak!');
    expect(text).toContain('Ada');
    expect(text).toContain('2 more days to a full week');
    expect(playSound).toHaveBeenCalledWith('streak');

    const button = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Keep the fire burning'))[0];
    act(() => button.props.onPress());
    expect(mockBack).toHaveBeenCalled();
  });
});
