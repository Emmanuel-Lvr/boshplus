import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LessonScreen from '@/app/lesson';
import { QuizFeedbackBar } from '@/components/game/QuizFeedbackBar';
import type { QuizQuestion } from '@/data/quiz';
import { useLearnStore } from '@/learn/store';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

let mockParams: { id?: string; resume?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
  Redirect: ({ href }: { href: string }) => `redirect:${href}`,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ footer, children }: { footer?: unknown; children?: unknown }) => <>{children as never}{footer as never}</> }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/useStudyTimer', () => ({ useStudyTimer: jest.fn() }));
jest.mock('@/hooks/use-listen', () => ({ useListen: () => ({ state: 'idle', toggle: jest.fn(), stop: jest.fn() }) }));
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: jest.fn() }));
jest.mock('@/components/lesson/VideoCard', () => ({ VideoCard: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }) }));

const ID = 'maths-al-1-1';
const mounted: ReactTestRenderer[] = [];
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const mount = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, text: string) => {
  const hits = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text));
  if (!hits.length) throw new Error(`nothing to press with "${text}"`);
  act(() => hits[hits.length - 1].props.onPress());
};

beforeEach(() => {
  mockParams = { id: ID };
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
  useUserStore.setState({ lessonsDone: [], lastReward: null, totalXp: 0 });
  useLearnStore.setState({ places: {} });
});
afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

describe('the lesson, one step at a time', () => {
  it('opens on the first idea only, with a Continue button', () => {
    const text = textOf(mount(<LessonScreen />).root);
    expect(text).toContain('Indices and Surds');
    expect(text).toContain('Step 1 of 6');
    expect(text).toContain('Laws of indices');
    expect(text).toContain('Continue');
    expect(text).not.toContain('Quick check');
    expect(text).not.toContain('Finish lesson');
  });

  it('Continue opens the next step, folds the last one, and remembers the place', () => {
    const r = mount(<LessonScreen />);
    press(r, 'Continue');
    expect(textOf(r.root)).toContain('Step 2 of 6');
    expect(textOf(r.root)).toContain('Look back');
    expect(textOf(r.root)).not.toContain('says how many times');
    expect(useLearnStore.getState().places[ID]).toMatchObject({ block: 2, title: 'Laws of indices' });
    press(r, 'Look back');
    expect(textOf(r.root)).toContain('says how many times');
  });

  it('opens a worked example one line at a time, the answer with the last', () => {
    const r = mount(<LessonScreen />);
    press(r, 'Continue');
    expect(textOf(r.root)).not.toContain('Square each factor');
    press(r, 'Show step 1');
    expect(textOf(r.root)).toContain('Square each factor');
    expect(textOf(r.root)).not.toContain('Answer:');
    press(r, 'Show step 2');
    press(r, 'Show step 3');
    expect(textOf(r.root)).toContain('Answer: 4x²');
  });

  it('comes back to the step where the student stopped, and pays the XP at the end', () => {
    useLearnStore.setState({ places: { [ID]: { block: 5, title: 'Rules for surds', at: 1 } } });
    mockParams = { id: ID, resume: '1' };
    const r = mount(<LessonScreen />);
    expect(textOf(r.root)).toContain('Step 4 of 6');
    expect(textOf(r.root)).toContain('3 steps done');
    press(r, 'Continue');
    press(r, 'Continue');
    const last = textOf(r.root);
    expect(last).toContain('Key takeaway');
    expect(last).toContain('Quick check');
    expect(useUserStore.getState().lessonsDone).toEqual([]);
    press(r, 'Finish lesson');
    expect(useUserStore.getState().lessonsDone).toEqual([ID]);
    expect(useUserStore.getState().totalXp).toBe(40);
    expect(useLearnStore.getState().places[ID]).toBeUndefined();
  });

  it('shows a finished lesson whole, with its working open', () => {
    useUserStore.setState({ lessonsDone: [ID] });
    const text = textOf(mount(<LessonScreen />).root);
    for (const part of ['Laws of indices', 'Rules for surds', 'Answer: 7√2', 'Key takeaway', 'Quick check', 'XP already earned', 'Practise This Lesson Again']) expect(text).toContain(part);
    expect(text).not.toContain('Show step');
  });

  it('speaks French', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(mount(<LessonScreen />).root);
    expect(text).toContain('Étape 1 sur 6');
    expect(text).toContain('Continuer');
  });
});

describe('the answer sheet', () => {
  const question = { id: 'q', prompt: 'P', options: ['1', '2'], correct: 1, xp: 10, explanation: [{ text: 'Because 2² = 4.' }] } as unknown as QuizQuestion;
  const none = () => undefined;
  const sheet = (props: Partial<React.ComponentProps<typeof QuizFeedbackBar>>) => textOf(mount(<QuizFeedbackBar state="correct" question={question} canCheck isLast={false} onCheck={none} onContinue={none} onFlag={none} {...props} />).root);

  it('says a wrong answer was saved only when it was', () => {
    expect(sheet({ state: 'incorrect', saved: true })).toContain('Saved to Fix my mistakes');
    expect(sheet({ state: 'incorrect' })).not.toContain('Saved to');
    expect(sheet({ state: 'correct', saved: true })).not.toContain('Saved to');
  });

  it('names a run, shows the XP and the reason', () => {
    const text = sheet({ run: 3 });
    for (const part of ['Three in a row!', '+10 XP', 'Because 2² = 4.', 'Continue']) expect(text).toContain(part);
    expect(sheet({ run: 1, isLast: true })).toContain('Finish');
    useSettingsStore.setState({ language: 'fr' });
    expect(sheet({ run: 3 })).toContain('Trois d’affilée');
  });
});
