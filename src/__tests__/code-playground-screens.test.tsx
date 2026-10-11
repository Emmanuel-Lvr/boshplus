import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as Clipboard from 'expo-clipboard';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import CodePlaygroundHome from '@/app/study-tools/code';
import CodeEditorRoute from '@/app/study-tools/code-editor';
import { getExample } from '@/studytools/code/examples';
import type { RunResult } from '@/studytools/code/runner';
import { MAX_PROGRAMS, sortedPrograms, useCodeStore } from '@/studytools/code/store';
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
let mockClipboard = '';
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true), getStringAsync: jest.fn(async () => mockClipboard) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
const mockOpenTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (text: string) => mockOpenTutor(text) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

// The runtime lives in a web view: the runner hook is replaced by a scripted one, and the page sandbox by a stand-in.
let mockRun: (job: { code: string; stdin: string }) => Promise<RunResult>;
let mockStatus: 'starting' | 'ready' | 'running' | 'failed' = 'ready';
jest.mock('@/components/code/useCodeRunner', () => ({
  useCodeRunner: () => ({ host: null, status: mockStatus, message: '', version: '3.11.3', run: (job: { code: string; stdin: string }) => mockRun(job), stop: jest.fn() }),
}));
let mockSandbox: { html?: string; onMessage?: (data: string) => Promise<void> } = {};
jest.mock('@/components/code/CodeSandbox', () => ({
  __esModule: true,
  default: (props: { html?: string; onMessage?: (data: string) => Promise<void> }) => {
    mockSandbox = props;
    return null;
  },
}));

// The soft keyboard cannot be summoned in a test: its height is a value the test sets, then re-renders with.
let mockKeyboardHeight = 0;
jest.mock('@/hooks/use-keyboard-height', () => ({ useKeyboardHeight: () => mockKeyboardHeight }));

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
const pressRun = async (r: ReactTestRenderer) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && /Run$/.test(textOf(n).trim()))[0];
  await act(async () => {
    node.props.onPress();
    await new Promise((res) => setTimeout(res, 0));
  });
};
const ok = (lines: string[], ms = 40): RunResult => ({ ok: true, lines: lines.map((text) => ({ stream: 'out' as const, text })), ms });

let iconWarnings: string[] = [];
let warn: ReturnType<typeof jest.spyOn>;

beforeEach(() => {
  iconWarnings = [];
  warn = jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes('[Icon] Unknown')) iconWarnings.push(String(args[0]));
  });
  mockParams = {};
  mockSandbox = {};
  mockStatus = 'ready';
  mockKeyboardHeight = 0;
  mockRun = async () => ok([]);
  useCodeStore.getState().reset();
  useCodeStore.setState({ pythonNoticeSeen: true });
  useLabStore.getState().reset();
});
afterEach(() => {
  warn.mockRestore();
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  [mockPush, mockReplace, mockOpenTutor].forEach((m) => m.mockClear());
  jest.restoreAllMocks();
});

let clock = 1_000_000;
/** Each program is "changed" a minute after the one before, so "newest first" is not a tie. */
const newProgram = (exampleId: string) => {
  const e = getExample(exampleId)!;
  const id = useCodeStore.getState().create({ language: e.language, name: e.title, files: e.files, input: e.input })!;
  clock += 60_000;
  useCodeStore.setState((s) => ({ programs: { ...s.programs, [id]: { ...s.programs[id], updatedAt: clock } } }));
  return id;
};

