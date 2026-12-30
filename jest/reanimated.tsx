// A stand-in for react-native-reanimated in tests (the real one needs the native worklets runtime, which Jest does not have).
// Animated views are plain views, shared values are plain objects, and "reduce motion" is ON, so every screen shows its final
// state at once and nothing waits on a timer. A test that needs something else mocks the module itself.
import { useRef } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';

/** Entering/exiting presets are chains like FadeInDown.delay(60).duration(300): any chain gives back itself. */
const preset: any = new Proxy(function () {}, { get: () => preset, apply: () => preset });

export default { View, Text, ScrollView, Image, createAnimatedComponent: (component: unknown) => component };

export const FadeIn = preset;
export const FadeOut = preset;
export const FadeInDown = preset;
export const FadeInUp = preset;
export const FadeOutUp = preset;
export const FadeInRight = preset;
export const SlideInDown = preset;
export const FadeOutRight = preset;
export const ZoomIn = preset;
export const LinearTransition = preset;

export const Easing: any = new Proxy({}, { get: () => () => (t: number) => t });

type Shared<T> = { value: T; get: () => T; set: (next: T | ((prev: T) => T)) => void };
export function useSharedValue<T>(initial: T): Shared<T> {
  const ref = useRef<Shared<T> | null>(null);
  if (!ref.current) {
    const box: Shared<T> = {
      value: initial,
      get: () => box.value,
      set: (next) => {
        box.value = typeof next === 'function' ? (next as (prev: T) => T)(box.value) : next;
      },
    };
    ref.current = box;
  }
  return ref.current;
}

export const useAnimatedStyle = (factory: () => object) => factory();
export const useAnimatedProps = (factory: () => object) => factory();
export const useReducedMotion = () => true;
export const withTiming = <T,>(value: T) => value;
export const withSpring = <T,>(value: T) => value;
export const withDelay = <T,>(_delay: number, value: T) => value;
export const withSequence = <T,>(...values: T[]) => values[values.length - 1];
export const withRepeat = <T,>(value: T) => value;
export const cancelAnimation = () => undefined;
export const runOnJS = <F extends (...args: never[]) => unknown>(fn: F) => fn;
/** Gesture handlers built on Reanimated (react-native-gesture-handler's GestureDetector) ask for an event hook. */
export const useEvent = () => () => undefined;
/** Picks the nearer end colour: enough for tests, which only check what is drawn, not how it blends. */
export const interpolateColor = (value: number, input: number[], output: string[]) => (value - input[0] < (input[input.length - 1] - input[0]) / 2 ? output[0] : output[output.length - 1]);
export const interpolate = (value: number, input: number[], output: number[]) => {
  const t = (value - input[0]) / (input[input.length - 1] - input[0] || 1);
  return output[0] + (output[output.length - 1] - output[0]) * Math.max(0, Math.min(1, t));
};

/** A shared value made outside a component (the floating navigation's "shrink while scrolling" flag). */
export const makeMutable = <T,>(initial: T): Shared<T> => {
  const box: Shared<T> = {
    value: initial,
    get: () => box.value,
    set: (next) => {
      box.value = typeof next === 'function' ? (next as (prev: T) => T)(box.value) : next;
    },
  };
  return box;
};
