import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ollieAnimations } from '@/assets';
import { PEEKABOO, PeekabooOllie, TAP_MS } from '@/components/ollie/PeekabooOllie';

let mockCalm = false;
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<Record<string, unknown>>('react-native-reanimated');
  return { __esModule: true, ...actual, useReducedMotion: () => mockCalm };
});
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn() } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shown = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.source !== undefined && n.props.autoplay !== undefined)[0].props.source;
const pass = (ms: number) => {
  for (let left = ms; left > 0; left -= 50) {
    act(() => {
      jest.advanceTimersByTime(50);
    });
  }
};

let tree: ReactTestRenderer | null = null;
const mount = () =>
  act(() => {
    tree = create(<PeekabooOllie height={100} accessibilityLabel="Professor Ollie" tapLabel="Tap him for a high five" />);
  });
beforeEach(() => {
  jest.useFakeTimers();
  mockCalm = false;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

describe('PeekabooOllie', () => {
  it('peeks in, ducks out, peeks again, flies in, then waves', () => {
    mount();
    const seen = [shown(tree!)];
    for (const step of PEEKABOO.slice(0, -1)) {
      pass(step.ms);
      seen.push(shown(tree!));
    }
    expect(seen).toEqual([ollieAnimations.peek, ollieAnimations.peek, ollieAnimations.peek, ollieAnimations.arrive, ollieAnimations.wave]);
  });

  it('gives a thumbs up when tapped, then goes back to waving', () => {
    mount();
    act(() => tree!.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
    expect(shown(tree!)).toBe(ollieAnimations.done);
    pass(TAP_MS);
    expect(shown(tree!)).toBe(ollieAnimations.wave);
  });

  it('stands still waving with Reduce Motion on, and a tap changes nothing', () => {
    mockCalm = true;
    mount();
    expect(shown(tree!)).toBe(ollieAnimations.wave);
    act(() => tree!.root.findByProps({ accessibilityRole: 'button' }).props.onPress());
    pass(5000);
    expect(shown(tree!)).toBe(ollieAnimations.wave);
  });

  it('can be tapped by screen reader users, with a hint', () => {
    mount();
    const button = tree!.root.findByProps({ accessibilityRole: 'button' });
    expect(button.props.accessibilityLabel).toBe('Professor Ollie');
    expect(button.props.accessibilityHint).toBe('Tap him for a high five');
  });
});
