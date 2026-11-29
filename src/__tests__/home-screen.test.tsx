import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import HomeScreen from '@/app/(tabs)/index';
import { nextItem } from '@/lib/exam-plan';
import { planItemLabel } from '@/lib/plan-labels';
import { dayKey } from '@/lib/progress';
import { planItemHref, useExamPlan } from '@/lib/useExamPlan';
import { translate } from '@/i18n';
import { useAcademicStore } from '@/store/academic';
import { useMistakesStore } from '@/store/mistakes';
import { useRevisionStore } from '@/store/revision';
import { useSettingsStore } from '@/store/settings';
import { useStudyLog } from '@/store/studyLog';
import { wipeLocalAccountData } from '@/sync/documents';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }), useFocusEffect: () => undefined }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/layout/NotificationBell', () => ({ NotificationBell: () => null }));
jest.mock('@/notifications/unread', () => ({ useUnreadCount: () => 0 }));
jest.mock('@/components/tutor/FloatingMrOli', () => ({ FloatingMrOli: () => null, MR_OLI_CLEARANCE: 0 }));
jest.mock('@/components/layout/Screen', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Screen: ({ header, children, overlay }: { header?: unknown; children?: unknown; overlay?: unknown }) => <><View>{header as never}</View><View>{children as never}</View><View>{overlay as never}</View></> };
});

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(element);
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
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dayKey(d);
};

beforeEach(() => {
  mockPush.mockClear();
  mockNavigate.mockClear();
  wipeLocalAccountData();
  useStudyLog.getState().reset();
  useRevisionStore.getState().reset();
  useMistakesStore.setState({ items: {} });
  useSettingsStore.setState({ language: 'en' });
  useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'] });
});
afterEach(() => {
  mounted.splice(0).forEach((r) =>
    act(() => {
      r.unmount();
    }),
  );
});

describe('Home, the playful parts', () => {
  it('shows the week with the pace that reaches the weekly goal', () => {
    const text = textOf(render(<HomeScreen />).root);
    expect(text).toContain('This Week');
    // On a Sunday (the last day of the week) it says "today" instead of "a day … by Sunday".
    expect(text).toMatch(/About \d+ min (a day reaches your goal by Sunday|today reaches your goal)\./);
  });

  it('puts the reward in the Up next button, and keeps the streak quest out of the quests', () => {
    const text = textOf(render(<HomeScreen />).root);
    expect(text).toMatch(/Start lesson \(\+\d+ XP\)/);
    expect(text).not.toContain('Keep your streak');
    expect(text).not.toContain('Protect');
  });

  it('makes the minutes of study a quest with a real target, not a made-up number', () => {
    const text = textOf(render(<HomeScreen />).root);
    const m = text.match(/Study (\d+) minutes/);
    expect(m).not.toBeNull();
    expect(text).toContain(`0 / ${m![1]}`);
  });

  it('offers no review or mistakes tile when no cards are due and there are no mistakes', () => {
    const text = textOf(render(<HomeScreen />).root);
    expect(text).not.toContain('Review cards');
    expect(text).not.toContain('Fix mistakes');
  });

  it('opens the Daily Trial and Professor Ollie from their buttons', () => {
    const r = render(<HomeScreen />);
    press(r, (n) => n.props.accessibilityRole === 'button' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Daily Trial'));
    expect(mockPush).toHaveBeenCalledWith('/study-tools/trial');
    press(r, (n) => n.props.accessibilityLabel === 'Ask Professor Ollie');
    expect(mockPush).toHaveBeenCalledWith('/tutor');
  });

  it('shows the League row only for a student who joined it', () => {
    expect(textOf(render(<HomeScreen />).root)).not.toContain('League');
  });

  it('asks for no rating on an ordinary day', () => {
    expect(textOf(render(<HomeScreen />).root)).not.toContain('Enjoying BoshPlus');
  });
});

describe('Home', () => {
  it('leads with one next step: a new student starts the first lesson', () => {
    const r = render(<HomeScreen />);
    const text = textOf(r.root);
    expect(text).toContain('Up next');
    expect(text).toContain('Start lesson');
    press(r, (n) => n.props.accessibilityRole === 'button' && textOf(n).includes('Start lesson'));
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/lesson' }));
  });

  it("shows Today’s Quests and starts one from its row", () => {
    const r = render(<HomeScreen />);
    const text = textOf(r.root);
    expect(text).toContain("Today’s Quests");
    expect(text).toContain('0 of 3 done');
    press(r, (n) => /^Answer \d+ questions/.test(n.props.accessibilityLabel ?? ''));
    expect(mockPush).toHaveBeenCalledWith('/quiz');
  });

  it('greets the student by name, shows the streak once, and opens the profile from the picture and the level', () => {
    const r = render(<HomeScreen />);
    const text = textOf(r.root);
    expect(text).toMatch(/Good (morning|afternoon|evening),/);
    expect(text).toContain('Level 1');
    const streaks = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.includes('-day streak') && typeof n.props.onPress === 'function');
    expect(new Set(streaks.map((n) => n.props.accessibilityLabel)).size).toBe(1);
    press(r, (n) => n.props.accessibilityLabel === 'Your profile');
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/profile');
    mockNavigate.mockClear();
    press(r, (n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Level 1.'));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/profile');
  });

  it("follows today’s study plan when the student has an exam date, and counts down to the exam", () => {
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: inDays(70) });
    let plan: ReturnType<typeof useExamPlan> = null;
    function P() {
      plan = useExamPlan();
      return null;
    }
    render(<P />);
    const next = nextItem((plan as ReturnType<typeof useExamPlan>)!.today)!;
    const label = planItemLabel(next, (k, v) => translate('en', k, v));
    const r = render(<HomeScreen />);
    const text = textOf(r.root);
    expect(text).toContain('70 days');
    expect(text).toContain('to GCE A/L');
    expect(text).toContain(label);
    press(r, (n) => n.props.accessibilityLabel === '70 days to your GCE A/L exam. Open your study plan');
    expect(mockPush).toHaveBeenCalledWith('/study-plan');
    press(r, (n) => n.props.accessibilityRole === 'button' && /^Start/.test(n.props.accessibilityLabel ?? '') && !(n.props.accessibilityLabel as string).includes('Start lesson'));
    expect(mockPush).toHaveBeenCalledWith(planItemHref(next));
  });

  it('is all in French when the app is in French (lesson titles and subject names stay as they are)', () => {
    useSettingsStore.setState({ language: 'fr' });
    useAcademicStore.getState().commit({ path: 'GCE_AL', subjects: ['al-math'], examDate: inDays(30) });
    const text = textOf(render(<HomeScreen />).root);
    for (const french of ['30 jours', 'avant GCE A/L', 'À suivre', 'Quêtes du jour', 'Termine une leçon', 'Niveau 1', 'Ta première leçon', 'Épreuve du jour', 'Tes matières', 'Cette semaine']) expect(text).toContain(french);
    for (const english of ['Good morning', 'Good afternoon', 'Good evening', 'days to your', 'Up next', 'Start', 'Finish a lesson', 'Mixed practice', 'Mixed Practice', 'Any lesson', "Ollie’s tip", 'Level', 'today', 'Welcome', 'Answer', 'Quick Wins', 'This Week']) {
      expect({ english, found: text.includes(english) }).toEqual({ english, found: false });
    }
  });
});