describe('home', () => {
  it('shows the three languages and the examples, and nothing to clutter them', () => {
    const text = screenText(render(<CodePlaygroundHome />));
    for (const t of ['Write code. Press Run.', 'Start something new', 'Python', 'JavaScript', 'Web page', 'C++', 'SQL', 'Try an example', 'Hello, Python']) expect(text).toContain(t);
    expect(text).not.toContain('Your programs');
    expect(text).not.toContain('Continue where you stopped');
    expect(text).not.toMatch(/Java\b/);
    // The tasks that are checked for you have their own card.
    expect(text).toContain('Coding challenges');
  });

  it('starts a program from a language card and opens the editor', () => {
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New Python program');
    const made = sortedPrograms(useCodeStore.getState().programs);
    expect(made).toHaveLength(1);
    expect(made[0].language).toBe('python');
    expect(made[0].files[0].name).toBe('main.py');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { program: made[0].id } });
  });

  it('starts from an example, with its input', () => {
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'Python example: Ask a question');
    expect(sortedPrograms(useCodeStore.getState().programs)[0].input).toBe('Amina\n78');
  });

  it('lists saved programs newest first, opens one and deletes one after asking', () => {
    const a = newProgram('py-hello');
    act(() => {
      useCodeStore.getState().rename(a, 'My marks');
    });
    // "My marks" was renamed just now, so it is the newest: make the JavaScript one newer still, then check both are listed.
    const b = newProgram('js-hello');
    useCodeStore.setState((s) => ({ programs: { ...s.programs, [b]: { ...s.programs[b], updatedAt: Date.now() + 60_000 } } }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<CodePlaygroundHome />);
    // The newest program is the one to carry on with; the others are listed under it.
    expect(screenText(r)).toContain('Continue where you stopped');
    expect(screenText(r)).toMatch(/Your programs\s*2/);
    expect(screenText(r)).toContain('My marks');
    pressLabel(r, 'My marks, Python');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { program: a } });

    pressLabel(r, 'Delete My marks');
    expect(alert).toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => {
      buttons.find((b) => b.text === 'Delete')?.onPress?.();
    });
    expect(useCodeStore.getState().programs[a]).toBeUndefined();
  });

  it('says so when the phone is full', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    for (let i = 0; i < MAX_PROGRAMS; i += 1) useCodeStore.getState().create({ language: 'python', name: `Mine ${i}`, files: [{ name: 'main.py', content: `print(${i})` }] });
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New Python program');
    expect(alert).toHaveBeenCalledWith('Too many programs', expect.stringContaining(String(MAX_PROGRAMS)));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('carries on with an untouched starter instead of adding a copy, but not once it was edited', () => {
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New Python program');
    pressLabel(r, 'New Python program');
    expect(sortedPrograms(useCodeStore.getState().programs)).toHaveLength(1);
    expect(mockPush).toHaveBeenCalledTimes(2);
    expect(mockPush.mock.calls[1][0]).toEqual(mockPush.mock.calls[0][0]);

    const only = sortedPrograms(useCodeStore.getState().programs)[0];
    act(() => {
      useCodeStore.getState().updateFile(only.id, 'main.py', 'print("mine")');
    });
    pressLabel(r, 'New Python program');
    expect(sortedPrograms(useCodeStore.getState().programs)).toHaveLength(2);
  });
});

