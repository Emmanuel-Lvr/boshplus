import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import DailyQuestion from '@/app/daily-question';
import MistakesScreen from '@/app/mistakes';
import ReviseScreen from '@/app/revise';
import { addDays, dayKey } from '@/lib/progress';
import type { Card } from '@/srs/cards';
import { nextState } from '@/srs/schedule';
import { useAcademicStore } from '@/store/academic';
import { useDailyQuestion } from '@/store/dailyQuestion';
import { useMistakesStore } from '@/store/mistakes';
import { useQuestionBank } from '@/store/question-bank';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ footer, children }: { footer?: unknown; children?: unknown }) => <>{children as never}{footer as never}</> }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/useStudyTimer', () => ({ useStudyTimer: jest.fn() }));
jest.mock('@/hooks/use-listen', () => ({ useListen: () => ({ state: 'idle', toggle: jest.fn(), stop: jest.fn() }) }));
const mockTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (prompt: unknown) => mockTutor(prompt) }));
const mockMoment = jest.fn();
jest.mock('@/components/moments/host', () => ({ showMoment: (m: unknown) => mockMoment(m) }));
// Tests run with Reduce Motion on, which skips every moment: allow them here to see that one is asked for.
jest.mock('@/components/moments/kit', () => ({ useMayPlay: () => true }));
jest.mock('@/components/moments/PracticeMoments', () => ({ DailyQuestionMoment: () => null }));
jest.mock('@/widgets/sync', () => ({ readQuestionInput: () => ({ signedIn: true, candidates: [{ question: { id: 'dq' }, subject: 'Physics' }] }) }));
let mockCards: Card[] = [];
jest.mock('@/srs/prepare', () => ({ prepareRevision: async () => ({ cards: mockCards }) }));

const mounted: ReactTestRenderer[] = [];
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const mount = async (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};
const press = async (r: ReactTestRenderer, text: string) => {
  const hits = r.root.findAll((n) => typeof n.props.onPress === 'function' && (textOf(n).includes(text) || String(n.props.accessibilityLabel ?? '').startsWith(text)));
  if (!hits.length) throw new Error(`nothing to press with "${text}"`);
  await act(async () => hits[hits.length - 1].props.onPress());
};

const BANK = 'GCE_AL|en|lesson|x';
const snapshot = (prompt: string, subjectId: string, label: string) => ({ question: { prompt, options: ['1/6', '1/8', '-6', '-8'], correct: 1, explanation: 'A negative power means a reciprocal.' }, subjectId, label });

beforeEach(() => {
  mockParams = {};
  mockCards = [];
  [mockPush, mockReplace, mockTutor, mockMoment].forEach((m) => m.mockClear());
  useSettingsStore.setState({ language: 'en', aiConsent: true });
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math', 'al-physics'] } });
  useUserStore.setState({ name: 'Ada Ngo', lessonsDone: [], totalXp: 0 });
  useMistakesStore.setState({ items: {}, lastReview: null, fixedToday: null });
  useRevisionStore.setState({ cards: {} });
  useDailyQuestion.setState({ days: [] });
});
afterEach(async () => {
  for (const r of mounted.splice(0)) await act(async () => r.unmount());
});

describe('Fix my mistakes', () => {
  const three = () => {
    const { record } = useMistakesStore.getState();
    record(BANK, 'a', 0, snapshot('What is the value of 2⁻³?', 'al-math', 'Indices and Surds'));
    record(BANK, 'a', 0);
    record(BANK, 'b', 2, snapshot('Second question', 'al-math', 'Indices and Surds'));
    record(BANK, 'c', 3, snapshot('Third question', 'al-physics', 'Moments'));
  };

  it('says how many are left, most missed first, and starts a session with the XP it can earn', async () => {
    three();
    const r = await mount(<MistakesScreen />);
    const text = textOf(r.root);
    expect(text).toContain('Fix my mistakes');
    expect(text).toContain('it leaves your pile.');
    expect(text).toContain('Missed 2 times');
    expect(text.indexOf('2⁻³')).toBeLessThan(text.indexOf('Second question'));
    await press(r, 'Fix 3 now · +30 XP');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { mode: 'mistakes' } });
  });

  it('opens a card to your answer beside the right one, with the reason and Ollie', async () => {
    three();
    const r = await mount(<MistakesScreen />);
    expect(textOf(r.root)).not.toContain('Right answer');
    await press(r, 'Pure Mathematics with Mechanics, Indices and Surds. What is');
    const text = textOf(r.root);
    expect(text).toContain('Right answer');
    expect(text).toContain('A negative power means a reciprocal.');
    await press(r, 'Ask Ollie to explain');
    expect(mockTutor).toHaveBeenCalledTimes(1);
  });

  it('shows one subject at a time and fixes only that one', async () => {
    three();
    const r = await mount(<MistakesScreen />);
    await press(r, 'Physics 1');
    expect(textOf(r.root)).not.toContain('Second question');
    await press(r, 'Fix 1 now');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { mode: 'mistakes', subject: 'al-physics' } });
  });

  it('shows what a session just fixed once, not on the next visit', async () => {
    three();
    useMistakesStore.setState({ lastReview: { fixed: 2, total: 5, example: { subject: 'Mathematics', question: 'q', was: 'a', now: 'b' } } });
    const text = textOf((await mount(<MistakesScreen />)).root);
    expect(text).toContain('of 5 fixed');
    expect(text).toContain('Nice work, Ada!');
    expect(text).toContain('3 are left in your pile.');
    expect(text).toContain('+20 XP');
    expect(text).toContain('Fix 3 more');
    expect(useMistakesStore.getState().lastReview).toBeNull();
    expect(mockMoment).toHaveBeenCalledTimes(1);
    expect(textOf((await mount(<MistakesScreen />)).root)).not.toContain('of 5 fixed');
  });

  it('does not celebrate a session that fixed nothing', async () => {
    three();
    useMistakesStore.setState({ lastReview: { fixed: 0, total: 3 } });
    const text = textOf((await mount(<MistakesScreen />)).root);
    expect(text).toContain('None fixed this time. Have another go!');
    expect(text).not.toContain('Nice work');
    expect(mockMoment).not.toHaveBeenCalled();
  });

  it('says so when the pile is empty', async () => {
    const text = textOf((await mount(<MistakesScreen />)).root);
    expect(text).toContain('Your pile is empty!');
    expect(text).toContain('Try a practice paper');
  });
});

