import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ollieAnimations } from '@/assets';
import { MOVE_MS, REPEAT_MS, OllieSequence } from '@/components/ollie/OllieSequence';

let mockCalm = false;
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockCalm }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shown = (r: ReactTestRenderer) => {
  const source = r.root.findAll((n) => n.props.source !== undefined && n.props.autoplay !== undefined)[0].props.source;
  return Array.isArray(source) ? source[0] : source;
};

/** Lets the time pass in steps, so each move's timer is set after the one before it has fired (as on a phone). */
const pass = (ms: number) => {
  for (let left = ms; left > 0; left -= 250) {
    act(() => {
      jest.advanceTimersByTime(250);
    });
  }
};

let tree: ReactTestRenderer | null = null;
beforeEach(() => {
  jest.useFakeTimers();
  mockCalm = false;
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

describe('OllieSequence', () => {
  it('peeks in, then flies in, then waves, and keeps waving for a minute', () => {
    act(() => {
      tree = create(<OllieSequence height={100} />);
    });
    expect(shown(tree!)).toBe(ollieAnimations.peek);
    act(() => {
      jest.advanceTimersByTime(MOVE_MS);
    });
    expect(shown(tree!)).toBe(ollieAnimations.arrive);
    act(() => {
      jest.advanceTimersByTime(MOVE_MS);
    });
    expect(shown(tree!)).toBe(ollieAnimations.wave);
    act(() => {
      jest.advanceTimersByTime(REPEAT_MS - 1);
    });
    expect(shown(tree!)).toBe(ollieAnimations.wave);
  });

  it('plays the whole sequence again after that minute, again and again', () => {
    act(() => {
      tree = create(<OllieSequence height={100} />);
    });
    pass(MOVE_MS * 2 + REPEAT_MS);
    expect(shown(tree!)).toBe(ollieAnimations.peek);
    pass(MOVE_MS);
    expect(shown(tree!)).toBe(ollieAnimations.arrive);
    pass(MOVE_MS + REPEAT_MS);
    expect(shown(tree!)).toBe(ollieAnimations.peek);
  });

  it('can be told to stop on the last move for good', () => {
    act(() => {
      tree = create(<OllieSequence height={100} repeatMs={null} />);
    });
    pass(MOVE_MS * 2 + REPEAT_MS * 2);
    expect(shown(tree!)).toBe(ollieAnimations.wave);
  });

  it('draws every move at the same height, so Ollie never changes size between moves', () => {
    act(() => {
      tree = create(<OllieSequence height={100} />);
    });
    const size = () => tree!.root.findAll((n) => n.props.source !== undefined && n.props.autoplay !== undefined)[0].props.style.height;
    expect(size()).toBe(100);
    pass(MOVE_MS);
    expect(size()).toBe(100);
  });

  it('goes straight to the last move, held still, when the phone asks for less motion', () => {
    mockCalm = true;
    act(() => {
      tree = create(<OllieSequence height={100} />);
    });
    expect(shown(tree!)).toBe(ollieAnimations.wave);
  });
});