describe('editor: text languages', () => {
  it('shows the name, the code and an output panel that says what to do', () => {
    mockParams = { program: newProgram('py-hello') };
    const text = screenText(render(<CodeEditorRoute />));
    expect(text).toContain('Hello, Python');
    expect(text).toContain('Python');
    expect(text).toContain('Press Run to see what your program prints here.');
    expect(text).not.toContain('Question');
  });

  it('runs the code and shows what it printed, in plain words', async () => {
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ok(['Hello, Scholar', '40'], 12);
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Hello, Scholar');
    expect(text).toContain('40');
    expect(text).toContain('Finished in 0.01 seconds');
  });

  it('tells a program that printed nothing how to print', async () => {
    mockParams = { program: newProgram('js-hello') };
    mockRun = async () => ok([]);
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(screenText(r)).toContain('console.log(...)');
  });

  it('shows an error with the line, a tip, and a way to ask Ollie', async () => {
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ({ ok: false, lines: [], ms: 5, error: { name: 'NameError', message: "name 'x' is not defined", line: 3 } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Something went wrong on line 3');
    expect(text).toContain("NameError: name 'x' is not defined");
    expect(text).toContain('spelling');
    const ask = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Ask Ollie to help'))[0];
    act(() => {
      ask.props.onPress();
    });
    expect(String(mockOpenTutor.mock.calls[0][0])).toContain("NameError: name 'x' is not defined (line 3)");
  });

  it('shows an answers box only when the code asks a question, and sends the answers to the program', async () => {
    mockParams = { program: newProgram('py-input') };
    const seen: string[] = [];
    mockRun = async (job) => {
      seen.push(job.stdin);
      return ok(['Well done, Amina']);
    };
    const r = render(<CodeEditorRoute />);
    expect(byLabel(r, 'Answers for the program')).toBeDefined();
    await pressRun(r);
    expect(seen).toEqual(['Amina\n78']);

    mockParams = { program: newProgram('py-hello') };
    expect(byLabel(render(<CodeEditorRoute />), 'Answers for the program')).toBeUndefined();
  });

  it('pays the small daily run reward once per language and day, only for a run that worked', async () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    const before = useUserStore.getState().totalXp;
    mockRun = async () => ({ ok: false, lines: [], ms: 1, error: { name: 'SyntaxError', message: 'bad' } });
    await pressRun(r);
    expect(useUserStore.getState().totalXp).toBe(before);
    mockRun = async () => ok(['hi']);
    await pressRun(r);
    expect(useUserStore.getState().totalXp).toBe(before + 5);
    await pressRun(r);
    expect(useUserStore.getState().totalXp).toBe(before + 5);
  });

  it('asks before downloading Python the first time, and does not run if the student says no', async () => {
    useCodeStore.setState({ pythonNoticeSeen: false });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockParams = { program: newProgram('py-hello') };
    const run = jest.fn(async () => ok(['hi']));
    mockRun = run;
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(String(alert.mock.calls[0][1])).toContain('12 MB');
    expect(run).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      buttons.find((b) => b.text === 'Download and run')?.onPress?.();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(useCodeStore.getState().pythonNoticeSeen).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not ask about a download for JavaScript', async () => {
    useCodeStore.setState({ pythonNoticeSeen: false });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockParams = { program: newProgram('js-hello') };
    mockRun = async () => ok(['x']);
    await pressRun(render(<CodeEditorRoute />));
    expect(alert).not.toHaveBeenCalled();
  });

  it('says why when the runtime cannot start', async () => {
    mockStatus = 'failed';
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ({ ok: false, lines: [], ms: 0, error: { name: 'RuntimeError', message: 'The runtime is not available.' } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(screenText(r)).toMatch(/could not start|runtime is not available|internet/i);
  });

  it('loads an example into an open program after asking', async () => {
    const id = newProgram('py-hello');
    mockParams = { program: id };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<CodeEditorRoute />);
    pressLabel(r, 'More options');
    // The menu is a modal list: pick "Start from an example", then an example.
    const pick = async (label: string) => {
      await act(async () => {
        r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).trim().endsWith(label))[0].props.onPress();
        await new Promise((res) => setTimeout(res, 120));
      });
    };
    await pick('Start from an example');
    await pick('Write a function');
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => {
      buttons.find((b) => b.text === 'Replace')?.onPress?.();
    });
    expect(useCodeStore.getState().programs[id].files[0].content).toContain('def average');
  });

  it('shows a clear message for a program that is gone', () => {
    mockParams = { program: 'nope' };
    expect(screenText(render(<CodeEditorRoute />))).toContain('Program not found');
  });
});