describe('the revision deck', () => {
  const flash = (n: number): Card => ({ id: `c${n}`, lessonId: 'maths-al-1-1', lessonTitle: 'Indices and Surds', kind: 'formula', front: `Front ${n}`, back: `Back ${n}` });
  const asked: Card = { id: 'q1', lessonId: 'maths-al-1-1', lessonTitle: 'Quadratics', kind: 'question', front: 'What are the roots?', back: 'x', ai: { bankKey: BANK, question: { id: 'q1', prompt: 'What are the roots?', options: ['2 and 3', '-2 and -3', '1 and 6', '-1 and 6'], correct: 0, explanation: 'Factorise it.' } } };
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
  beforeEach(() => {
    useUserStore.setState({ lessonsDone: ['maths-al-1-1'] });
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'queueMicrotask', 'nextTick'] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('turns a card over, asks how well it was known, and ends with when the cards come back', async () => {
    mockCards = [flash(1), flash(2)];
    const r = await mount(<ReviseScreen />);
    expect(textOf(r.root)).toContain('Tap the card to turn it over');
    expect(textOf(r.root)).not.toContain('How well did you know it?');
    await press(r, 'Show answer');
    expect(textOf(r.root)).toContain('How well did you know it?');
    await press(r, 'Good');
    await wait(1000);
    await press(r, 'Show answer');
    await press(r, 'Easy');
    await wait(1000);
    const text = textOf(r.root);
    expect(text).toContain('Deck cleared!');
    expect(text).toContain('You remembered 2 of 2.');
    expect(text).toContain('When they come back');
    expect(text).toContain('Tomorrow1 card');
    expect(text).toContain('In 3 days1 card');
    await press(r, 'Continue');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/feedback', params: { to: '/(tabs)/practice' } });
  });

  it('a wrong pick shows both answers, is saved to the pile, and only offers Continue', async () => {
    mockCards = [asked];
    const r = await mount(<ReviseScreen />);
    await press(r, 'Answer B');
    await wait(1000);
    const text = textOf(r.root);
    expect(text).toContain('Not quite');
    expect(text).toContain('You said -2 and -3');
    expect(text).toContain('Saved to Fix my mistakes.');
    expect(text).not.toContain('How easy was it?');
    expect(Object.keys(useMistakesStore.getState().items)).toHaveLength(1);
    await press(r, 'Continue');
    await wait(1000);
    // The card was forgotten, so it is asked again before the deck is done.
    expect(textOf(r.root)).toContain('Pick the answer you think is right');
  });

  it('a right pick asks how easy it was and shows the XP', async () => {
    mockCards = [asked];
    const r = await mount(<ReviseScreen />);
    await press(r, 'Answer A');
    await wait(1000);
    const text = textOf(r.root);
    expect(text).toContain('Correct!');
    expect(text).toContain('+3 XP');
    expect(text).toContain('How easy was it?');
    expect(text).not.toContain('Again');
  });

  it('says how many cards come next when nothing is due', async () => {
    mockCards = [flash(1), flash(2)];
    const today = dayKey();
    useRevisionStore.setState({ cards: { c1: nextState(undefined, 'good', today), c2: nextState(undefined, 'good', today) } });
    const text = textOf((await mount(<ReviseScreen />)).root);
    expect(text).toContain('You are all caught up!');
    expect(text).toContain('2 cards tomorrow');
  });
});

describe('Ollie’s question of the day', () => {
  const today = dayKey();
  beforeEach(() => {
    mockParams = { q: 'dq' };
    useQuestionBank.setState({ banks: { [BANK]: { questions: [{ id: 'dq', prompt: 'Which quantity is a vector?', options: ['Mass', 'Velocity', 'Energy', 'Temperature'], correct: 1, explanation: 'It has a direction.' }] } as never } });
  });

  it('counts the days in a row up to yesterday, then today once it is answered', async () => {
    useDailyQuestion.setState({ days: [addDays(today, -2), addDays(today, -1)] });
    const r = await mount(<DailyQuestion />);
    expect(textOf(r.root)).toContain('2 days in a row');
    expect(textOf(r.root)).toContain('Answer to make it 3');
    expect(textOf(r.root)).toContain('Physics');
    await press(r, 'Answer B');
    const text = textOf(r.root);
    expect(text).toContain('3 days in a row');
    expect(text).toContain('Counted for today');
    expect(text).toContain('Correct! Nice one.');
    expect(text).toContain('It has a direction.');
  });

  it('a wrong answer names the right one, and an answered widget tap opens on the result', async () => {
    mockParams = { q: 'dq', pick: '0' };
    const text = textOf((await mount(<DailyQuestion />)).root);
    expect(text).toContain('The answer is B, Velocity.');
    expect(text).toContain('A new question comes tomorrow.');
    expect(useDailyQuestion.getState().days).toEqual([today]);
  });

  it('has a way on when the question is no longer saved', async () => {
    mockParams = { q: 'gone' };
    expect(textOf((await mount(<DailyQuestion />)).root)).toContain('This question has gone');
  });
});
