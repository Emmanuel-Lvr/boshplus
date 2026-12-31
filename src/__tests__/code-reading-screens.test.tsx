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
import { allQuestions, AUTHORED_QUESTIONS } from '@/studytools/code/predict';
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
  useCodeRunner: () => ({ host: null, status: 'ready', message: '', progress: null, version: '3.11.3', run: (job: { code: string; stdin: string }) => mockRun(job), stop: jest.fn() }),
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

describe('the two tiles', () => {
  it('go straight to a puzzle and to a round, in the language on screen', () => {
    const r = render(<CodeChallengesScreen />);
    pressStarts(r, 'Arrange the lines.');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-arrange-play', params: { id: expect.stringMatching(/^py-/) } });
    pressStarts(r, 'Guess the output.');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-predict', params: { language: 'python' } });
  });

  it('leaves the puzzle tile out for SQL, which has none', () => {
    mockParams = { language: 'sql' };
    const text = screenText(render(<CodeChallengesScreen />));
    expect(text).not.toContain('Arrange the lines');
    expect(text).toContain('Guess the output');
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
  const has = (r: ReactTestRenderer, startsWith: string) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(startsWith) && typeof n.props.onPress === 'function').length > 0;

  it('lists the puzzles of a language with their line counts', () => {
    const r = render(<ArrangeListScreen />);
    const text = screenText(r);
    expect(text).toContain('0 out of');
    expect(text).toContain('Add up to n');
    expect(text).toContain('5 lines');
    pressStarts(r, 'Add up to n, not done yet');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-arrange-play', params: { id: 'py-sum-to' } });
  });

  it('shows the task, one empty place for each line and the lines to place', () => {
    const r = open('py-sum-to');
    expect(screenText(r)).toContain('sum_to(n)');
    expect(screenText(r)).toContain('Tap the next line');
    expect(has(r, 'Place 1, next to fill')).toBe(true);
    for (let i = 2; i <= 5; i += 1) expect(has(r, `Place ${i}, empty`)).toBe(true);
  });

  it('knows the right order as soon as the last line is placed, pays once, and offers the next puzzle', () => {
    const r = open('py-sum-to');
    placeAll(r, lines('py-sum-to'));
    const text = screenText(r);
    for (const x of ['In order!', '+5 XP', 'Next puzzle']) expect(text).toContain(x);
    expect(useChallengeStore.getState().arranged['py-sum-to']).toBeDefined();
    expect(useLabStore.getState().day.xp).toBe(5);
    // Doing it again is allowed, and pays nothing.
    pressExact(r, 'Start over');
    placeAll(r, lines('py-sum-to'));
    expect(screenText(r)).toContain('In order!');
    expect(useLabStore.getState().day.xp).toBe(5);
  });

  it('marks the lines that are not where they belong', () => {
    const r = open('py-sum-to');
    const right = lines('py-sum-to');
    placeAll(r, [right[1], right[0], right[2], right[3], right[4]]);
    expect(screenText(r)).toContain('Lines in the right place: 3 of 5');
    expect(r.root.findAll((n) => /In the wrong place/.test(String(n.props.accessibilityLabel)) && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
    expect(useChallengeStore.getState().arranged['py-sum-to']).toBeUndefined();
    expect(screenText(r)).not.toContain('Show me the order');
  });

  it('lets wrong lines be taken back without moving the others, and put right', () => {
    const r = open('py-sum-to');
    const right = lines('py-sum-to');
    placeAll(r, [right[0], right[1], right[3], right[2], right[4]]);
    pressStarts(r, 'Place 3:');
    pressStarts(r, 'Place 4:');
    expect(has(r, 'Place 5:')).toBe(true);
    placeAll(r, [right[2], right[3]]);
    expect(screenText(r)).toContain('In order!');
  });

  it('puts the next line in the place that was chosen', () => {
    const r = open('py-sum-to');
    pressStarts(r, 'Place 3, empty');
    expect(screenText(r)).toContain('Tap the line for place 3');
    placeAll(r, [lines('py-sum-to')[2]]);
    expect(has(r, 'Place 3:')).toBe(true);
    expect(has(r, 'Place 1, next to fill')).toBe(true);
  });

  it('gives a hint that points at the line to place, without placing it, and takes back the last line on Undo', () => {
    const r = open('py-sum-to');
    pressExact(r, 'Hint');
    expect(screenText(r)).toContain('The gold line goes in place 1.');
    expect(has(r, 'Place 1:')).toBe(false);
    placeAll(r, [lines('py-sum-to')[4]]);
    expect(has(r, 'Place 1:')).toBe(true);
    pressExact(r, 'Undo');
    expect(has(r, 'Place 1:')).toBe(false);
  });

  it('offers the order after two misses, and what it shows does not count', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = open('py-sum-to');
    const reversed = [...lines('py-sum-to')].reverse();
    placeAll(r, reversed);
    expect(screenText(r)).not.toContain('Show me the order');
    pressStarts(r, 'Place 1:');
    placeAll(r, [reversed[0]]);
    pressWords(r, 'Show me the order');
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

describe('guess the output', () => {
  const LETTERS = ['A', 'B', 'C', 'D'];
  const squash = (t: string) => t.replace(/\s+/g, '');
  /** The question on screen: the one whose four answers are the four buttons, with its code showing. */
  const current = (r: ReactTestRenderer) => {
    const shown = r.root.findAll((n) => /^Answer [A-D]: /.test(String(n.props.accessibilityLabel)) && typeof n.props.onPress === 'function').map((n) => String(n.props.accessibilityLabel));
    const screen = squash(screenText(r));
    return allQuestions().find((q) => q.options.every((o, i) => shown.includes(`Answer ${LETTERS[i]}: ${o}`)) && q.code.trim().split('\n').every((line) => screen.includes(squash(line))) && (AUTHORED_QUESTIONS.some((x) => x.id === q.id) || screen.includes(squash(q.prompt))));
  };
  const answer = (r: ReactTestRenderer, right: boolean) => {
    const q = current(r);
    if (!q) throw new Error('no question on screen');
    const index = right ? q.answer : q.options.findIndex((_, i) => i !== q.answer);
    pressExact(r, `Answer ${LETTERS[index]}: ${q.options[index]}`);
    return q;
  };

  it('is a round of five, paying for each new right answer', async () => {
    const r = render(<PredictScreen />);
    expect(screenText(r)).toContain('1/5');
    const seen: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      seen.push(answer(r, true).id);
      expect(screenText(r)).toContain('Right!');
      await pressText(r, i === 4 ? 'See my result' : 'Next question');
    }
    const text = screenText(r);
    expect(text).toContain('5 out of 5');
    expect(text).toContain('A perfect round!');
    expect(Object.keys(useChallengeStore.getState().answered).sort()).toEqual([...new Set(seen)].sort());
    // 3 XP for each new right answer (the first-tool badge adds its own 15, which is not the Lab’s everyday XP).
    expect(useLabStore.getState().day.xp).toBe(15);
    expect(text).toContain('+15 XP');
  });

  it('keeps the answer from a screen reader until one is chosen', () => {
    const r = render(<PredictScreen />);
    const hidden = () => r.root.findAll((n) => n.props.accessibilityLabel === 'The answer is hidden until you choose').length > 0;
    expect(hidden()).toBe(true);
    answer(r, true);
    expect(hidden()).toBe(false);
  });

  it('keeps a wrong answer to look at again: it is listed at the end with the reason', async () => {
    const r = render(<PredictScreen />);
    const slipped = answer(r, false);
    expect(screenText(r)).toContain('Not this time');
    expect(screenText(r)).toContain(slipped.explanation);
    expect(screenText(r)).toContain('This one comes back in a later round.');
    expect(useChallengeStore.getState().missed[slipped.id]).toBeDefined();
    expect(useChallengeStore.getState().answered[slipped.id]).toBeUndefined();
    await pressText(r, 'Next question');
    for (let i = 1; i < 5; i += 1) {
      answer(r, true);
      await pressText(r, i === 4 ? 'See my result' : 'Next question');
    }
    const text = screenText(r);
    for (const x of ['4 out of 5', 'Look again', 'You said', slipped.explanation]) expect(text).toContain(x);
    await pressText(r, 'Play another round');
    expect(screenText(r)).toContain('1/5');
  });

  it('answering a missed question right clears it from the list to look at again', () => {
    const q = allQuestions()[0];
    useChallengeStore.getState().recordMissed(q.id);
    useChallengeStore.getState().recordAnswered(q.id);
    expect(useChallengeStore.getState().missed[q.id]).toBeUndefined();
  });

  it('keeps to the language it was opened for', () => {
    mockParams = { language: 'sql' };
    const text = screenText(render(<PredictScreen />));
    expect(text).toContain('The data');
    expect(text).toContain('What does this query return');
  });
});
