import { describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { images, ollieAnimations } from '@/assets';
import { AnimatedOllie } from '@/components/ollie/AnimatedOllie';
import { MascotImage } from '@/components/ollie/MascotImage';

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
    expect(p.style).toEqual({ width: 72, height: 100 });
    expect(p.accessibilityLabel).toBe('Professor Ollie listening');
  });

  it('holds still on its first frame when the phone asks for less motion, or when told not to play', () => {
    mockCalm = true;
    expect(imageOf(<AnimatedOllie move="wave" height={100} />).autoplay).toBe(false);
    mockCalm = false;
    expect(imageOf(<AnimatedOllie move="wave" height={100} play={false} />).autoplay).toBe(false);
  });
});

describe('MascotImage', () => {
  const sourceOf = (el: React.ReactElement) => {
    let tree: ReactTestRenderer;
    act(() => {
      tree = create(el);
    });
    const source = tree!.root.findAll((n) => n.props.source !== undefined && n.props.contentFit === 'contain').at(-1)!.props.source;
    return Array.isArray(source) ? source[0] : source;
  };

  it('plays the moving Ollie for a still that has one, and holds its first frame when the phone asks for less motion', () => {
    mockCalm = false;
    for (const pose of ['locked', 'offline', 'thinking', 'trophy', 'premium', 'hint', 'done', 'books', 'reading', 'wave'] as const) {
      expect(sourceOf(<MascotImage source={images[pose]} contentFit="contain" />)).toBe(ollieAnimations[pose]);
    }
    mockCalm = true;
    expect(sourceOf(<MascotImage source={images.thinking} contentFit="contain" />)).toBe(ollieAnimations.thinking);
    let tree: ReactTestRenderer;
    act(() => {
      tree = create(<MascotImage source={images.thinking} contentFit="contain" />);
    });
    expect(tree!.root.findAll((n) => n.props.autoplay !== undefined)[0].props.autoplay).toBe(false);
  });

  it('shows any other picture as it is', () => {
    mockCalm = false;
    expect(sourceOf(<MascotImage source={images.oops} contentFit="contain" />)).toBe(images.oops);
  });
});
