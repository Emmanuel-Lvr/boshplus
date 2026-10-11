import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import CodeChallengeRoute from '@/app/study-tools/code-challenge';
import CodeChallengesScreen from '@/app/study-tools/code-challenges';
import CodePlaygroundHome from '@/app/study-tools/code';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { CHALLENGES, getChallenge } from '@/studytools/code/challenges';
import type { RunResult } from '@/studytools/code/runner';
import { useCodeStore } from '@/studytools/code/store';
import { useLabStore } from '@/studytools/game/store';
import { useUserStore } from '@/store/user';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
const mockOpenTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (text: string) => mockOpenTutor(text) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/hooks/use-keyboard-height', () => ({ useKeyboardHeight: () => 0 }));

// The runtime is replaced by a scripted one: it prints what the test below says the student's code prints.
let mockRun: (job: { code: string; stdin: string }) => Promise<RunResult>;
jest.mock('@/components/code/useCodeRunner', () => ({
  useCodeRunner: () => ({ host: null, status: 'ready', message: '', version: '3.11.3', run: (job: { code: string; stdin: string }) => mockRun(job), stop: jest.fn() }),
}));
jest.mock('@/components/code/CodeSandbox', () => ({ __esModule: true, default: () => null }));

const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(element);
  });
  mounted.push(renderer);
  return renderer;
};
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const byLabel = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function'))[0];
const pressLabel = (r: ReactTestRenderer, startsWith: string) => {
  const node = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(startsWith) && typeof n.props.onPress === 'function')[0];
  if (!node) throw new Error(`nothing labelled "${startsWith}"`);
  act(() => {
    node.props.onPress();
  });
};
const pressText = async (r: ReactTestRenderer, text: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text)).slice(-1)[0];
  if (!node) throw new Error(`nothing says "${text}"`);
  await act(async () => {
    node.props.onPress();
    await new Promise((res) => setTimeout(res, 0));
  });
};
const printing = (answers: Record<string, string>) => async (job: { code: string; stdin: string }): Promise<RunResult> => {
  // The test's expression is the last line of the program: find which answer it wants.
  const last = job.code.trim().split('\n').slice(-1)[0];
  const key = Object.keys(answers).find((k) => last.includes(k));
  return { ok: true, lines: key ? [{ stream: 'out', text: answers[key] }] : [], ms: 3 };
};

let iconWarnings: string[] = [];
beforeEach(() => {
  iconWarnings = [];
  jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('[Icon] Unknown')) iconWarnings.push(String(args[0]));
  });
  mockParams = {};
  mockRun = async () => ({ ok: true, lines: [], ms: 1 });
  useChallengeStore.getState().reset();
  useCodeStore.getState().reset();
  useCodeStore.setState({ pythonNoticeSeen: true });
  useLabStore.getState().reset();
});
afterEach(() => {
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  [mockPush, mockReplace, mockOpenTutor].forEach((m) => m.mockClear());
  jest.restoreAllMocks();
});

describe('the challenge list', () => {
  it('shows progress, the three levels and a row for each challenge', () => {
    const text = screenText(render(<CodeChallengesScreen />));
    expect(text).toContain('0 of ' + CHALLENGES.length + ' solved');
    for (const level of ['Level 1 · Starter', 'Level 2 · Getting there', 'Level 3 · Stretch']) expect(text).toContain(level);
    expect(text).toContain('Double it');
    expect(text).toContain('Fizz Buzz');
  });

  it('marks what is solved, filters by language and opens a challenge', () => {
    useChallengeStore.getState().recordSolved('py-double');
    const r = render(<CodeChallengesScreen />);
    expect(screenText(r)).toContain(`1 of ${CHALLENGES.length} solved`);
    expect(r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel === 'Double it, Python, solved').length).toBeGreaterThan(0);

    const chip = r.root.findAll((n) => n.props.accessibilityLabel === 'JavaScript' && typeof n.props.onPress === 'function')[0];
    act(() => {
      chip.props.onPress();
    });
    expect(screenText(r)).not.toContain('Is it a palindrome?');
    expect(screenText(r)).toContain('Fizz Buzz');

    pressLabel(r, 'Fizz Buzz');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-challenge', params: { id: 'js-fizzbuzz' } });
  });
});

describe('the home card', () => {
  it('shows how many are solved and opens the list', () => {
    useChallengeStore.getState().recordSolved('py-double');
    const r = render(<CodePlaygroundHome />);
    expect(screenText(r)).toContain('Coding challenges');
    expect(screenText(r)).toContain(`1/${CHALLENGES.length}`);
    pressLabel(r, 'Coding challenges');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/code-challenges');
  });
});

