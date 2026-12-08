import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import ArrangeListScreen from '@/app/study-tools/code-arrange';
import ArrangePlayRoute from '@/app/study-tools/code-arrange-play';
import CodeChallengesScreen from '@/app/study-tools/code-challenges';
import PredictScreen from '@/app/study-tools/code-predict';
import { makePuzzle } from '@/studytools/code/arrange';
import { useChallengeStore } from '@/studytools/code/challengeStore';
import { getChallenge } from '@/studytools/code/challenges';
import { allQuestions } from '@/studytools/code/predict';
import type { RunResult } from '@/studytools/code/runner';
import { useCodeStore } from '@/studytools/code/store';
import { useLabStore } from '@/studytools/game/store';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));
jest.mock('@/hooks/use-keyboard-height', () => ({ useKeyboardHeight: () => 0 }));

let mockRun: (job: { code: string; stdin: string }) => Promise<RunResult>;
jest.mock('@/components/code/useCodeRunner', () => ({
  useCodeRunner: () => ({ host: null, status: 'ready', message: '', version: '3.11.3', run: (job: { code: string; stdin: string }) => mockRun(job), stop: jest.fn() }),
}));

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
const pressExact = (r: ReactTestRenderer, label: string) => {
  const node = r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  if (!node) throw new Error(`nothing labelled "${label}"`);
  act(() => {
    node.props.onPress();
  });
};
const pressStarts = (r: ReactTestRenderer, startsWith: string) => {
  const node = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(startsWith) && typeof n.props.onPress === 'function')[0];
  if (!node) throw new Error(`nothing labelled "${startsWith}"`);
  act(() => {
    node.props.onPress();
  });
};
/** Presses a button by the words on it, without waiting. */
const pressWords = (r: ReactTestRenderer, words: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(words)).slice(-1)[0];
  if (!node) throw new Error(`nothing says "${words}"`);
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

let iconWarnings: string[] = [];
beforeEach(() => {
  iconWarnings = [];
  jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('[Icon] Unknown')) iconWarnings.push(String(args[0]));
  });
  mockParams = {};
  // A runner that prints nothing useful: used when a test does not care.
  mockRun = async () => ({ ok: true, lines: [{ stream: 'out', text: 'None' }], ms: 1 });
  useChallengeStore.getState().reset();
  useCodeStore.getState().reset();
  useCodeStore.setState({ pythonNoticeSeen: true });
  useLabStore.getState().reset();
});
afterEach(() => {
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  [mockPush, mockReplace].forEach((m) => m.mockClear());
  jest.restoreAllMocks();
});

describe('the entry cards', () => {
  it('open the two reading modes from the challenges list', () => {
    const r = render(<CodeChallengesScreen />);
    pressStarts(r, 'Arrange the lines.');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/code-arrange');
    pressStarts(r, 'What does it print?');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/code-predict');
  });
});