describe('editor: web page', () => {
  // The page speaks with the session it was built for: the test reads it back out of the page, as the real page does.
  const sessionOfPage = () => /m\.s = '([A-Za-z0-9]*)'/.exec(mockSandbox.html ?? '')?.[1] ?? '';
  const message = (m: object, session: string = sessionOfPage()) =>
    act(() => {
      void mockSandbox.onMessage?.(JSON.stringify({ ...m, s: session }));
    });

  it('ignores messages from a page left over from another screen', () => {
    mockParams = { program: newProgram('web-counter') };
    const r = render(<CodeEditorRoute />);
    expect(sessionOfPage()).not.toBe('');
    message({ type: 'console', level: 'log', text: 'from an old page' }, 'someoneelse');
    message({ type: 'console', level: 'log', text: 'from this page' });
    const text = screenText(r);
    expect(text).toContain('from this page');
    expect(text).not.toContain('from an old page');
  });

  it('shows the three files by name and builds the page with style and script written in', () => {
    mockParams = { program: newProgram('web-counter') };
    const r = render(<CodeEditorRoute />);
    const text = screenText(r);
    for (const t of ['HTML', 'CSS', 'JavaScript', 'Your page']) expect(text).toContain(t);
    expect(mockSandbox.html).toContain('<style>');
    expect(mockSandbox.html).toContain('addEventListener("click"');
  });

  it('shows what the page logged and its errors', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    message({ type: 'console', level: 'log', text: 'The page is ready' });
    message({ type: 'pageerror', message: 'boom' });
    const text = screenText(r);
    expect(text).toContain('The page is ready');
    expect(text).toContain('Error: boom');
  });

  it('labels the console, counts its errors and lets you clear it', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('CONSOLE');
    message({ type: 'console', level: 'log', text: 'hello' });
    message({ type: 'pageerror', message: 'boom' });
    message({ type: 'pageerror', message: 'bang' });
    const text = screenText(r);
    expect(text).toContain('CONSOLE');
    expect(text).toContain('2 errors');
    expect(text).toContain('hello');
    act(() => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'Clear the console' && typeof n.props.onPress === 'function')[0].props.onPress();
    });
    expect(screenText(r)).not.toContain('CONSOLE');
    expect(screenText(r)).not.toContain('boom');
  });

  it('tells you when the page is out of date, and Run brings it up to date', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('You changed it');
    act(() => {
      byLabel(r, 'Code editor, index.html').props.onChangeText('<h1>Changed</h1>');
    });
    expect(screenText(r)).toContain('You changed it. Press Run');
    const run = r.root.findAll((n) => typeof n.props.onPress === 'function' && /Run$/.test(textOf(n).trim()))[0];
    act(() => {
      run.props.onPress();
    });
    expect(screenText(r)).not.toContain('You changed it');
    expect(mockSandbox.html).toContain('<h1>Changed</h1>');
  });

  it('pays the run reward only for a page the student ran, not for opening it', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    const before = useUserStore.getState().totalXp;
    message({ type: 'loaded', ms: 3 });
    expect(useUserStore.getState().totalXp).toBe(before);
    const run = r.root.findAll((n) => typeof n.props.onPress === 'function' && /Run$/.test(textOf(n).trim()))[0];
    act(() => {
      run.props.onPress();
    });
    message({ type: 'loaded', ms: 4 });
    expect(useUserStore.getState().totalXp).toBe(before + 5);
  });
});

describe('C and C++', () => {
  it('starts a C++ program from its tile', () => {
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New C++ program');
    const made = sortedPrograms(useCodeStore.getState().programs)[0];
    expect(made.language).toBe('cpp');
    expect(made.files[0].name).toBe('main.cpp');
    expect(made.files[0].content).toContain('cout');
  });

  it('runs a C program, shows its output, and asks for the numbers it reads', async () => {
    const id = useCodeStore.getState().create({ language: 'c', files: getExample('c-input')!.files, input: '12 30' })!;
    mockParams = { program: id };
    const seen: string[] = [];
    mockRun = async (job) => {
      seen.push(job.stdin);
      return ok(['Enter two numbers: Sum = 42']);
    };
    const r = render(<CodeEditorRoute />);
    expect(byLabel(r, 'Answers for the program')).toBeDefined();
    expect(screenText(r)).toContain('scanf()');
    await pressRun(r);
    expect(seen).toEqual(['12 30']);
    expect(screenText(r)).toContain('Sum = 42');
  });

  it('explains an unsupported C++ feature in plain words, and what the language cannot do', async () => {
    const id = useCodeStore.getState().create({ language: 'cpp', files: [{ name: 'main.cpp', content: '#include <vector>\nint main() { return 0; }\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'Error', message: 'cannot find library: vector', line: 1 } });
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).toContain('Classes, structs, string and vector are not available yet');
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Something went wrong on line 1');
    expect(text).toContain('That header is not available here');
  });
});

describe('pasting code', () => {
  const openMenuAndPick = async (r: ReactTestRenderer, label: string) => {
    act(() => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'More options' && typeof n.props.onPress === 'function')[0].props.onPress();
    });
    await act(async () => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).trim().endsWith(label))[0].props.onPress();
      await new Promise((res) => setTimeout(res, 20));
    });
  };

  it('replaces the code with what was copied, after asking, and keeps it', async () => {
    const id = newProgram('cpp-hello');
    mockParams = { program: id };
    mockClipboard = 'int main() {\n  return 0;\n}\n';
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<CodeEditorRoute />);
    await openMenuAndPick(r, 'Paste over the code');
    expect(alert).toHaveBeenCalledWith('Replace the code?', expect.any(String), expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    jest.useFakeTimers();
    act(() => {
      buttons.find((b) => b.text === 'Replace')?.onPress?.();
    });
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    jest.useRealTimers();
    expect(useCodeStore.getState().programs[id].files[0].content).toBe(mockClipboard);
  });

  it('says so when there is nothing copied', async () => {
    const id = newProgram('cpp-hello');
    mockParams = { program: id };
    mockClipboard = '   ';
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await openMenuAndPick(render(<CodeEditorRoute />), 'Paste over the code');
    expect(alert).toHaveBeenCalledWith('Nothing to paste', expect.any(String));
    expect(useCodeStore.getState().programs[id].files[0].content).toBe(getExample('cpp-hello')!.files[0].content);
  });
});

