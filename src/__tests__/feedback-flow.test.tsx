import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import FeedbackScreen from '@/app/feedback';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useUserStore, type Reward } from '@/store/user';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: { to?: string } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => `redirect:${href}`,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const REWARD: Reward = { xp: 40, totalXp: 540, fromLevel: 4, toLevel: 4, streak: 4, streakExtended: false, milestone: null, answered: 6, correct: 5, source: 'quiz', at: Date.now() };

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
  useUserStore.setState({ lastReward: REWARD, lessonsDone: [], streakMilestone: null });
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

  it('has one way on from the reward: the streak card is information, not a second Continue', () => {
    expect(textOf(render().root)).not.toContain('Keep Fire Burning');
  });

  it('still closes to where it was going', () => {
    mockParams = { to: '/(tabs)/learn' };
    const r = render();
    pressText(r, 'Done for now');
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/learn');
  });
});

describe('the result ticket', () => {
  it('shows the score, the XP, the streak and the time in one place', () => {
    useUserStore.setState({ lastReward: { ...REWARD, seconds: 168 } });
    const text = textOf(render().root);
    for (const part of ['Quiz complete', 'Outstanding work', '5', 'of 6', '4 days', '2:48', 'Level 4']) expect(text).toContain(part);
  });

  it('leaves the time out when nothing was timed', () => {
    expect(textOf(render().root)).not.toContain('Time');
  });

  it('offers the wrong ones again, but only when they are in Fix my mistakes', () => {
    useMistakesStore.setState({ items: {} });
    expect(textOf(render().root)).not.toContain('to fix');
    useMistakesStore.setState({ items: { k: {} as never } });
    const r = render();
    expect(textOf(r.root)).toContain('1 question to fix');
    pressText(r, '1 question to fix');
    expect(mockReplace).toHaveBeenCalledWith('/mistakes');
    useMistakesStore.setState({ items: {} });
  });

  it('has a plain Continue when there is no next lesson', () => {
    mockParams = { to: '/study-tools/lab' };
    const r = render();
    pressText(r, 'Continue');
    expect(mockReplace).toHaveBeenCalledWith('/study-tools/lab');
  });
});

describe('streak milestone celebrations', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const wait = () => act(() => void jest.advanceTimersByTime(1000));
  const due = (days: number) => ({ days, runStart: '2026-01-01' });

  for (const days of [5, 10, 15, 25, 30, 50, 100]) {
    it(`opens the ${days}-day celebration over the reward, once`, () => {
      useUserStore.setState({ lastReward: { ...REWARD, streak: days, streakExtended: true, milestone: due(days) } });
      render();
      wait();
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/streak-celebration', params: { days: String(days) } });
      expect(useUserStore.getState().streakMilestone).toEqual(due(days));

      // The reward screen shown again (back, a re-render, the app reopened on it) does not celebrate again.
      mockPush.mockClear();
      mounted.splice(0).forEach((r) => act(() => r.unmount()));
      render();
      wait();
      expect(mockPush).not.toHaveBeenCalled();
    });
  }

  it('opens nothing when the reward has no milestone', () => {
    for (const streak of [1, 4, 6, 9]) {
      useUserStore.setState({ lastReward: { ...REWARD, streak, streakExtended: true, milestone: null } });
      render();
      wait();
      mounted.splice(0).forEach((r) => act(() => r.unmount()));
    }
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('opens nothing when another phone celebrated it first (synced while the reward was showing)', () => {
    useUserStore.setState({ lastReward: { ...REWARD, streak: 10, streakExtended: true, milestone: due(10) } });
    render();
    act(() => {
      useUserStore.setState({ streakMilestone: due(10) });
    });
    wait();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
