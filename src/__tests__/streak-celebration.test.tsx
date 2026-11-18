import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import StreakCelebrationScreen from '@/app/streak-celebration';
import { playSound } from '@/lib/sounds';

const mockBack = jest.fn();
let mockParams: { days?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = (days: string) => {
  mockParams = { days };
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
        <StreakCelebrationScreen />
      </SafeAreaProvider>,
    );
  });
  mounted.push(r);
  return r;
};
const pressKeepGoing = (r: ReactTestRenderer) => {
  const button = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Keep Going'))[0];
  act(() => button.props.onPress());
};

beforeEach(() => {
  jest.useFakeTimers();
  mockBack.mockClear();
  (playSound as jest.Mock).mockClear();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('the streak celebration screen', () => {
  it('shows the milestone in the words of the design and plays the streak chime', () => {
    const r = render('5');
    const text = textOf(r.root);
    expect(text).toContain('Amazing!');
    expect(text).toContain("You've reached a 5-day streak!");
    expect(r.root.findAll((n) => n.props.accessibilityLabel === '5 day streak. Ollie cheering with his wings up.').length).toBeGreaterThan(0);
    expect(playSound).toHaveBeenCalledWith('streak');
  });

  it('works for any multiple of five, the big ones with a fanfare', () => {
    const r100 = render('100');
    const text = textOf(r100.root);
    expect(text).toContain('Triple digits!');
    expect(r100.root.findAll((n) => n.props.accessibilityLabel === '100 day streak. Ollie hugging a red heart.').length).toBeGreaterThan(0);
    expect(playSound).toHaveBeenCalledWith('levelUp');
    expect(textOf(render('35').root)).toContain('35 days');
  });

  it('Keep Going ignores a stray early tap, then closes back to the reward', () => {
    const r = render('10');
    pressKeepGoing(r);
    expect(mockBack).not.toHaveBeenCalled();
    act(() => void jest.advanceTimersByTime(1000));
    pressKeepGoing(r);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('closes at once when opened without a real milestone', () => {
    for (const bad of ['7', '0', '-5', 'abc']) {
      const r = render(bad);
      expect(textOf(r.root)).toBe('');
    }
    expect(mockBack).toHaveBeenCalledTimes(4);
  });
});