describe('C++ features the interpreter does not have', () => {
  const heap = '#include <iostream>\nusing namespace std;\n\nint main() {\n    int n = 5;\n    int* arr = new int[n];\n    delete[] arr;\n    arr = nullptr;\n    return 0;\n}\n';

  it('runs new / delete / nullptr by translating them, and says so under the output', async () => {
    const id = useCodeStore.getState().create({ language: 'cpp', files: [{ name: 'main.cpp', content: heap }] })!;
    mockParams = { program: id };
    const seen: string[] = [];
    mockRun = async (job) => {
      seen.push(job.code);
      return ok(['10 20 30 40 50 ']);
    };
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain('int arr__heap1[n]; int* arr = arr__heap1;');
    expect(seen[0]).not.toMatch(/\bnew\b|nullptr/);
    const text = screenText(r);
    expect(text).toContain('10 20 30 40 50');
    // One quiet line; the explanation is behind it.
    expect(text).toContain('How this ran here');
    expect(text).not.toContain('are simulated here');
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('How this ran here'))[0].props.onPress();
    });
    expect(screenText(r)).toContain('new and delete are simulated here');
    expect(useCodeStore.getState().programs[id].files[0].content).toBe(heap);
  });

  it('explains what it still cannot run, and does not start the interpreter', async () => {
    const code = '#include <iostream>\nusing namespace std;\nint main() {\n  int* p = nullptr;\n  if (p == nullptr) { cout << "x"; }\n  return 0;\n}\n';
    const id = useCodeStore.getState().create({ language: 'cpp', files: [{ name: 'main.cpp', content: code }] })!;
    mockParams = { program: id };
    const run = jest.fn(async () => ok(['never']));
    mockRun = run;
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Something went wrong on line 5');
    expect(text).toContain('if (p == nullptr) { cout << "x"; }');
    expect(text).toContain('Null pointers cannot be compared or tested here');
    expect(text).not.toContain('NotAvailable');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('SQL', () => {
  it('starts a SQL program with its first example and shows what it can and cannot do', () => {
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New SQL program');
    const made = sortedPrograms(useCodeStore.getState().programs)[0];
    expect(made.language).toBe('sql');
    expect(made.files[0].name).toBe('query.sql');
    expect(made.files[0].content).toContain('CREATE TABLE');
  });

  it('shows the rows a SELECT returned as a table with a count, and no answers box', async () => {
    const id = useCodeStore.getState().create({ language: 'sql', files: getExample('sql-select')!.files })!;
    mockParams = { program: id };
    mockRun = async () => ({
      ok: true,
      lines: [],
      ms: 12,
      tables: [{ columns: ['name', 'mark'], rows: [['Neba', 91], ['Amina', 78], ['Fon', null]], truncated: false, total: 3 }],
    });
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).toContain('A fresh, empty SQLite database for every run');
    expect(byLabel(r, 'Answers for the program')).toBeUndefined();
    await pressRun(r);
    const text = screenText(r);
    for (const t of ['name', 'mark', 'Neba', '91', 'Amina', 'NULL', '3 rows', 'Finished in']) expect(text).toContain(t);
  });

  it('says how many rows were left out, and explains a missing table', async () => {
    const id = useCodeStore.getState().create({ language: 'sql', files: [{ name: 'query.sql', content: 'SELECT * FROM students;' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 1, tables: [{ columns: ['x'], rows: [[1]], truncated: true, total: 500 }], error: { name: 'SQLError', message: 'no such table: students' } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('500 rows (the first 1 are shown)');
    expect(text).toContain('Something went wrong');
    expect(text).toContain('no such table: students');
    expect(text).toContain('CREATE TABLE and INSERT');
  });
});

describe('showing where it went wrong', () => {
  it('shows the line of code with the error, and forgets it once the code is changed', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'x = 1\nprint(undefined_name)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'NameError', message: "name 'undefined_name' is not defined", line: 2 } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Something went wrong on line 2');
    expect(text).toContain('print(undefined_name)');
    expect(text).toContain("NameError: name 'undefined_name' is not defined");
    const marked = () => r.root.findAll((n) => n.props.errorLine !== undefined && n.props.errorLine !== null).map((n) => n.props.errorLine);
    expect(marked()).toContain(2);
    act(() => {
      byLabel(r, 'Code editor, main.py').props.onChangeText('x = 1\nprint(x)\n');
    });
    expect(marked()).toEqual([]);
    expect(screenText(r)).not.toContain('print(undefined_name)');
  });

  it('offers a button that goes to the line that went wrong, only while that line is marked', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'x = 1\nprint(undefined_name)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'NameError', message: "name 'undefined_name' is not defined", line: 2 } });
    const r = render(<CodeEditorRoute />);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Go to line 2')).toHaveLength(0);
    await pressRun(r);
    expect(screenText(r)).toContain('Fix line 2');
    const go = r.root.findAll((n) => n.props.accessibilityLabel === 'Go to line 2' && typeof n.props.onPress === 'function');
    expect(go.length).toBeGreaterThan(0);
    act(() => {
      go[0].props.onPress();
    });
    act(() => {
      byLabel(r, 'Code editor, main.py').props.onChangeText('x = 1\nprint(1)\n');
    });
    expect(screenText(r)).not.toContain('Fix line 2');
  });

  it('numbers a new program whose name is already taken', () => {
    const first = useCodeStore.getState().create({ language: 'python', name: 'Hello, Python', files: [{ name: 'main.py', content: 'print(1)' }] })!;
    const second = useCodeStore.getState().create({ language: 'python', name: 'Hello, Python', files: [{ name: 'main.py', content: 'print(2)' }] })!;
    const third = useCodeStore.getState().create({ language: 'python', name: 'Hello, Python', files: [{ name: 'main.py', content: 'print(3)' }] })!;
    const names = useCodeStore.getState().programs;
    expect([names[first].name, names[second].name, names[third].name]).toEqual(['Hello, Python', 'Hello, Python 2', 'Hello, Python 3']);
  });

  it('has a labelled button for Ollie', () => {
    mockParams = { program: newProgram('py-hello') };
    expect(screenText(render(<CodeEditorRoute />))).toContain('Ollie');
  });
});

describe('the home design', () => {
  it('shows a caption under each language tile and a tip from Ollie', () => {
    newProgram('py-hello');
    const r = render(<CodePlaygroundHome />);
    const text = screenText(r);
    for (const caption of ['Beginner friendly', 'Web and apps', 'HTML and CSS', 'Databases']) expect(text).toContain(caption);
    expect(text).toContain('Tip from Professor Ollie');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Professor Ollie').length).toBeGreaterThan(0);
    expect(text).toContain('Tap to create');
  });

  it('puts the language of an example beside its title, and sorts programs by name on request', () => {
    const names = ['Zebra', 'Mango', 'Apple'];
    names.forEach((n, i) => {
      const id = newProgram('py-hello');
      act(() => {
        useCodeStore.getState().rename(id, n);
      });
      useCodeStore.setState((s) => ({ programs: { ...s.programs, [id]: { ...s.programs[id], updatedAt: Date.now() + (names.length - i) * 60_000 } } }));
    });
    const r = render(<CodePlaygroundHome />);
    const order = () => {
      const labels = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && /^(Zebra|Apple|Mango), Python/.test(n.props.accessibilityLabel) && typeof n.props.onPress === 'function');
      return labels.map((n) => String(n.props.accessibilityLabel).split(',')[0]);
    };
    // Zebra is the newest (the one to continue); the others are listed under it, newest first.
    expect(order().filter((n) => n !== 'Zebra')).toEqual(['Mango', 'Apple']);
    pressLabel(r, 'Sort by recent. Change');
    act(() => {
      // The backdrop contains the menu, so its text matches too: the row itself is the innermost (last) match.
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Name, A to Z')).slice(-1)[0].props.onPress();
    });
    expect(order().filter((n) => n !== 'Zebra')).toEqual(['Apple', 'Mango']);
    expect(screenText(r)).toContain('Sort by name');
  });
});

describe('a calmer screen once you know your way around', () => {
  it('shows full language tiles to a new student and short ones to someone with programs', () => {
    const freshScreen = render(<CodePlaygroundHome />);
    const fresh = screenText(freshScreen);
    // A new student is welcomed by Professor Ollie as well as shown his tip.
    expect(freshScreen.root.findAll((n) => n.props.accessibilityLabel === 'Professor Ollie').length).toBeGreaterThan(1);
    expect(fresh).toContain('Start something new');
    expect(fresh).toContain('Easy to read');

    newProgram('py-hello');
    const returning = screenText(render(<CodePlaygroundHome />));
    expect(returning).toContain('New program');
    expect(returning).not.toContain('Easy to read');
    // Still reachable by the same name.
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New JavaScript program');
    expect(sortedPrograms(useCodeStore.getState().programs).some((p) => p.language === 'javascript')).toBe(true);
  });

  it('copies exactly what the program printed', async () => {
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ok(['Hello, Scholar', '40']);
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('Copy');
    await pressRun(r);
    await act(async () => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'Copy the output' && typeof n.props.onPress === 'function')[0].props.onPress();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Hello, Scholar\n40');
    expect(screenText(r)).toContain('Copied');
  });

  it('tells a program that printed nothing apart from one that was never run', async () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).toContain('Ready when you are');
    mockRun = async () => ok([]);
    await pressRun(r);
    expect(screenText(r)).not.toContain('Ready when you are');
    expect(screenText(r)).not.toContain('Copy');
  });
});

