import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { SplashHandoff } from '@/components/ui/SplashHandoff';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const words = (r: ReactTestRenderer) =>
  r.root
    .findAllByType(Text)
    .map((n) => [n.props.children].flat().filter((c: unknown) => typeof c === 'string').join(''))
    .join(' ');

let tree: ReactTestRenderer | null = null;
const mount = (fontsReady: boolean, appReady: boolean) =>
  act(() => {
    tree = create(<SplashHandoff fontsReady={fontsReady} appReady={appReady} />);
  });
const pass = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
});

describe('SplashHandoff', () => {
  it('is plain white until the fonts are in', () => {
    mount(false, false);
    expect(tree!.root.findAllByType(Text)).toHaveLength(0);
    expect(tree!.toJSON()).not.toBeNull();
  });

  it('shows the name, the tagline and the loading line', () => {
    mount(true, false);
    const text = words(tree!);
    for (const ch of 'BoshPlus') expect(text).toContain(ch);
    expect(text).toContain('Study Smarter,');
    expect(text).toContain('Pass Ur Exams.');
    expect(text).toContain('Loading your quest');
  });

  it('stays while the app is still loading', () => {
    mount(true, false);
    pass(10000);
    expect(tree!.toJSON()).not.toBeNull();
  });

  it('leaves once the app is ready and the intro has had its time', () => {
    mount(true, true);
    pass(200);
    expect(tree!.toJSON()).not.toBeNull();
    pass(4000);
    expect(tree!.toJSON()).not.toBeNull();
    pass(1200);
    expect(tree!.toJSON()).toBeNull();
  });

  it('waits for the app to be built before Ollie drops, but only for a moment', () => {
    const waiting = () => (tree!.root.findByProps({ testID: 'splash-stage' }).props.style as unknown[]).some((s) => !!s && (s as { opacity?: number }).opacity === 0);
    mount(true, false);
    pass(100);
    expect(waiting()).toBe(true);
    pass(1200);
    pass(50);
    expect(waiting()).toBe(false);
    act(() => tree?.unmount());
    mount(true, true);
    pass(100);
    expect(waiting()).toBe(false);
  });
});
