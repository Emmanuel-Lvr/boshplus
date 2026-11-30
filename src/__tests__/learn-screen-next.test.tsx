import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LearnScreen from '@/app/(tabs)/learn';
import { courseLessons, getActiveCourse } from '@/content';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';
import { useDownloadsStore } from '@/lessons/downloads';
import { useLearnStore } from '@/learn/store';
import { addDays, dayKey } from '@/lib/progress';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }), useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Screen: ({ header, belowHeader, overlay, children }: Record<string, unknown>) => (
      <>
        <View>{header as never}</View>
        <View>{belowHeader as never}</View>
        <View>{children as never}</View>
        <View>{overlay as never}</View>
      </>
    ),
  };
});

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<LearnScreen />);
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
const label = (text: string) => (n: ReactTestInstance) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(text);

const course = getActiveCourse('GCE_AL', ['al-math'])!;
const lessons = courseLessons(course);
const [unit1, unit2] = course.units;

beforeEach(() => {
  mockPush.mockClear();
  wipeLocalAccountData();
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
  // Unit 1 finished and the first lesson of unit 2 too: the student is on unit 2's second lesson.
  useUserStore.setState({ lessonsDone: [...unit1.lessons.map((l) => l.id), unit2.lessons[0].id] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('the next step on Learn', () => {
  const current = unit2.lessons[1];

  it('makes the lesson the student is up to the main action, with its unit, time, practice and XP', () => {
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('CONTINUE UNIT 2');
    expect(text).toContain(current.title);
    expect(text).toContain(`Lesson 2 of ${unit2.lessons.length} in ${unit2.title}`);
    expect(text).toContain(`${current.minutes} min read`);
    expect(text).toContain('Works offline');
    press(r, label(`Start lesson: ${current.title}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: current.id } });
  });

  it('welcomes a student back after a few days away, without counting missed days', () => {
    useUserStore.setState({ lastActive: addDays(dayKey(), -9) });
    const text = textOf(render().root);
    expect(text).toContain('WELCOME BACK');
    expect(text).toContain('One short lesson is a great way back in.');
    expect(text).not.toMatch(/missed|lost your streak/i);
  });

  it('offers the unit test right after a unit is finished, with the next lesson as the other choice', () => {
    useUserStore.setState({ lessonsDone: unit1.lessons.map((l) => l.id) });
    const r = render();
    expect(textOf(r.root)).toContain('UNIT 1 FINISHED');
    press(r, label('Take the unit test'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { unit: unit1.id } });
    press(r, label(`Or carry on with ${unit2.lessons[0].title}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: unit2.lessons[0].id } });
  });
});

describe('the weekly goal', () => {
  it('starts unset, offers small goals, and counts this week without judging', () => {
    const r = render();
    expect(textOf(r.root)).toContain('How many lessons a week suits you?');
    press(r, label('3 a week'));
    expect(useLearnStore.getState().weeklyGoal).toBe(3);
    expect(textOf(r.root)).toContain('0 of 3 lessons this week');
    expect(textOf(r.root)).toContain('A new week, a fresh start.');
  });

  it('says a met goal is met, and that more is a bonus', () => {
    act(() => {
      useLearnStore.getState().setWeeklyGoal(1);
    });
    useUserStore.setState({ daily: { [dayKey()]: { xp: 40, questions: 0, lessons: 1, paths: { GCE_AL: { questions: 0, lessons: 1 } } } } });
    expect(textOf(render().root)).toContain('Goal met this week. Anything more is a bonus.');
  });
});

describe('optional review and the lesson list', () => {
  it('offers another go at a finished lesson whose quiz went badly, apart from the course', () => {
    useUserStore.setState({ scores: { [`lesson:${unit1.lessons[0].id}`]: { correct: 1, total: 6 } } });
    const r = render();
    expect(textOf(r.root)).toContain('Review (optional)');
    press(r, label(`Try the quiz again: ${unit1.lessons[0].title}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { lesson: unit1.lessons[0].id } });
  });

  it('says when it could not check for new lessons, that the lessons here still work, and can try again', () => {
    useDownloadsStore.setState({ lastError: 'server' });
    const r = render();
    expect(textOf(r.root)).toContain('Could not check for new lessons');
    expect(textOf(r.root)).toContain('Your lessons here still work.');
    expect(r.root.findAll(label('Try again')).length).toBeGreaterThan(0);
    act(() => {
      useDownloadsStore.setState({ lastError: null });
    });
  });
});