describe('home details: the one-line peek', () => {
  it('shows what a C++ program does, not its headers', () => {
    newProgram('cpp-hello');
    const text = screenText(render(<CodePlaygroundHome />));
    expect(text).toContain('int total = 12 * 3 + 4;');
    expect(text).not.toContain('using namespace std;');
  });
});

describe('home details', () => {
  it('carries on with the most recent program from the top card', () => {
    newProgram('py-hello');
    const newest = newProgram('js-hello');
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'Continue Hello, JavaScript');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { program: newest } });
  });

  it('filters the examples by language', () => {
    const r = render(<CodePlaygroundHome />);
    // "All" shows a taste of the examples, with the rest one tap away.
    expect(screenText(r)).toContain('Hello, Python');
    expect(screenText(r)).not.toContain('Write a function');
    pressLabel(r, 'Show all');
    expect(screenText(r)).toContain('Write a function');
    const chip = r.root.findAll((n) => n.props.accessibilityLabel === 'Web' && typeof n.props.onPress === 'function')[0];
    act(() => {
      chip.props.onPress();
    });
    const text = screenText(r);
    expect(text).toContain('A button that counts');
    expect(text).not.toContain('Binary search');
  });

  it('recognises a web page by its title, not by <!DOCTYPE html>', () => {
    newProgram('web-hello');
    const text = screenText(render(<CodePlaygroundHome />));
    expect(text).toContain('My page');
    expect(text).not.toContain('DOCTYPE');
  });
});

