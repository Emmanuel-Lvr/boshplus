import { useCallback, useEffect } from 'react';
import { cancelAnimation, Easing, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

/** One clock for one animation: `t` goes from 0 to `length` ms, once, each time it is played. */
export interface Run {
  t: SharedValue<number>;
  length: number;
  play: () => void;
}

/**
 * A clock that plays by itself when the screen opens (`auto`), or only when `play` is called. Under Reduce Motion it stands at
 * the end from the start, so every part shows how it finishes.
 */
export function useRun(length: number, { auto = false, delay = 0, rest = 'end' }: { auto?: boolean; delay?: number; /** Where it waits before the first `play`. */ rest?: 'start' | 'end' } = {}): Run {
  const calm = useReducedMotion();
  const t = useSharedValue(calm || (!auto && rest === 'end') ? length : 0);
  const play = useCallback(() => {
    if (calm) {
      t.set(length);
      return;
    }
    cancelAnimation(t);
    t.set(0);
    t.set(withDelay(delay, withTiming(length, { duration: length, easing: Easing.linear })));
  }, [calm, delay, length, t]);
  useEffect(() => {
    if (auto) play();
    return () => cancelAnimation(t);
  }, [auto, play, t]);
  return { t, length, play };
}
