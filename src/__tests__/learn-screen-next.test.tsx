import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LearnScreen from '@/app/(tabs)/learn';
import { getActiveCourse } from '@/content';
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

describe('strips for what is different today', () => {
  it('welcomes a student back after a few days away, without counting missed days', () => {
    useUserStore.setState({ lastActive: addDays(dayKey(), -9) });
    const text = textOf(render().root);
    expect(text).toContain('Welcome back');
    expect(text).toContain('One short lesson is a great way back in');
    expect(text).not.toMatch(/missed|lost your streak/i);
  });

  it('offers the unit test right after a unit is finished, while the next lesson stays on the path', () => {
    useUserStore.setState({ lessonsDone: unit1.lessons.map((l) => l.id) });
    const r = render();
    expect(textOf(r.root)).toContain('Unit 1 finished');
    press(r, label('Take it'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { unit: unit1.id } });
    expect(textOf(r.root)).toContain(unit2.lessons[0].title);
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

describe('the weekly goal', () => {
  it('starts unset, opens a sheet with small goals, and counts this week without judging', () => {
    const r = render();
    press(r, label('Set a weekly goal'));
    expect(textOf(r.root)).toContain('Each Monday starts fresh. A quiet week is never counted against you.');
    press(r, label('3 a week'));
    expect(useLearnStore.getState().weeklyGoal).toBe(3);
    expect(textOf(r.root)).toContain('0 of 3 this week');
  });

  it('counts the lessons of this week on the chip', () => {
    act(() => {
      useLearnStore.getState().setWeeklyGoal(1);
    });
    useUserStore.setState({ daily: { [dayKey()]: { xp: 40, questions: 0, lessons: 1, paths: { GCE_AL: { questions: 0, lessons: 1 } } } } });
    expect(textOf(render().root)).toContain('1 of 1 this week');
  });
});

describe('your subjects', () => {
  it('lists the subjects with their progress, and a subject with no lessons says what still works', () => {
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math', 'al-chem'] });
    const r = render();
    press(r, label(`${course.subject}. Your subjects`));
    expect(textOf(r.root)).toContain('Your Subjects');
    expect(textOf(r.root)).toContain('Studying now');
    expect(textOf(r.root)).toContain('No lessons yet');
    press(r, label('Chemistry. No lessons yet'));
    expect(textOf(r.root)).toContain('No A Level Chemistry Lessons Yet');
    press(r, label('Practise questions'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/practice-topic', params: { subject: 'al-chem' } });
  });

  it('opens the academic profile to change subjects', () => {
    const r = render();
    press(r, label(`${course.subject}. Your subjects`));
    press(r, (n) => n.props.accessibilityLabel === 'Change my subjects');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/change-path', params: { mode: 'subjects' } });
  });
});
