import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LearnScreen from '@/app/(tabs)/learn';
import { courseLessons, getActiveCourse } from '@/content';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { useLearnStore } from '@/learn/store';
import { wipeLocalAccountData } from '@/sync/documents';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: jest.fn() }), useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
// Review cards due today, by lesson (the real summary needs a scheduled deck; the path only reads this).
let mockDueByLesson: Record<string, number> = {};
jest.mock('@/srs/summary', () => ({
  useRevisionSummary: () => {
    const due = Object.values(mockDueByLesson).reduce((a, b) => a + b, 0);
    return { total: due, due, fresh: 0, dueByLesson: mockDueByLesson };
  },
}));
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
  mockDueByLesson = {};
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

describe('Learn, path first', () => {
  const current = unit2.lessons[1];
  const number = lessons.findIndex((l) => l.id === current.id) + 1;
  const textHas = (r: ReactTestRenderer, s: string) => expect(textOf(r.root)).toContain(s);

  it('shows the subject and unit, and a banner with the unit and the whole course apart', () => {
    const r = render();
    textHas(r, unit2.title);
    textHas(r, `UNIT 2 OF ${course.units.length}`);
    textHas(r, 'UNIT 2 · TRIG TOWER');
    textHas(r, `1 of ${unit2.lessons.length}`);
    textHas(r, `Whole course: ${unit1.lessons.length + 1} of ${lessons.length} lessons`);
  });

  it('gives a unit with its own world its scene, and keeps Ollie reading for a course without one', () => {
    const r = render();
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Ollie in Trig Tower').length).toBeGreaterThan(0);
    act(() => {
      useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-cs'] });
    });
    const cs = getActiveCourse('GCE_AL', ['al-cs'])!;
    const r2 = render();
    textHas(r2, `UNIT 1 · ${cs.units[0].title.toUpperCase()}`);
    expect(r2.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Ollie in ')).length).toBe(0);
  });

  it('puts the next lesson on the path with its card: time, practice, XP, offline, and one Start', () => {
    const r = render();
    textHas(r, `UP NEXT · LESSON 2 OF ${unit2.lessons.length}`);
    textHas(r, current.title);
    textHas(r, `${current.minutes} min read`);
    textHas(r, 'Works offline');
    expect(textOf(r.root)).not.toContain('reward chest');
    press(r, label(`Start lesson: ${current.title}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: current.id } });
  });

  it('opens a preview from the lesson on the path, with what it covers and a way to ask Ollie', () => {
    const r = render();
    press(r, label(`Lesson ${number}, ${current.title}`));
    textHas(r, 'Ask Ollie about this lesson');
    press(r, (n) => n.props.accessibilityLabel === 'Start lesson');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: current.id } });
  });

  it('shows stars on a finished lesson, and its sheet offers the quiz for more', () => {
    const done = unit2.lessons[0];
    const doneNumber = lessons.findIndex((l) => l.id === done.id) + 1;
    useUserStore.setState({ scores: { [`lesson:${done.id}`]: { correct: 4, total: 6 } } });
    const r = render();
    textHas(r, 'GET THE 3RD STAR');
    press(r, label(`Lesson ${doneNumber}, ${done.title}`));
    textHas(r, 'Your best quiz: 4 of 6 right (67%). Score 90% or more for the next star.');
    press(r, label('Go for star 3'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/quiz', params: { lesson: done.id } });
  });

  it('switches units from a sheet that names every unit', () => {
    const r = render();
    press(r, label('Change unit'));
    const text = textOf(r.root);
    expect(text).toContain('Choose a Unit');
    course.units.forEach((u) => expect(text).toContain(u.title));
    press(r, label(`Unit 1, ${unit1.title}`));
    textHas(r, `UNIT 1 OF ${course.units.length}`);
  });

  it('explains a locked lesson and opens the preview of the lesson the student is up to', () => {
    const r = render();
    press(r, label(`${unit2.lessons[2].title}, locked`));
    textHas(r, 'Not unlocked yet');
    textHas(r, `Lessons open one at a time. Finish "${current.title}" first to unlock this one.`);
    press(r, (n) => n.props.accessibilityRole === 'button' && textOf(n).includes(`Go to Lesson ${number}`));
    textHas(r, 'Ask Ollie about this lesson');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('ends the unit with its boss stage and names the next unit', () => {
    const r = render();
    textHas(r, `${unit2.title} unit test`);
    textHas(r, `Opens when all ${unit2.lessons.length} lessons are done.`);
    textHas(r, `Next: unit 3 · ${course.units[2].title}`);
  });

  it('offers to continue a lesson from where the student stopped, or start it again', () => {
    act(() => {
      useLearnStore.getState().setPlace(current.id, 3, 'The key identities');
    });
    const r = render();
    textHas(r, `CONTINUE · LESSON 2 OF ${unit2.lessons.length}`);
    textHas(r, 'You stopped at The key identities');
    press(r, label(`Continue from here: ${current.title}`));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/lesson', params: { id: current.id, resume: '1' } });
    press(r, label('Start from the beginning'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/lesson', params: { id: current.id } });
    expect(useLearnStore.getState().places[current.id]).toBeUndefined();
  });

  it('puts an optional Refresh stop beside a finished lesson with flashcards due, and none where nothing is due', () => {
    const finished = unit2.lessons[0];
    mockDueByLesson = { [finished.id]: 4 };
    const r = render();
    press(r, label(`Refresh ${finished.title}: 4 flashcards, about 2 minutes. Optional.`));
    expect(mockPush).toHaveBeenCalledWith('/revise');
    textHas(r, '4 cards · 2 min');
    expect(r.root.findAll(label('Refresh ')).filter((n) => typeof n.props.onPress === 'function')).toHaveLength(1);
  });
});
