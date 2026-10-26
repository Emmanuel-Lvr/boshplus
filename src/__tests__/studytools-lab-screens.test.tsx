import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import StudyToolsHome from '@/app/study-tools/index';
import LabScreen from '@/app/study-tools/lab';
import TrialScreen from '@/app/study-tools/trial';
import { LabToastHost } from '@/components/studytools/lab';
import { dayKey } from '@/lib/progress';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { questsFor, trialXp, TRIAL_LENGTH } from '@/studytools/game/lab';
import { useLabStore } from '@/studytools/game/store';
import { buildTrial, dailySeed } from '@/studytools/game/trial';
import { useStudyToolsStore } from '@/studytools/store';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
jest.mock('@/hooks/use-listen', () => ({ useListen: () => ({ state: 'idle', toggle: jest.fn(), stop: jest.fn() }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(element);
  });
  mounted.push(renderer);
  return renderer;
};
const run = (action: () => unknown) =>
  act(() => {
    action();
  });

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const byLabel = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = (r: ReactTestRenderer, label: string) => {
  const node = byLabel(r, label);
  if (!node) throw new Error(`nothing labelled "${label}"`);
  run(() => node.props.onPress());
};
const pressText = (r: ReactTestRenderer, text: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0];
  if (!node) throw new Error(`no pressable with text "${text}"`);
  run(() => node.props.onPress());
};

let iconWarnings: string[] = [];
let warn: ReturnType<typeof jest.spyOn>;

beforeEach(() => {
  iconWarnings = [];
  warn = jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('[Icon] Unknown')) iconWarnings.push(String(args[0]));
  });
  useStudyToolsStore.getState().reset();
  useLabStore.getState().reset();
  useUserStore.setState({ totalXp: 0, xpLedger: {}, streak: 0, longestStreak: 0, lastActive: null, daily: {}, lastReward: null });
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
});
afterEach(() => {
  warn.mockRestore();
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  mockPush.mockClear();
  mockReplace.mockClear();
  mockBack.mockClear();
});

const answer = (r: ReactTestRenderer, q: { options: string[] }, index: number) => press(r, `Answer ${String.fromCharCode(65 + index)}: ${q.options[index]}`);

/** Plays today's trial, choosing for each question with `pick`. */
function playTrial(r: ReactTestRenderer, pick: (q: ReturnType<typeof buildTrial>[number], i: number) => number) {
  const questions = buildTrial(dailySeed(dayKey()));
  questions.forEach((q, i) => {
    answer(r, q, pick(q, i));
    pressText(r, i === questions.length - 1 ? 'See results' : 'Next question');
  });
  return questions;
}

describe('the toolbox home with the Lab', () => {
  it('shows the rank, the Daily Trial and today\'s three quests', () => {
    const r = render(<StudyToolsHome />);
    const text = screenText(r);
    expect(text).toContain('Lab Rookie');
    expect(text).toContain('Daily Trial');
    expect(text).toContain('Today\'s quests · 0/3');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Chest: finish all 3 quests to open it').length).toBeGreaterThan(0);
    questsFor(dayKey()).forEach((q) => expect(text).toContain(q.short));
  });

  it('starts the trial and opens the Lab progress screen', () => {
    const r = render(<StudyToolsHome />);
    pressText(r, 'Play');
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools/trial');
    press(r, 'See all your progress');
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools/lab');
  });

  it('marks tools that have not been opened, and stops once they are', () => {
    const r = render(<StudyToolsHome />);
    expect(screenText(r)).toContain('NEW');
    run(() => TOOL_IDS.forEach((id) => useLabStore.getState().openTool(id)));
    const card = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Scientific Calculator.'))[0];
    expect(card.props.accessibilityLabel).not.toContain('Not opened yet');
  });

  it('hides the game while searching, so the results are the only thing there', () => {
    const r = render(<StudyToolsHome />);
    run(() => (r.root.findAll((n) => n.props.accessibilityLabel === 'Search tools' && typeof n.props.onChangeText === 'function')[0].props.onChangeText('molar')));
    expect(screenText(r)).not.toContain('Today\'s quests');
  });
});
const TOOL_IDS = ['calculator', 'periodic-table', 'unit-converter', 'formulas', 'graph', 'chemistry'] as const;

