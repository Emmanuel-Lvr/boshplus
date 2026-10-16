import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import FeedbackScreen from '@/app/feedback';
import { useAcademicStore } from '@/store/academic';
import { dayKey } from '@/lib/progress';
import { useUserStore, type Reward } from '@/store/user';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: { to?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => `redirect:${href}`,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const REWARD: Reward = { xp: 40, totalXp: 540, fromLevel: 4, toLevel: 4, streak: 4, streakExtended: false, answered: 6, correct: 5, source: 'quiz', at: Date.now() };

const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<FeedbackScreen />);
  });
  mounted.push(r);
  return r;
};
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const pressText = (r: ReactTestRenderer, text: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0];
  if (!node) throw new Error(`no pressable with text "${text}"`);
  act(() => {
    node.props.onPress();
  });
};

beforeEach(() => {
  mockReplace.mockClear();
  mockPush.mockClear();
  mockParams = {};
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
  useUserStore.setState({ lastReward: REWARD, lessonsDone: [], streakCelebratedOn: null });
});
afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

describe('the reward screen leads somewhere', () => {
  it('offers the next lesson after a lesson quiz, and starts it in one tap', () => {
    mockParams = { to: '/(tabs)/learn' };
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Up next');
    expect(text).toContain('Start next lesson');
    pressText(r, 'Start next lesson');
    expect(mockReplace).toHaveBeenCalledTimes(1);
    const target = mockReplace.mock.calls[0][0] as { pathname: string; params: { id: string } };
    expect(target.pathname).toBe('/lesson');
    expect(target.params.id).toBeTruthy();
    // The reward is spent, so going back never shows it again.
    expect(useUserStore.getState().lastReward).toBeNull();
  });

  it('is offered after daily practice too (it returns to the home tab)', () => {
    mockParams = { to: '/(tabs)' };
    expect(textOf(render().root)).toContain('Start next lesson');
  });

  it('is not offered when the reward goes back to a tool such as the Lab', () => {
    mockParams = { to: '/study-tools/lab' };
    expect(textOf(render().root)).not.toContain('Start next lesson');
  });

  it('is not offered when the student has no course (a path with no lessons yet)', () => {
    useAcademicStore.setState({ profile: { path: 'HND', subjects: [] } as never });
    mockParams = { to: '/(tabs)/learn' };
    expect(textOf(render().root)).not.toContain('Start next lesson');
  });

  it('still closes to where it was going', () => {
    mockParams = { to: '/(tabs)/learn' };
    const r = render();
    pressText(r, 'Keep Fire Burning');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/learn');
  });
});

describe('the 5-day streak celebration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const wait = () => act(() => void jest.advanceTimersByTime(1000));

  it('opens over the reward on the day the streak reaches 5, and only once that day', () => {
    useUserStore.setState({ lastReward: { ...REWARD, streak: 5, streakExtended: true } });
    render();
    wait();
    expect(mockPush).toHaveBeenCalledWith('/streak-celebration');
    expect(useUserStore.getState().streakCelebratedOn).toBe(dayKey());

    // A second session the same day still has a 5-day streak, but it has been celebrated already.
    mockPush.mockClear();
    render();
    wait();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does not open for other streak lengths', () => {
    for (const streak of [1, 4, 6, 7]) {
      useUserStore.setState({ lastReward: { ...REWARD, streak, streakExtended: true }, streakCelebratedOn: null });
      render();
      wait();
      mounted.splice(0).forEach((r) => act(() => r.unmount()));
    }
    expect(mockPush).not.toHaveBeenCalled();
  });
});
