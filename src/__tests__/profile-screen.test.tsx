import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ProfileScreen from '@/app/(tabs)/profile';
import { addDays, dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { useUserStore } from '@/store/user';
import { wipeLocalAccountData } from '@/sync/documents';

const mockPush = jest.fn();
let mockNews = { total: 0, items: [] as unknown[] };

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/community/activity', () => ({ ...jest.requireActual<typeof import('@/community/activity')>('@/community/activity'), useActivity: () => mockNews }));
jest.mock('@/components/layout/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ children }: { children?: unknown }) => <View>{children as never}</View> };
});
jest.mock('@/components/profile/AvatarPicker', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { AvatarPicker: ({ visible, onPick }: { visible: boolean; onPick: (id: string) => void }) => (visible ? <Text onPress={() => onPick('scientist')}>PICKER</Text> : null) };
});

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
const press = (r: ReactTestRenderer, match: (n: ReactTestInstance) => boolean) => {
  const found = r.root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
  if (!found) throw new Error('nothing to press');
  act(() => {
    found.props.onPress();
  });
};
const row = (label: string) => (n: ReactTestInstance) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label) && typeof n.props.onPress === 'function';

beforeEach(() => {
  mockPush.mockClear();
  mockNews = { total: 0, items: [] };
  wipeLocalAccountData();
  useStudyLog.getState().reset();
  useSettingsStore.setState({ language: 'en' });
  useUserStore.setState({ name: 'Ada', totalXp: 680, streak: 3, longestStreak: 5, lastActive: dayKey(), avatar: null });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('the Profile page', () => {
  it('opens with an identity card: name, rank and path, the level ring and three facts', () => {
    const r = render();
    const text = textOf(r.root);
    expect(text).toContain('Ada');
    expect(text).toContain('Learner · GCE Advanced Level');
    expect(text).toContain('3-day streak');
    expect(text).toContain('680 XP · 20 to Level 5');
    expect(text).toContain('0m studied this week');
    const ring = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Level 4,'));
    expect(ring.length).toBeGreaterThan(0);
  });

  it('says there is no streak yet when there is none, and shows time studied this week', () => {
    useUserStore.setState({ streak: 0, longestStreak: 0, lastActive: null });
    useStudyLog.getState().setMinutes(dayKey(), 85);
    const text = textOf(render().root);
    expect(text).toContain('No streak yet');
    expect(text).toContain('1h 25m studied this week');
  });

  it('shows the badges in a row, earned ones with their name and the others with their progress', () => {
    const text = textOf(render().root);
    for (const label of ['7-Day Streak', '100 Solved', 'First Lesson', 'Quiz Master']) expect(text).toContain(label);
    expect(text).toContain('0/100');
  });

  it('shows the four numbers as big cards', () => {
    const text = textOf(render().root);
    for (const label of ['Questions', 'Lessons Done', 'Best Streak', 'Accuracy']) expect(text).toContain(label);
  });

  it('has none of what was taken out: no streak line, no "Generate AI Study Plan", no weekly chart, no tall link cards', () => {
    const text = textOf(render().root);
    for (const gone of ['Generate AI Study Plan', 'Study Streak', 'Weekly Study Activity', 'Student forum and weekly league', 'Calculator, Periodic Table']) expect(text).not.toContain(gone);
  });

  it('lists the places to go, each opening its screen', () => {
    const r = render();
    const cases: [string, string][] = [
      ['Academic profile', '/academic-profile'],
      ['Study time', '/study-time'],
      ['Community', '/community'],
      ['Study Tools', '/study-tools'],
      ['Premium', '/premium'],
      ['Settings', '/settings'],
    ];
    for (const [label, path] of cases) {
      mockPush.mockClear();
      press(r, row(label));
      expect(mockPush).toHaveBeenCalledWith(path);
    }
  });

  it('points Study plan at the plan once an exam date is set, and at the exam date until then', () => {
    const r = render();
    expect(textOf(r.root)).toContain('Set your exam date');
    press(r, row('Study plan'));
    expect(mockPush).toHaveBeenLastCalledWith('/academic-profile');
    act(() => {
      useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: addDays(dayKey(), 40) });
    });
    expect(textOf(r.root)).toContain('40 days to your exam');
    press(r, row('Study plan'));
    expect(mockPush).toHaveBeenLastCalledWith('/study-plan');
  });

  it('shows a badge on Community when there are new replies', () => {
    mockNews = { total: 3, items: [] };
    expect(textOf(render().root)).toContain('3 new');
  });

  it('lets the student change their picture from the pencil on the card', () => {
    const r = render();
    press(r, (n) => n.props.accessibilityLabel === 'Change your picture');
    expect(textOf(r.root)).toContain('PICKER');
    press(r, (n) => textOf(n) === 'PICKER');
    expect(useUserStore.getState().avatar).toBe('scientist');
  });

  it('asks for a first quiz when there are no subject scores yet, and goes to the papers', () => {
    const r = render();
    expect(textOf(r.root)).toContain('your subjects will show up here');
    press(r, (n) => textOf(n).trim() === 'Start');
    expect(mockPush).toHaveBeenCalledWith('/past-questions');
  });

  it('is written in French where it has words of its own', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render().root);
    expect(text).toContain('Profil scolaire');
    expect(text).toContain('Communauté');
    expect(text).toContain("Temps d'étude");
    expect(text).toContain('étudiées cette semaine');
  });
});