describe('the Daily Trial', () => {
  it('pays XP, keeps the streak and ticks the trial quest on a clean sheet', () => {
    const r = render(<TrialScreen />);
    expect(screenText(r)).toContain('Daily Trial');
    playTrial(r, (q) => q.answer);

    const text = screenText(r);
    expect(text).toContain('Flawless!');
    expect(text).toContain(`${TRIAL_LENGTH} of ${TRIAL_LENGTH} right`);
    const user = useUserStore.getState();
    expect(user.totalXp).toBeGreaterThanOrEqual(trialXp(TRIAL_LENGTH));
    expect(user.streak).toBe(1);
    expect(user.lastReward?.source).toBe('trial');
    expect(user.lastReward?.answered).toBe(0);
    const lab = useLabStore.getState();
    expect(lab.day.trialDone).toBe(true);
    expect(lab.perfectTrials).toBe(1);
    expect(lab.badges['perfect-score']).toBeDefined();

    pressText(r, 'Collect XP');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/feedback', params: { to: '/study-tools' } });
  });

  it('shows the right answer and an explanation after a wrong pick, and counts it', () => {
    const r = render(<TrialScreen />);
    const [first] = buildTrial(dailySeed(dayKey()));
    const wrong = first.options.findIndex((_, i) => i !== first.answer);
    answer(r, first, wrong);
    const text = screenText(r);
    expect(text).toContain('Not quite');
    expect(text).toContain(first.explain);
    // Answers are locked once one is picked.
    const again = byLabel(r, `Answer A: ${first.options[0]}`);
    expect(again.props.disabled).toBe(true);
  });

  it('pays only the first trial of the day: the next round is practice', () => {
    const first = render(<TrialScreen />);
    playTrial(first, (q) => q.answer);
    const paid = useUserStore.getState().totalXp;

    pressText(first, 'Play another round');
    expect(screenText(first)).toContain('Practice Round');
    expect(screenText(first)).toContain('No XP, just practice');

    // A visit later the same day is practice from the start and never pays.
    const later = render(<TrialScreen />);
    expect(screenText(later)).toContain('Practice Round');
    expect(useUserStore.getState().totalXp).toBe(paid);
  });

  it('records a low score kindly and still counts the day', () => {
    const r = render(<TrialScreen />);
    playTrial(r, (q) => (q.answer === 0 ? 1 : 0));
    const text = screenText(r);
    expect(text).toContain('Good effort!');
    expect(text).toContain('0 of 5 right');
    expect(useUserStore.getState().streak).toBe(1);
    expect(useLabStore.getState().day.trialDone).toBe(true);
  });
});

describe('the Lab progress screen', () => {
  it('shows rank, quests, collections and every badge', () => {
    const text = screenText(render(<LabScreen />));
    expect(text).toContain('Lab Rookie');
    expect(text).toContain('Play the Daily Trial');
    expect(text).toContain('Elements found');
    expect(text).toContain('Formulas read');
    expect(text).toContain('First Spark');
    expect(text).toContain('Periodic Pro');
  });

  it('opens the chest only once every quest is done', () => {
    const r = render(<LabScreen />);
    expect(screenText(r)).toContain('Quest chest');
    run(() => {
      questsFor(dayKey()).forEach((q) => {
        if (q.id === 'trial') return;
        for (let i = 0; i < q.target; i += 1) useLabStore.getState().record(q.id as 'calc', `${q.id}-${i}`);
      });
      useLabStore.getState().finishTrial(3);
    });
    expect(screenText(r)).toContain('Your chest is ready!');
    const before = useUserStore.getState().totalXp;
    pressText(r, 'Open');
    expect(useUserStore.getState().totalXp).toBeGreaterThan(before);
    expect(screenText(r)).toContain('Chest opened');
  });
});

describe('the toast host', () => {
  it('shows what was just discovered and clears it when tapped', () => {
    const r = render(<LabToastHost />);
    expect(screenText(r)).toBe('');
    run(() => useLabStore.getState().record('element', 'e26', 26));
    expect(screenText(r)).toContain('Element found: Iron');
    const toast = r.root.findAll((n) => n.props.accessibilityRole === 'alert' && typeof n.props.onPress === 'function')[0];
    run(() => toast.props.onPress());
    expect(useLabStore.getState().celebrations).toHaveLength(0);
  });
});
