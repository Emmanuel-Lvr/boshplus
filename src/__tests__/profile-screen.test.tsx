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

describe('the Profile identity card', () => {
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

  it('lets the student change their picture from the pencil on the card', () => {
    const r = render();
    press(r, (n) => n.props.accessibilityLabel === 'Change your picture');
    expect(textOf(r.root)).toContain('PICKER');
    press(r, (n) => textOf(n) === 'PICKER');
    expect(useUserStore.getState().avatar).toBe('scientist');
  });
});
