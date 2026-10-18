import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import AudioScreen from '@/app/audio';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

const mockSpoken: string[] = [];
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ unit: 'unit-test' }), Redirect: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/layout/FlowHeader', () => ({ FlowHeader: () => null }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children?: unknown }) => <>{children as never}</> }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/speech', () => ({
  speak: async (text: string, _l: string, _n: boolean, onState: (s: string) => void) => {
    mockSpoken.push(text);
    onState('playing');
    setTimeout(() => onState('idle'), 1);
  },
  stopSpeaking: jest.fn(),
}));
jest.mock('@/content', () => {
  const lesson = (id: string, text: string) => ({ id, title: `Title ${id}`, minutes: 3, xp: 10, blocks: [{ type: 'text', text }], questions: [] });
  return { findUnit: () => ({ course: {}, unit: { id: 'unit-test', title: 'Test unit', lessons: [lesson('l1', 'First lesson text.'), lesson('l2', 'Second lesson text.')] } }) };
});

const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const press = (r: ReactTestRenderer, label: string) => {
  const found = r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  if (!found) throw new Error(`no ${label}`);
  act(() => found.props.onPress());
};

beforeEach(() => {
  jest.useFakeTimers();
  mockSpoken.length = 0;
  useSettingsStore.setState({ language: 'en', naturalVoice: false });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('the audio screen', () => {
  it('lists the lessons of the unit with the first one now playing', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<AudioScreen />);
    });
    mounted.push(r);
    const text = textOf(r.root);
    expect(text).toContain('Test unit');
    expect(text).toContain('Title l1');
    expect(text).toContain('Title l2');
    expect(text).toContain('Lesson 1 of 2');
  });

  it('plays lesson after lesson by itself, then stops at the end', async () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<AudioScreen />);
    });
    mounted.push(r);
    press(r, 'Play');
    for (let i = 0; i < 20; i += 1) await act(async () => void jest.advanceTimersByTime(300));
    expect(mockSpoken).toHaveLength(2);
    expect(mockSpoken[0]).toContain('First lesson text');
    expect(mockSpoken[1]).toContain('Second lesson text');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Play').length).toBeGreaterThan(0);
  });

  it('skips to the next lesson', async () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<AudioScreen />);
    });
    mounted.push(r);
    press(r, 'Next lesson');
    expect(textOf(r.root)).toContain('Lesson 2 of 2');
  });
});
