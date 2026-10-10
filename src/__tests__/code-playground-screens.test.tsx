import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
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
    expect(text).not.toMatch(/Java\b|XP|Challenge/);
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
    expect(screenText(r)).toContain('Your programs · 2');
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
    for (let i = 0; i < MAX_PROGRAMS; i += 1) newProgram('py-hello');
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New Python program');
    expect(alert).toHaveBeenCalledWith('Too many programs', expect.stringContaining(String(MAX_PROGRAMS)));
    expect(mockPush).not.toHaveBeenCalled();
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
  const message = (m: object) =>
    act(() => {
      void mockSandbox.onMessage?.(JSON.stringify(m));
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
  const heap = '#include <iostream>\nusing namespace std;\n\nint main() {\n    int n = 5;\n    int* arr = new int[n];\n    delete[] arr;\n    return 0;\n}\n';

  it('says what is not available and where, without starting the interpreter', async () => {
    const id = useCodeStore.getState().create({ language: 'cpp', files: [{ name: 'main.cpp', content: heap }] })!;
    mockParams = { program: id };
    const run = jest.fn(async () => ok(['never']));
    mockRun = run;
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Something went wrong on line 6');
    expect(text).toContain('new (dynamic memory) is not available');
    expect(text).toContain('int arr[5];');
    expect(text).not.toContain('semicolon');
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

  it('changes the text size from the menu and remembers it', () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    expect(useCodeStore.getState().textSize).toBe('medium');
    pressLabel(r, 'More options');
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).trim().endsWith('Text size: Medium'))[0].props.onPress();
    });
    expect(useCodeStore.getState().textSize).toBe('large');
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
