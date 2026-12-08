import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PracticeScreen from '@/app/(tabs)/practice';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children?: unknown }) => <>{children as never}</> }));

// What is due is decided elsewhere (the review schedule and the mistake bank, both tested on their own): set it directly here.
const mockDue = { cards: 0, due: 0, fresh: 0, mistakes: [] as { subject: { name: string } }[] };
jest.mock('@/srs/deck', () => ({ revisionDeck: () => Array.from({ length: mockDue.cards }, (_, i) => ({ id: `c${i}` })) }));
jest.mock('@/srs/schedule', () => ({ buildQueue: () => ({ due: [], dueTotal: mockDue.due, fresh: Array.from({ length: mockDue.fresh }) }) }));
jest.mock('@/data/mistakes', () => ({ resolveMistakes: () => mockDue.mistakes }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<PracticeScreen />);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
const label = (start: string) => (n: ReactTestInstance) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(start);
const button = (text: string) => (n: ReactTestInstance) => n.props.accessibilityRole === 'button' && (n.props.accessibilityLabel ?? textOf(n)) === text;

beforeEach(() => {
  mockPush.mockClear();
  Object.assign(mockDue, { cards: 0, due: 0, fresh: 0, mistakes: [] });
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: '2099-06-01' });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('Practice', () => {
  it('leaves the boss quiz, the exam countdown and the week chart to Home and Profile', () => {
    const text = textOf(render().root);
    expect(text).toContain("Today’s practice");
    expect(text).not.toContain('Daily Boss Quiz');
    expect(text).not.toContain('Days Left');
    expect(text).not.toContain('Weekly Drill');
  });

  it('starts the day with a quick drill, never "all caught up" beside 0 of 30, when nothing is waiting', () => {
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Start today with a quick drill');
    expect(text).not.toContain('All caught up');
    expect(text).toContain('Learn first');
    expect(text).toContain('All clear');
    press(r, button('Start a drill'));
    expect(mockPush).toHaveBeenCalledWith('/practice-topic');
  });

  it('puts due review cards first, with one button that starts the review', () => {
    Object.assign(mockDue, { cards: 20, due: 12, mistakes: [{ subject: { name: 'Physics' } }] });
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Review 12 cards');
    expect(text).toContain('NEXT UP');
    expect(text).toContain('12 due');
    expect(text).toContain('Fix 1 mistakes');
    expect(text).toContain('1 to fix');
    expect(text).toContain('30 questions to today’s goal');
    press(r, button('Start with the cards'));
    expect(mockPush).toHaveBeenCalledWith('/revise');
  });

  it('turns the button to the mistakes once no cards are waiting', () => {
    Object.assign(mockDue, { cards: 20, mistakes: [{ subject: { name: 'Physics' } }, { subject: { name: 'Physics' } }] });
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Caught up');
    expect(text).toContain('Fix 2 mistakes');
    press(r, button('Start with your mistakes'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { mode: 'mistakes' } });
  });

  it('counts today against the daily goal', () => {
    expect(textOf(render().root)).toContain('of 30');
  });

  it('opens each way to practise and to get help', () => {
    const r = render();
    const cases: [string, unknown][] = [
      ['Review cards', '/revise'],
      ['Mistakes', '/mistakes'],
      ['Topic Practice', '/practice-topic'],
      ['Ask Prof. Ollie', '/tutor'],
      ['Ready for a full paper?', '/past-questions'],
    ];
    for (const [name, href] of cases) {
      press(r, label(name));
      expect(mockPush).toHaveBeenLastCalledWith(href);
    }
  });

  it('is in French for a student who chose French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render().root);
    expect(text).toContain("S’entraîner");
    expect(text).toContain('Coups de pouce rapides');
    expect(text).toContain('Bloqué ? Appelle Ollie');
  });
});