describe('editor comforts', () => {
  it('shows the symbol row, undo and a hide-keyboard key only while the keyboard is up', () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    expect(byLabel(r, 'Undo')).toBeUndefined();
    mockKeyboardHeight = 300;
    act(() => {
      r.update(<CodeEditorRoute />);
    });
    expect(byLabel(r, 'Undo')).toBeDefined();
    expect(byLabel(r, 'Hide the keyboard')).toBeDefined();
    expect(byLabel(r, 'Insert Parentheses')).toBeDefined();
    mockKeyboardHeight = 0;
    act(() => {
      r.update(<CodeEditorRoute />);
    });
    expect(byLabel(r, 'Undo')).toBeUndefined();
  });

  it('undoes and redoes typing, then saves what is on screen', () => {
    jest.useFakeTimers();
    const id = newProgram('py-hello');
    mockParams = { program: id };
    mockKeyboardHeight = 300;
    const r = render(<CodeEditorRoute />);
    const typed = 'print("changed")';
    act(() => {
      byLabel(r, 'Code editor, main.py').props.onChangeText(typed);
    });
    act(() => {
      byLabel(r, 'Undo').props.onPress();
    });
    // Undo brings the original back on screen and in the store once autosave runs.
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(useCodeStore.getState().programs[id].files[0].content).toBe(getExample('py-hello')!.files[0].content);
    act(() => {
      byLabel(r, 'Redo').props.onPress();
    });
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(useCodeStore.getState().programs[id].files[0].content).toBe(typed);
    jest.useRealTimers();
  });

  it('offers three explicit text sizes with the current one ticked, and remembers the choice', async () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    expect(useCodeStore.getState().textSize).toBe('medium');
    pressLabel(r, 'More options');
    const tap = async (label: string) => {
      await act(async () => {
        // The last match is the row itself: the sheet's backdrop (first) contains every row's text.
        const hits = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).trim().endsWith(label));
        hits[hits.length - 1].props.onPress();
        await new Promise((res) => setTimeout(res, 120));
      });
    };
    await tap('Text size: Medium');
    // The choices are rows of the menu sheet (pressables), so read them from there.
    const rows = r.root.findAll((n) => typeof n.props.onPress === 'function').map((n) => textOf(n).trim());
    for (const t of ['Small  (13 pt)', 'Medium  (15 pt)', 'Large  (18 pt)']) expect(rows.some((x) => x.includes(t))).toBe(true);
    await tap('Large  (18 pt)');
    expect(useCodeStore.getState().textSize).toBe('large');
    // Choosing the same size again is allowed and changes nothing; a new choice replaces it.
    pressLabel(r, 'More options');
    await tap('Text size: Large');
    await tap('Small  (13 pt)');
    expect(useCodeStore.getState().textSize).toBe('small');
  });
});

