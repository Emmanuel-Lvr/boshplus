import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { ListenButton } from '@/components/game/ListenButton';
import type { SpeakState } from '@/lib/speech';

const mounted: ReactTestRenderer[] = [];
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const render = (state: SpeakState, onPress: () => void = () => undefined) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<ListenButton state={state} onPress={onPress} />);
  });
  mounted.push(r);
  return r;
};
// The icons are drawn as font glyphs (private-use characters); only the words matter here.
const words = (r: ReactTestRenderer) => textOf(r.root).replace(/[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]/gu, '');
const button = (r: ReactTestRenderer) => r.root.findByProps({ accessibilityRole: 'button' });

describe('the listen / stop button', () => {
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
  });

  it('is a quiet "Listen" speaker at rest, with no visible label', () => {
    const r = render('idle');
    expect(button(r).props.accessibilityLabel).toBe('Listen');
    expect(words(r)).toBe('');
  });

  it('becomes a labelled "Stop" button while the voice is being made and while it speaks', () => {
    for (const state of ['loading', 'playing'] as const) {
      const r = render(state);
      expect(button(r).props.accessibilityLabel).toBe('Stop');
      expect(words(r)).toBe('Stop');
      expect(button(r).props.accessibilityState).toMatchObject({ selected: true, busy: state === 'loading' });
    }
  });

  it('calls back on a tap, whichever state it is in', () => {
    for (const state of ['idle', 'loading', 'playing'] as const) {
      const onPress = jest.fn();
      const r = render(state, onPress);
      act(() => button(r).props.onPress());
      expect(onPress).toHaveBeenCalledTimes(1);
    }
  });
});
