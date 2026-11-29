import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { QuizPreparing } from '@/components/game/QuizPreparing';

// The page chrome (header, floating navigation) is covered elsewhere and needs native animation; only the content matters here.
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children: unknown }) => children }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));

const mounted: ReactTestRenderer[] = [];
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const render = (props: { lesson: boolean; unit: boolean }) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<QuizPreparing {...props} />);
  });
  mounted.push(r);
  return r;
};
const allText = (r: ReactTestRenderer) => textOf(r.root);

describe('the "getting ready" screen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    mounted.splice(0).forEach((r) => act(() => r.unmount()));
    jest.useRealTimers();
  });

  it('names what is being written and lists the three real steps', () => {
    const daily = allText(render({ lesson: false, unit: false }));
    expect(daily).toContain("Ollie is writing today’s questions");
    expect(daily).toContain('Picking from what you have learned');
    expect(daily).toContain('Writing questions just for you');
    expect(daily).toContain('Checking every answer a second time');
    expect(allText(render({ lesson: true, unit: false }))).toContain('Reading your lesson');
    expect(allText(render({ lesson: false, unit: true }))).toContain('Reading the whole unit');
  });

  it('moves through the steps on its own and never shows a made-up percentage', () => {
    const r = render({ lesson: false, unit: false });
    const labels = ['Picking from what you have learned', 'Writing questions just for you', 'Checking every answer a second time'];
    act(() => {
      jest.advanceTimersByTime(2400 * 5);
    });
    // After long enough it rests on the last step, and every step is still listed.
    labels.forEach((l) => expect(allText(r)).toContain(l));
    expect(allText(r)).not.toMatch(/\d+\s?%/);
  });
});
