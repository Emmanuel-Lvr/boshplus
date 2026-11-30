import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LearnScreen from '@/app/(tabs)/learn';
import { courseLessons, getActiveCourse } from '@/content';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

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

describe('Learn', () => {
  const current = unit2.lessons[1];
  const number = lessons.findIndex((l) => l.id === current.id) + 1;

  it('shows the unit being worked on, with its own progress, in one header', () => {
    const text = textOf(render().root);
    expect(text).toContain(unit2.title);
    expect(text).toContain(`Unit 2 of ${course.units.length}`);
    expect(text).toContain(`1 of ${unit2.lessons.length} lessons`);
  });

  it('has one Start pill, on the current lesson, and the lesson opens from its circle', () => {
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain(current.title);
    expect(text.match(/START · \+/g)).toHaveLength(1);
    expect(text).toContain(`START · +${current.xp} XP`);
    expect(text).toContain(`${current.minutes} min · ${current.questions.length} Qs`);
    press(r, label(`Lesson ${number}, ${current.title}. Start`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: current.id } });
  });

  it('shows the unit and the whole course apart, says when the unit test opens, and keeps the chest after the current lesson', () => {
    const text = textOf(render().root);
    expect(text).toContain('This unit');
    expect(text).toContain(`1 of ${unit2.lessons.length} lessons`);
    expect(text).toContain('Whole course');
    expect(text).toContain(`${unit1.lessons.length + 1} of ${lessons.length} lessons`);
    expect(text).toContain('The unit test opens when every lesson here is done.');
    expect(text).not.toContain('to open the reward chest');
    expect(text).toContain(`Opens after Lesson ${number}`);
    expect(text).toContain('Boss stage');
    expect(text).toContain(`Opens when all ${unit2.lessons.length} lessons are done.`);
  });

  it('says what the chest holds, and invents no extra reward', () => {
    const r = render();
    press(r, label('Reward chest'));
    expect(textOf(r.root)).toContain(`This chest holds the ${current.xp} XP of Lesson ${number}.`);
  });

  it('switches units from a sheet that names every unit', () => {
    const r = render();
    press(r, label('Change unit'));
    const text = textOf(r.root);
    expect(text).toContain('Choose a Unit');
    course.units.forEach((u) => expect(text).toContain(u.title));
    expect(text).toContain("You’re here");
    press(r, label(`Unit 1, ${unit1.title}`));
    expect(textOf(r.root)).toContain(`Unit 1 of ${course.units.length}`);
    // Away from the current lesson, the Up next card brings the student back to its unit.
    press(r, label('Show unit 2'));
    expect(textOf(r.root)).toContain(`Unit 2 of ${course.units.length}`);
  });

  it('explains a locked step in a sheet and offers the lesson the student is up to', () => {
    const r = render();
    press(r, label(`${unit2.lessons[2].title}, locked`));
    const text = textOf(r.root);
    expect(text).toContain('Not unlocked yet');
    expect(text).toContain(`Lessons open one at a time. Finish "${current.title}" first to unlock this one.`);
    expect(text).toContain(`1 of ${unit2.lessons.length} done`);
    press(r, (n) => n.props.accessibilityRole === 'button' && textOf(n).includes(`Go to Lesson ${number}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: current.id } });
  });
});
