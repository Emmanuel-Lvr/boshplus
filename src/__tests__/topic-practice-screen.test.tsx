import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import TopicPracticeScreen from '@/app/practice-topic';
import { dayKey } from '@/lib/progress';
import { topicKey } from '@/lib/topic-practice';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useTopicPractice } from '@/store/topicPractice';
import { useTutorStore } from '@/store/tutor';
import { wipeLocalAccountData } from '@/sync/documents';

// A whole set is played press by press, which is slow when the whole suite runs at once.
jest.setTimeout(30_000);

const mockPush = jest.fn();
const mockFetchTopics = jest.fn<(p: unknown) => Promise<unknown>>();
const mockGenerate = jest.fn<(p: unknown, o: unknown) => Promise<unknown>>();
const mockConsent = jest.fn<() => Promise<boolean>>();
const mockOpenTutor = jest.fn();

const mockParams: { subject?: string; topic?: string } = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }), usePreventRemove: () => () => undefined, useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/consent', () => ({ ensureAiConsent: () => mockConsent() }));
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (...a: unknown[]) => mockOpenTutor(...a) }));
jest.mock('@/lib/practice', () => ({ fetchTopics: (p: unknown) => mockFetchTopics(p), generateQuestions: (p: unknown, o: unknown) => mockGenerate(p, o) }));
jest.mock('@/components/layout/FlowHeader', () => ({ FlowHeader: () => null }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ header, belowHeader, footer, children }: { header?: unknown; belowHeader?: unknown; footer?: unknown; children?: unknown }) => <><View>{header as never}</View><View>{belowHeader as never}</View><View>{children as never}</View><View>{footer as never}</View></> };
});
jest.mock('@/components/game/ScoreRing', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ScoreRing: ({ percent, label }: { percent: number; label?: string }) => <Text>{`RING ${percent} ${label}`}</Text> };
});

const GROUPS = [
  {
    id: 'al-math',
    name: 'Mathematics',
    topics: [
      { id: 't1', title: 'Pure Mathematics: Calculus', hint: 'first principles, chain rule' },
      { id: 't2', title: 'Pure Mathematics: Algebra & Functions', hint: 'polynomials, partial fractions' },
      { id: 't3', title: 'Mechanics: Statics & Energy' },
    ],
  },
  { id: 'al-physics', name: 'Physics', topics: [{ id: 'p1', title: 'Waves' }] },
];
const question = (i: number) => ({ prompt: `Question text ${i}?`, options: ['one', 'two', 'three', 'four'], correct: i % 4, explanation: `Because ${i}.`, verified: true });
const SET = [0, 1, 2, 3, 4].map(question);

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const render = async () => {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<TopicPracticeScreen />);
  });
  await flush();
  mounted.push(r);
  return r;
};
const press = async (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  await act(async () => {
    found.props.onPress();
  });
  await flush();
};
const has = (text: string) => (n: ReactTestInstance) => textOf(n).includes(text);

beforeEach(() => {
  delete mockParams.subject;
  delete mockParams.topic;
  mockPush.mockClear();
  mockOpenTutor.mockClear();
  mockGenerate.mockReset();
  mockFetchTopics.mockReset();
  mockConsent.mockReset();
  wipeLocalAccountData();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math', 'al-physics'] });
  useTutorStore.setState({ practice: { day: '', count: 0 } });
  mockFetchTopics.mockResolvedValue(GROUPS);
  mockGenerate.mockResolvedValue(SET);
  mockConsent.mockResolvedValue(true);
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
  jest.restoreAllMocks();
});

describe('picking a topic', () => {
  it('says what a set is, and lists the topics with the area above each', async () => {
    const text = textOf((await render()).root);
    for (const part of ['What do you want to practise?', '5 questions', 'Checked twice', 'About 5 min', 'All topics', 'Pure Mathematics', 'Calculus', 'Algebra & Functions', 'Statics & Energy', 'first principles, chain rule']) expect(text).toContain(part);
    expect(text).not.toContain('Pure Mathematics: Calculus');
    expect(text).toContain('New');
  });

  it('shows the subject chips for a GCE student and switches the list', async () => {
    const r = await render();
    expect(textOf(r.root)).not.toContain('Waves');
    await press(r, (n) => n.props.accessibilityRole === 'button' && textOf(n) === 'Physics');
    expect(textOf(r.root)).toContain('Waves');
    expect(textOf(r.root)).not.toContain('Calculus');
  });

  it('finds topics as the student types, and clears the search', async () => {
    const r = await render();
    const input = r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0];
    await act(async () => {
      input.props.onChangeText('chain');
    });
    expect(textOf(r.root)).toContain('Calculus');
    expect(textOf(r.root)).not.toContain('Statics');
    await press(r, (n) => n.props.accessibilityLabel === 'Clear search');
    expect(textOf(r.root)).toContain('Statics');
  });

  it('offers to practise a typed topic that is not in the list, and starts it', async () => {
    const r = await render();
    const input = r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0];
    await act(async () => {
      input.props.onChangeText('logarithms');
    });
    expect(textOf(r.root)).toContain('No topic in your list matches that.');
    await press(r, has('Practise "logarithms"'));
    expect(mockGenerate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ topic: 'logarithms', subject: 'al-math', count: 5 }));
  });

  it('shows the best score on a topic already practised, and a "continue" row', async () => {
    useTopicPractice.getState().record({ title: 'Pure Mathematics: Calculus', subjectId: 'al-math', subjectName: 'Mathematics', score: 4, total: 5 });
    const text = textOf((await render()).root);
    expect(text).toContain('Continue practising');
    expect(text).toContain('4/5');
  });

  it('says so when the topics cannot load, and tries again', async () => {
    mockFetchTopics.mockRejectedValueOnce(new Error('offline'));
    const r = await render();
    expect(textOf(r.root)).toContain('Something went wrong');
    await press(r, has('Try again'));
    expect(textOf(r.root)).toContain('Calculus');
  });

  it('is written in French', async () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf((await render()).root);
    expect(text).toContain('Que veux-tu travailler ?');
    expect(text).toContain('Vérifiées deux fois');
    expect(text).toContain('Tous les thèmes');
  });
});