describe('a challenge', () => {
  const open = (id: string) => {
    mockParams = { id };
    return render(<CodeChallengeRoute />);
  };

  it('shows the task, examples and the starter, and says when the challenge is gone', () => {
    const text = screenText(open('py-even'));
    expect(text).toContain('Even or odd');
    expect(text).toContain('Level 1 · Starter');
    expect(text).toContain('is_even(4)  →  True');
    expect(text).toContain('Check my code');
    expect(screenText(render((() => { mockParams = { id: 'nope' }; return <CodeChallengeRoute />; })()))).toContain('Challenge not found');
  });

  it('keeps the hint behind a tap', () => {
    const r = open('py-even');
    expect(screenText(r)).not.toContain('remainder operator');
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Need a hint?')).slice(-1)[0].props.onPress();
    });
    expect(screenText(r)).toContain('remainder operator');
  });

  it('solves it when every test passes, pays XP once, and offers the next challenge', async () => {
    const xp = useUserStore.getState().totalXp;
    mockRun = printing({ 'is_even(4)': 'True', 'is_even(7)': 'False', 'is_even(0)': 'True' });
    const r = open('py-even');
    await pressText(r, 'Check my code');
    const text = screenText(r);
    expect(text).toContain('Solved!');
    expect(text).toContain('All 3 tests passed');
    expect(text).toContain('+10 XP');
    expect(text).toContain('Next:');
    expect(useChallengeStore.getState().solved['py-even']).toBeDefined();
    expect(useUserStore.getState().totalXp).toBe(xp + 10);

    // Checking again does not pay again.
    await pressText(r, 'Check my code');
    expect(useUserStore.getState().totalXp).toBe(xp + 10);
  });

  it('shows what failed, counts the miss, and keeps the answer hidden until a few tries', async () => {
    mockRun = printing({ 'is_even(4)': 'True', 'is_even(7)': 'True', 'is_even(0)': 'True' });
    const r = open('py-even');
    await pressText(r, 'Check my code');
    const text = screenText(r);
    expect(text).toContain('2 of 3 tests passed');
    expect(text).toContain('is_even(7)');
    expect(text).toContain('Expected False, but your code printed True');
    expect(text).not.toContain('Show a worked answer');
    expect(useChallengeStore.getState().misses['py-even']).toBe(1);
    expect(useChallengeStore.getState().solved['py-even']).toBeUndefined();

    await pressText(r, 'Check my code');
    await pressText(r, 'Check my code');
    expect(screenText(r)).toContain('Show a worked answer');
    await pressText(r, 'Show a worked answer');
    expect(screenText(r)).toContain(getChallenge('py-even')!.solution.trim().split('\n')[0]);
  });

  it('forgets the result as soon as the code is changed, and saves the draft', async () => {
    mockRun = printing({ 'is_even(4)': 'False' });
    const r = open('py-even');
    await pressText(r, 'Check my code');
    expect(screenText(r)).toContain('tests passed');
    act(() => {
      byLabel(r, 'Code editor, Even or odd').props.onChangeText('def is_even(n):\n    return n % 2 == 0\n');
    });
    expect(screenText(r)).not.toContain('tests passed');
    // Leaving the screen saves what was typed.
    act(() => r.unmount());
    mounted.pop();
    expect(useChallengeStore.getState().drafts['py-even']).toContain('n % 2 == 0');
  });

  it('opens the editor on a saved draft', () => {
    useChallengeStore.getState().setDraft('py-double', 'def double(n):\n    return n + n\n');
    const r = open('py-double');
    expect(textOf(byLabel(r, 'Code editor, Double it'))).toContain('n + n');
  });

  it('asks Ollie with the task, the code and what failed', async () => {
    mockRun = printing({ 'is_even(4)': 'True', 'is_even(7)': 'True', 'is_even(0)': 'True' });
    const r = open('py-even');
    await pressText(r, 'Check my code');
    pressLabel(r, 'Ask Ollie');
    const prompt = mockOpenTutor.mock.calls[0][0] as string;
    expect(prompt).toContain('is_even(n)');
    expect(prompt).toContain('is_even(7)');
    expect(prompt).toContain('without writing the whole answer');
  });

  it('goes back to the starter after asking', () => {
    useChallengeStore.getState().setDraft('py-double', 'def double(n):\n    return 99\n');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = open('py-double');
    pressLabel(r, 'Start again');
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => {
      buttons.find((b) => b.text === 'Start again')?.onPress?.();
    });
    expect(useChallengeStore.getState().drafts['py-double']).toBeUndefined();
  });
});
