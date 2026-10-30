import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ScoreRing } from '@/components/game/ScoreRing';
import { PopIn, PressScale, Reveal, SwapIn, useCountUp, usePop, useShake } from '@/components/ui/motion';
import { SegmentedProgress } from '@/components/ui/SegmentedProgress';

const mounted: ReactTestRenderer[] = [];
const render = (node: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(node);
  });
  mounted.push(r);
  return r;
};
afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

describe('the motion kit (in tests the phone is "reduce motion", so everything shows its final state at once)', () => {
  it('Reveal and PopIn show their content straight away', () => {
    const r = render(
      <>
        <Reveal index={3}>
          <Text>revealed</Text>
        </Reveal>
        <PopIn delay={200}>
          <Text>popped</Text>
        </PopIn>
      </>,
    );
    expect(JSON.stringify(r.toJSON())).toContain('revealed');
    expect(JSON.stringify(r.toJSON())).toContain('popped');
  });

  it('PressScale still presses: it passes taps, and its own press handlers, through', () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    const r = render(
      <PressScale accessibilityLabel="card" onPress={onPress} onPressIn={onPressIn}>
        <Text>tap me</Text>
      </PressScale>,
    );
    const pressable = r.root.findAll((n) => n.props.accessibilityLabel === 'card' && typeof n.props.onPress === 'function')[0];
    act(() => pressable.props.onPressIn({}));
    act(() => pressable.props.onPress());
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('useCountUp is the final number at once when motion is reduced, and follows a changed target', () => {
    const seen: number[] = [];
    function Probe({ value }: { value: number }) {
      seen.push(useCountUp(value));
      return null;
    }
    const r = render(<Probe value={120} />);
    expect(seen.at(-1)).toBe(120);
    act(() => r.update(<Probe value={500} />));
    expect(seen.at(-1)).toBe(500);
    expect(seen).not.toContain(0);
  });

  it('usePop and useShake give a style and never throw, including when their trigger changes', () => {
    const styles: unknown[] = [];
    function Probe({ liked, wrong }: { liked: boolean; wrong: boolean }) {
      styles.push(usePop(liked), useShake(wrong));
      return null;
    }
    const r = render(<Probe liked={false} wrong={false} />);
    act(() => r.update(<Probe liked wrong />));
    expect(styles.length).toBeGreaterThan(2);
    expect(styles.every((s) => s && typeof s === 'object')).toBe(true);
  });

  it('the score ring, the lesson steps and a swapped-in question show their final state at once', () => {
    const r = render(
      <>
        <ScoreRing percent={72} label="18/25" />
        <SegmentedProgress total={5} filled={3} />
        <SwapIn>
          <Text>next question</Text>
        </SwapIn>
      </>,
    );
    const json = JSON.stringify(r.toJSON());
    expect(json).toContain('72');
    expect(json).toContain('next question');
    expect(json).toContain('"now":3');
  });
});
