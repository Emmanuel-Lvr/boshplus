import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ProfileScreen from '@/app/(tabs)/profile';
import { subjectArt } from '@/academic/subject-art';
import { getActiveCourse } from '@/content';
import { xpAtLevel } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useUserStore } from '@/store/user';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockPush }), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ children }: { children?: unknown }) => <>{children as never}</> }));
jest.mock('@/components/profile/AvatarPicker', () => ({ AvatarPicker: ({ visible }: { visible: boolean }) => (visible ? <>{'PICKER OPEN' as never}</> : null) }));
jest.mock('@/community/activity', () => ({ useActivity: () => ({ total: 0 }) }));
jest.mock('@/premium/store', () => ({ usePremium: () => false }));

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = () => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<ProfileScreen />);
  });
  mounted.push(r);
  return r;
};
const press = (r: ReactTestRenderer, label: string) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];
  if (!found) throw new Error(`nothing called ${label}`);
  act(() => {
    found.props.onPress();
  });
};

beforeEach(() => {
  mockPush.mockClear();
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'], examDate: '2027-06-01' } });
  useUserStore.setState({ name: 'Ada', totalXp: xpAtLevel(7) + 40, longestStreak: 19, lessonsDone: ['x1', 'x2'], pathStats: { GCE_AL: { answered: 32, correct: 12 } }, daily: {}, scores: {} });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('Profile', () => {
  it('shows the player card: level, rank, exam and the way to the next level', () => {
    const text = textOf(render().root);
    for (const x of ['PLAYER CARD', 'LEVEL 7', 'Ada', 'Scholar rank', 'June 2027', 'Free plan', '40 / 400 XP', '360 XP to Level 8']) expect(text).toContain(x);
    expect(text).not.toContain('Rank ladder');
  });

  it('turns over to the lifetime numbers and the rank ladder, and back again', () => {
    const r = render();
    press(r, 'Tap to turn it over');
    const text = textOf(r.root);
    for (const x of ['Ada · All time', '19 days', 'Total XP', 'Rookie', 'Learner', 'Scholar', 'Knight', '+3 more']) expect(text).toContain(x);
    expect(text).toContain('Knight comes at level 8: 360 XP to go.');
    press(r, 'Tap to turn it back');
    expect(textOf(r.root)).toContain('Scholar rank');
  });

  it('keeps the top rank in view and promises nothing above it', () => {
    useUserStore.setState({ totalXp: xpAtLevel(25) });
    const r = render();
    press(r, 'Tap to turn it over');
    const text = textOf(r.root);
    expect(text).toContain('Legend');
    expect(text).not.toMatch(/\+\d+ more/);
    expect(text).toContain('You hold the top rank');
  });

  it('still opens the picture picker, Premium and study time from where they are drawn', () => {
    const r = render();
    press(r, 'Change your picture');
    expect(textOf(r.root)).toContain('PICKER OPEN');
    press(r, 'Free plan');
    expect(mockPush).toHaveBeenLastCalledWith('/premium');
    const studied = r.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).endsWith('Studied'))[0];
    act(() => studied.props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith('/study-time');
  });

  it('draws the subject’s picture inside its mastery ring', () => {
    const lesson = getActiveCourse('GCE_AL', ['al-math'])!.units[0].lessons[0].id;
    useUserStore.setState({ lessonsDone: [lesson], scores: { [`lesson:${lesson}`]: { correct: 4, total: 5 } } });
    const r = render();
    const tile = r.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('Mathematics'))[0];
    expect(tile).toBeDefined();
    expect(tile.findAll((n) => n.props.source !== undefined && n.props.source === subjectArt('al-math')).length).toBeGreaterThan(0);
  });

  it('shows the next badge and how far along it is, or the one tapped', () => {
    const r = render();
    expect(textOf(r.root)).toContain('Next: 100 Solved');
    expect(textOf(r.root)).toContain('32 / 100');
    press(r, '7-Day Streak. Earned');
    expect(textOf(r.root)).toContain('For studying 7 days in a row.');
  });
});