describe('what is saved', () => {
  it('keeps edits and wipes with the rest of the account data', () => {
    const id = newProgram('py-hello');
    act(() => {
      useCodeStore.getState().updateFile(id, 'main.py', 'print(1)');
    });
    expect(useCodeStore.getState().programs[id].files[0].content).toBe('print(1)');
    act(() => {
      useCodeStore.getState().reset();
    });
    expect(Object.keys(useCodeStore.getState().programs)).toEqual([]);
  });

  it('turns version-1 projects into programs and drops languages that are not offered', () => {
    const persisted = useCodeStore.persist.getOptions();
    const migrate = persisted.migrate as (state: unknown, version: number) => { programs: Record<string, { language: string; input: string }>; pythonNoticeSeen: boolean };
    const migrated = migrate(
      {
        projects: {
          a: { id: 'a', name: 'Marks', language: 'python', files: [{ name: 'main.py', content: 'print(1)' }], stdin: '5', createdAt: 1, updatedAt: 2 },
          b: { id: 'b', name: 'Old Java', language: 'java', files: [{ name: 'Main.java', content: 'class Main {}' }], stdin: '', createdAt: 1, updatedAt: 2 },
          c: { id: 'c', name: 'Old C++', language: 'cpp', files: [{ name: 'main.cpp', content: 'int main(){}' }], stdin: '', createdAt: 1, updatedAt: 2 },
        },
        pythonNoticeSeen: true,
      },
      1,
    );
    expect(Object.keys(migrated.programs)).toEqual(['a', 'c']);
    expect(migrated.programs.a.input).toBe('5');
    expect(migrated.pythonNoticeSeen).toBe(true);
  });
});