describe('arrange the lines', () => {
  const open = (id: string) => {
    mockParams = { id };
    return render(<ArrangePlayRoute />);
  };
  /** Taps the pieces into the slots, in the given order of lines. */
  const placeAll = (r: ReactTestRenderer, texts: string[]) => texts.forEach((t) => pressExact(r, `Add: ${t.trim()}`));
  const lines = (id: string) => makePuzzle(getChallenge(id)!)!.lines.map((l) => l.text);

  it('lists the puzzles with their line counts and leaves SQL out', () => {
    const r = render(<ArrangeListScreen />);
    const text = screenText(r);
    expect(text).toContain('0/');
    expect(text).toContain('Add up to n');
    expect(text).not.toContain('Student and teacher');
    pressStarts(r, 'Add up to n, Python');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-arrange-play', params: { id: 'py-sum-to' } });
  });

  it('shows the task, one empty slot for each line and the lines to place, and keeps Check off until every slot is full', () => {
    const r = open('py-sum-to');
    const text = screenText(r);
    expect(text).toContain('The task');
    expect(text).toContain('0 of 5 placed');
    expect(text).toContain('The Lines');
    for (let i = 1; i <= 5; i += 1) expect(r.root.findAll((n) => n.props.accessibilityLabel?.startsWith(`Empty line ${i}`)).length).toBeGreaterThan(0);
    expect(r.root.findAll((n) => n.props.accessibilityState?.disabled === true && textOf(n).includes('Check the order')).length).toBeGreaterThan(0);
  });

  it('accepts the right order at once, pays once, and offers the next puzzle', () => {
    const r = open('py-sum-to');
    placeAll(r, lines('py-sum-to'));
    expect(screenText(r)).toContain('5 of 5 placed');
    pressWords(r, 'Check the order');
    const text = screenText(r);
    expect(text).toContain('In order!');
    expect(text).toContain('First time');
    expect(text).toContain('+5 XP');
    expect(text).toContain('Next puzzle');
    expect(useChallengeStore.getState().arranged['py-sum-to']).toBeDefined();
    expect(useLabStore.getState().day.xp).toBe(5);
  });

  it('answers a wrong order at once, with no waiting, marking the lines that are not where they belong', () => {
    const r = open('py-sum-to');
    const right = lines('py-sum-to');
    // The first two lines swapped.
    placeAll(r, [right[1], right[0], right[2], right[3], right[4]]);
    pressWords(r, 'Check the order');
    const text = screenText(r);
    expect(text).toContain('3 of 5 lines are in the right place');
    expect(text).not.toContain('Checking');
    expect(useChallengeStore.getState().arranged['py-sum-to']).toBeUndefined();
    expect(text).not.toContain('Show me the order');
  });

  it('lets one wrong line be taken back without moving the others, and put right', () => {
    const r = open('py-sum-to');
    const right = lines('py-sum-to');
    placeAll(r, [right[0], right[1], right[3], right[2], right[4]]);
    pressWords(r, 'Check the order');
    expect(screenText(r)).toContain('3 of 5 lines are in the right place');
    // Line 3 and 4 are swapped: take both back. Nothing else moves.
    pressStarts(r, 'Line 3:');
    pressStarts(r, 'Line 4:');
    expect(screenText(r)).toContain('3 of 5 placed');
    expect(r.root.findAll((n) => n.props.accessibilityLabel?.startsWith('Line 5:')).length).toBeGreaterThan(0);
    placeAll(r, [right[2], right[3]]);
    pressWords(r, 'Check the order');
    expect(screenText(r)).toContain('In order!');
    expect(screenText(r)).toContain('after 1 try');
  });

  it('puts the next line in the empty slot that was chosen', () => {
    const r = open('py-sum-to');
    const right = lines('py-sum-to');
    pressStarts(r, 'Empty line 3');
    expect(screenText(r)).toContain('in line 3');
    placeAll(r, [right[2]]);
    expect(r.root.findAll((n) => n.props.accessibilityLabel?.startsWith('Line 3:')).length).toBeGreaterThan(0);
    expect(screenText(r)).toContain('1 of 5 placed');
  });

  it('gives a hint that points at the line to place, without placing it', () => {
    const r = open('py-sum-to');
    pressExact(r, 'Hint');
    expect(screenText(r)).toContain('The highlighted line goes in line 1');
    expect(screenText(r)).toContain('0 of 5 placed');
  });

  it('offers the order after two misses, and what it shows does not count', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = open('py-sum-to');
    const right = lines('py-sum-to');
    const reversed = [...right].reverse();
    placeAll(r, reversed);
    pressWords(r, 'Check the order');
    expect(screenText(r)).not.toContain('Show me the order');
    pressWords(r, 'Check the order');
    expect(screenText(r)).toContain('Show me the order');
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Show me the order')).slice(-1)[0].props.onPress();
    });
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => {
      buttons.find((b) => b.text === 'Show me')?.onPress?.();
    });
    expect(screenText(r)).toContain('Here is the order');
    expect(useChallengeStore.getState().arranged['py-sum-to']).toBeUndefined();
  });

  it('says so when the puzzle is gone', () => {
    expect(screenText(open('nope'))).toContain('Puzzle not found');
  });
});