describe('starting a set', () => {
  it('does not start without the AI consent', async () => {
    mockConsent.mockResolvedValue(false);
    const r = await render();
    await press(r, has('Calculus'));
    expect(mockGenerate).not.toHaveBeenCalled();
    expect(textOf(r.root)).toContain('What do you want to practise?');
  });

  it('shows no "free sets left" count while the free limits are switched off', async () => {
    useTutorStore.setState({ practice: { day: dayKey(), count: 99 } });
    const r = await render();
    expect(textOf(r.root)).not.toContain('free practice sets left');
    await press(r, has('Calculus'));
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });

  it('goes back to the topics with a message when the questions cannot be made', async () => {
    mockGenerate.mockRejectedValueOnce(new Error('boom'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const r = await render();
    await press(r, has('Calculus'));
    expect(alert).toHaveBeenCalled();
    expect(textOf(r.root)).toContain('What do you want to practise?');
  });
});

describe('opened on one topic (Smart Revision, today\'s plan, "Your topics")', () => {
  it('starts that topic straight away, once, in the subject the link names', async () => {
    Object.assign(mockParams, { subject: 'al-physics', topic: 'waves' });
    const r = await render();
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(mockGenerate.mock.calls[0][1]).toMatchObject({ topic: 'Waves' });
    expect(textOf(r.root)).toContain('Question text 0?');
  });

  it('starts a topic that is not in the list under its own name', async () => {
    Object.assign(mockParams, { subject: 'al-math', topic: 'Probability' });
    await render();
    expect(mockGenerate.mock.calls[0][1]).toMatchObject({ topic: 'Probability', subject: 'al-math' });
  });
});

describe('a whole set', () => {
  /** Answers every question as `choose(i)` says and presses Check and Next until the results. */
  const play = async (r: ReactTestRenderer, choose: (i: number) => number) => {
    for (let i = 0; i < 5; i += 1) {
      expect(textOf(r.root)).toContain(`Question ${i + 1} of 5`);
      await press(r, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`Answer ${'ABCD'[choose(i)]}:`));
      await press(r, has('Check'));
      await press(r, has(i === 4 ? 'See results' : 'Next'));
    }
  };

  it('shows the question, marks each answer, and ends with the score and the answers', async () => {
    const r = await render();
    await press(r, has('Calculus'));
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(textOf(r.root)).toContain('Pure Mathematics: Calculus');
    expect(textOf(r.root)).toContain('Question text 0?');
    // Three right (questions 0, 1, 2) and two wrong (3 and 4).
    await play(r, (i) => (i <= 2 ? i % 4 : (i + 1) % 4));
    const text = textOf(r.root);
    expect(text).toContain('RING 60 3/5');
    expect(text).toContain('Good effort!');
    expect(text).toContain('You got 3/5 right');
    expect(text).toContain('Your answers');
    for (let i = 0; i < 5; i += 1) expect(text).toContain(`Question text ${i}?`);
    expect(text).toContain('Because 3.');
  });

  it('remembers the score on the topic', async () => {
    const r = await render();
    await press(r, has('Calculus'));
    await play(r, (i) => i % 4);
    const record = useTopicPractice.getState().history[topicKey('al-math', 'Pure Mathematics: Calculus')];
    expect(record).toMatchObject({ best: 5, total: 5, attempts: 1 });
    expect(textOf(r.root)).toContain('Great work!');
  });

  it('offers to go through the mistakes with Ollie only when there are some', async () => {
    const r = await render();
    await press(r, has('Calculus'));
    await play(r, (i) => i % 4);
    expect(textOf(r.root)).not.toContain('Go through my mistakes');
    await press(r, has('Choose another topic'));
    await press(r, has('Calculus'));
    await play(r, (i) => (i + 1) % 4);
    expect(textOf(r.root)).toContain('Keep going: every set makes you sharper.');
    await press(r, has('Go through my mistakes'));
    expect(mockOpenTutor).toHaveBeenCalledTimes(1);
  });

  it('starts the same topic again, or returns to the list', async () => {
    const r = await render();
    await press(r, has('Calculus'));
    await play(r, (i) => i % 4);
    await press(r, has('Practise this topic again'));
    expect(mockGenerate).toHaveBeenCalledTimes(2);
    expect(textOf(r.root)).toContain('Question 1 of 5');
  });
});
