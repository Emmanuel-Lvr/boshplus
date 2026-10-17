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
const tile = (label: string) => (n: ReactTestInstance) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label);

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
  it('opens with who the student is: name, level, rank, XP and the way to the next level', () => {
    const text = textOf(render().root);
    expect(text).toContain('Ada');
    expect(text).toMatch(/Level 4 · Learner · 680 XP/);
    expect(text).toContain('230 / 250 XP');
    expect(text).toContain('20 XP to Level 5');
    expect(text).toContain('GCE Advanced Level');
  });

  it('shows the four numbers', () => {
    const text = textOf(render().root);
    for (const label of ['Questions', 'Lessons Done', 'Best Streak', 'Accuracy']) expect(text).toContain(label);
  });

  it('is much shorter than before: no streak line, no "Generate AI Study Plan" button, no big link cards', () => {
    const text = textOf(render().root);
    expect(text).not.toContain('Generate AI Study Plan');
    expect(text).not.toContain('Study Streak');
    expect(text).not.toContain('Weekly Study Activity');
    expect(text).not.toContain('Student forum and weekly league');
  });

  it('has the shortcuts, each opening its screen', () => {
    const r = render();
    const cases: [string, string][] = [
      ['Academic profile', '/academic-profile'],
      ['Study time', '/study-time'],
      ['Community', '/community'],
      ['Study Tools', '/study-tools'],
      ['Settings', '/settings'],
    ];
    for (const [label, path] of cases) {
      mockPush.mockClear();
      press(r, tile(label));
      expect(mockPush).toHaveBeenCalledWith(path);
    }
  });

  it('points Study plan at the plan once an exam date is set, and at the exam date until then', () => {
    const r = render();
    expect(textOf(r.root)).toContain('Set your exam date');
    press(r, tile('Study plan'));
    expect(mockPush).toHaveBeenLastCalledWith('/academic-profile');
    act(() => {
      useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: addDays(dayKey(), 40) });
    });
    expect(textOf(r.root)).toContain('40 days to your exam');
    press(r, tile('Study plan'));
    expect(mockPush).toHaveBeenLastCalledWith('/study-plan');
  });

  it('says how long the student studied this week', () => {
    useStudyLog.getState().setMinutes(dayKey(), 85);
    expect(textOf(render().root)).toContain('1h 25m this week');
  });

  it('shows a badge on Community when there are new replies', () => {
    mockNews = { total: 3, items: [] };
    const r = render();
    expect(textOf(r.root)).toContain('3 new');
    expect(r.root.findAll(tile('Community. 3 new replies'))).not.toHaveLength(0);
  });

  it('opens the Premium page from the plan pill', () => {
    const r = render();
    press(r, (n) => textOf(n).includes('Free Plan'));
    expect(mockPush).toHaveBeenCalledWith('/premium');
  });

  it('lets the student change their picture', () => {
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

  it('shows the badges, earned ones first', () => {
    const text = textOf(render().root);
    expect(text).toContain('Badges');
    expect(text).toContain('First Lesson');
  });

  it('is written in French where it has words of its own', () => {
    useSettingsStore.setState({ language: 'fr' });
    const text = textOf(render().root);
    expect(text).toContain('Profil scolaire');
    expect(text).toContain('Communauté');
    expect(text).toContain("Temps d'étude");
  });
});
