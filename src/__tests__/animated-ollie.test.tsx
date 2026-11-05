import { describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';

let mockCalm = false;
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockCalm }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function imageOf(el: React.ReactElement) {
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(el);
  });
  return tree!.root.findAll((n) => n.props.source !== undefined && n.props.autoplay !== undefined)[0].props;
}

describe('AnimatedOllie', () => {
  it('plays, sized by height with the animation’s own proportions', () => {
    mockCalm = false;
    const p = imageOf(<AnimatedOllie move="listening" height={100} />);
    expect(p.autoplay).toBe(true);
    expect(p.style).toEqual({ width: 100, height: 100 });
    expect(p.accessibilityLabel).toBe('Professor Ollie listening');
  });

  it('holds still on its first frame when the phone asks for less motion, or when told not to play', () => {
    mockCalm = true;
    expect(imageOf(<AnimatedOllie move="wave" height={100} />).autoplay).toBe(false);
    mockCalm = false;
    expect(imageOf(<AnimatedOllie move="wave" height={100} play={false} />).autoplay).toBe(false);
  });
});
