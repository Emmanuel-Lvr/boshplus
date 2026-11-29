import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import LearnScreen from '@/app/(tabs)/learn';
import { LessonDownload } from '@/components/lesson/LessonDownload';
import { getActiveCourse } from '@/content';
import { LessonsError } from '@/lessons/api';
import { publishToCourses, useDownloadsStore } from '@/lessons/downloads';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const mockEnsure = jest.fn<(id: string) => Promise<unknown>>();
jest.mock('@/lessons/downloads', () => ({ ...(jest.requireActual('@/lessons/downloads') as object), ensureLesson: (id: string) => mockEnsure(id), syncLessons: async () => undefined }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({}), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ header, children, overlay }: Record<string, unknown>) => <View>{[header as never, children as never, overlay as never]}</View> };
});

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = (el: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
};

const course = getActiveCourse('GCE_AL', ['al-math'])!;
const unit1 = course.units[0];

beforeEach(() => {
  wipeLocalAccountData();
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
  useUserStore.setState({ lessonsDone: [] });
  useDownloadsStore.setState({
    path: 'GCE_AL',
    index: [{ id: 'gen-al-math-proof', courseId: course.id, subjectId: 'al-math', path: 'GCE_AL', unitId: unit1.id, unitTitle: unit1.title, order: 1, title: 'Proof by induction', minutes: 11, xp: 20, lang: 'en', version: 1, bytes: 5000, pictures: 0 }],
    courses: [],
    saved: {},
    seen: [],
  });
  publishToCourses();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  useDownloadsStore.setState({ index: [], seen: [] });
  publishToCourses();
});

describe('lessons approved after the app was built', () => {
  it('appear in their unit with a card and a NEW tag, which closing the card clears', () => {
    const r = render(<LearnScreen />);
    const before = textOf(r.root);
    expect(before).toContain('1 new lesson in this unit');
    expect(before).toContain('Proof by induction');
    expect(before).toContain('New');
    const close = r.root.find((n) => n.props.accessibilityLabel === 'Close' && typeof n.props.onPress === 'function');
    act(() => {
      close.props.onPress();
    });
    expect(useDownloadsStore.getState().seen).toEqual(['gen-al-math-proof']);
    const after = textOf(r.root);
    expect(after).not.toContain('1 new lesson in this unit');
    expect(after).toContain('Proof by induction');
  });

  it('explain that one connection is needed when a lesson is not on the phone and there is none', async () => {
    mockEnsure.mockRejectedValue(new LessonsError('offline', 'No connection.'));
    const r = render(<LessonDownload id="gen-al-math-proof" title="Proof by induction" crumb="Mathematics" />);
    await act(async () => undefined);
    const all = textOf(r.root);
    expect(all).toContain("This lesson isn’t on your phone yet");
    expect(all).toContain('“Proof by induction” is new.');
    mockEnsure.mockRejectedValue(new LessonsError('not_found', 'Gone.'));
    const retry = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Try again'))[0];
    await act(async () => retry.props.onPress());
    expect(textOf(r.root)).toContain('This lesson is not available any more.');
  });
});

