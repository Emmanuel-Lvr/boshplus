import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PracticeScreen from '@/app/(tabs)/practice';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useTopicPractice } from '@/store/topicPractice';
import { useUserStore } from '@/store/user';
import { dayKey } from '@/lib/progress';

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
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math', 'al-physics'], examDate: '2099-06-01' });
  // Someone who has practised before (a first day is set up by the test that needs it).
  useUserStore.setState({ pathStats: { GCE_AL: { answered: 40, correct: 20 } }, daily: {}, streak: 0, lastActive: null });
  useRevisionStore.setState({ cards: {} });
  useMistakesStore.setState({ items: {}, fixedToday: null });
  useTopicPractice.setState({ history: {} });
});
/** `n` questions answered today, on a streak of `streak` days. */
const answeredToday = (n: number, streak = 3) => useUserStore.setState({ daily: { [dayKey()]: { xp: n * 5, questions: n, lessons: 0 } }, streak, lastActive: dayKey() });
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
    expect(text).toContain('Today’s training');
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
    expect(text).toContain('12cards due');
    expect(text).toContain('Fix 1 mistake');
    expect(text).not.toContain('Fix 1 mistakes');
    expect(text).toContain('1mistake to fix');
    expect(text).toContain('30 more and today’s goal is done');
    // 12 cards and 1 mistake: what the steps take, not a promise that they reach the goal.
    expect(text).toContain('These 2 steps take about 8 minutes');
    press(r, button('Start training'));
    expect(mockPush).toHaveBeenCalledWith('/revise');
  });

  it('turns the button to the mistakes once no cards are waiting', () => {
    Object.assign(mockDue, { cards: 20, mistakes: [{ subject: { name: 'Physics' } }, { subject: { name: 'Physics' } }] });
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Caught up');
    expect(text).toContain('Fix 2 mistakes');
    press(r, button('Start training'));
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

  it('greets a student who has never practised with a first drill on a subject they pick', () => {
    useUserStore.setState({ pathStats: {} });
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Your first training');
    expect(text).toContain('What shows up here');
    expect(text).not.toContain('Quick Power-Ups');
    const choices = r.root.findAll((n) => typeof n.type !== 'string' && n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
    const names = [...new Set(choices.map((n) => n.props.accessibilityLabel as string))];
    expect(names).toHaveLength(2);
    press(r, (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === names[1]);
    press(r, button('Start a drill'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/practice-topic', params: { subject: 'al-physics' } });
    // Full papers and Ollie are still one tap away.
    press(r, label('Ask Prof. Ollie'));
    expect(mockPush).toHaveBeenLastCalledWith('/tutor');
  });

  it('shows what was done once the goal is reached, counted from what the phone kept', () => {
    answeredToday(32, 13);
    const card = { due: '2099-01-01', interval: 1, ease: 2.5, reps: 1, lapses: 0, born: '2026-01-01' };
    useRevisionStore.setState({ cards: { a: { ...card, last: dayKey() }, b: { ...card, last: dayKey() }, old: { ...card, last: '2026-01-01' } } });
    useMistakesStore.getState().record('p', 'q1', 0);
    useMistakesStore.getState().clear('p:q1');
    useTopicPractice.getState().record({ title: 'Moments', subjectId: 'al-physics', subjectName: 'Physics', score: 4, total: 5 });
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Today’s goal is done');
    expect(text).toContain('32 questions today');
    expect(text).toContain('2 cards reviewed');
    expect(text).toContain('1 mistake fixed');
    expect(text).toContain('Drill on Moments: 4 of 5 right');
    expect(text).toContain('13 days in a row');
    expect(text).toContain('make it 14');
    press(r, button('Bonus drill: 5 questions'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/practice-topic', params: { subject: 'al-physics', topic: 'Moments' } });
  });

  it('lists the questions when the goal was reached with quizzes alone, and never yesterday’s fixes', () => {
    answeredToday(30, 1);
    useMistakesStore.setState({ fixedToday: { day: '2026-01-01', n: 9 } });
    const text = textOf(render().root);
    expect(text).toContain('30 questions answered');
    expect(text).not.toContain('mistakes fixed');
    expect(text).toContain('Your streak starts today');
  });

  it('is in French for a student who chose French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render().root);
    expect(text).toContain("S’entraîner");
    expect(text).toContain('Coups de pouce rapides');
    expect(text).toContain('Bloqué ? Appelle Ollie');
  });
});
