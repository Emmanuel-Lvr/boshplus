import { useEffect, useRef } from 'react';
import { Easing, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

/**
 * A number that glides to its new value. Steps smaller than `from` are simply taken: the sky moves a little every second, and
 * a room where nothing happens should not keep the phone busy. Under Reduce Motion every change is taken at once.
 */
export function useGlide(to: number, { ms = 600, from = 0, delay = 0 }: { ms?: number; from?: number; delay?: number } = {}): SharedValue<number> {
  const calm = useReducedMotion();
  const v = useSharedValue(to);
  const last = useRef(to);
  useEffect(() => {
    const step = Math.abs(to - last.current);
    last.current = to;
    if (step === 0) return;
    v.value = calm || step <= from ? to : withDelay(delay, withTiming(to, { duration: ms, easing: Easing.inOut(Easing.cubic) }));
  }, [calm, delay, from, ms, to, v]);
  return v;
}