describe('what does it print', () => {
  const LETTERS = ['A', 'B', 'C', 'D'];
  /** The question on screen: the one whose code and prompt are showing. */
  const current = (r: ReactTestRenderer) => {
    const text = screenText(r);
    // The whole code (spaces and all, as it is drawn), the call asked about, and the line that runs first when there is one.
    const squash = (t: string) => t.replace(/\s+/g, '');
    const screen = squash(text);
    const matches = allQuestions().filter((q) => text.includes(q.prompt) && screen.includes(squash(q.code)) && (q.setup === undefined || text.includes(q.setup)) && (q.data === undefined || screen.includes(squash(q.data))));
    return matches.length === 1 ? matches[0] : matches.find((m) => m.options.every((o) => text.includes(o)));
  };
  const answer = async (r: ReactTestRenderer, right: boolean) => {
    const q = current(r);
    if (!q) throw new Error('no question on screen');
    const index = right ? q.answer : q.options.findIndex((_, i) => i !== q.answer);
    pressExact(r, `Option ${LETTERS[index]}: ${q.options[index]}`);
    return q;
  };

  it('starts a round of five and plays it through, paying for each new right answer', async () => {
    const r = render(<PredictScreen />);
    expect(screenText(r)).toContain('A round is 5 questions');
    await pressText(r, 'Start a round');
    expect(screenText(r)).toContain('1 of 5');
    const seen: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const q = await answer(r, true);
      seen.push(q.id);
      expect(screenText(r)).toContain('Right!');
      await pressText(r, i === 4 ? 'See how you did' : 'Next question');
    }
    const text = screenText(r);
    expect(text).toContain('5 out of 5');
    expect(text).toContain('A perfect round');
    expect(Object.keys(useChallengeStore.getState().answered).sort()).toEqual([...new Set(seen)].sort());
    // 3 XP for each new right answer (the first-tool badge adds its own 15, which is not the Lab’s everyday XP).
    expect(useLabStore.getState().day.xp).toBe(15);
    expect(text).toContain('+15 XP');
  });

  it('shows the reason after a wrong answer and does not count it', async () => {
    const r = render(<PredictScreen />);
    await pressText(r, 'Start a round');
    const q = await answer(r, false);
    const text = screenText(r);
    expect(text).toContain('Not quite');
    expect(text).toContain(q.explanation);
    expect(useChallengeStore.getState().answered[q.id]).toBeUndefined();
  });

  it('shows a progress bar with one segment for each question, and what is left in each language', async () => {
    const r = render(<PredictScreen />);
    expect(screenText(r)).toMatch(/All · \d+ left/);
    expect(screenText(r)).toMatch(/Python · \d+/);
    await pressText(r, 'Start a round');
    const bar = r.root.findAll((n) => n.props.accessibilityLabel === 'Question 1 of 5' && n.props.accessibilityRole === 'progressbar');
    expect(bar.length).toBeGreaterThan(0);
  });

  it('keeps a wrong answer to look at again: it is listed at the end, and comes back first next time', async () => {
    const r = render(<PredictScreen />);
    await pressText(r, 'Start a round');
    const slipped = await answer(r, false);
    expect(useChallengeStore.getState().missed[slipped.id]).toBeDefined();
    expect(screenText(r)).toContain('come back in a later round');
    await pressText(r, 'Next question');
    for (let i = 1; i < 5; i += 1) {
      await answer(r, true);
      await pressText(r, i === 4 ? 'See how you did' : 'Next question');
    }
    const text = screenText(r);
    expect(text).toContain('To Look at Again');
    expect(text).toContain('You said');
    expect(text).toContain('It prints');
    expect(text).toContain(slipped.explanation);

    // The next round: the missed question is in it, and the start button says so.
    await pressText(r, 'Another round');
    expect(screenText(r)).toContain('Look again');
  });

  it('answering a missed question right clears it from the list to look at again', async () => {
    const q = allQuestions()[0];
    useChallengeStore.getState().recordMissed(q.id);
    expect(useChallengeStore.getState().missed[q.id]).toBeDefined();
    useChallengeStore.getState().recordAnswered(q.id);
    expect(useChallengeStore.getState().missed[q.id]).toBeUndefined();
  });

  it('can be limited to one language', async () => {
    const r = render(<PredictScreen />);
    const chip = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('SQL') && typeof n.props.onPress === 'function')[0];
    act(() => {
      chip.props.onPress();
    });
    await pressText(r, 'Start a round');
    expect(screenText(r)).toContain('The data');
    expect(screenText(r)).toContain('What does this query return');
  });
});
