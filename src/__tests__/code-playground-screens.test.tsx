import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as Clipboard from 'expo-clipboard';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import CodePlaygroundHome from '@/app/study-tools/code';
import CodeNew from '@/app/study-tools/code-new';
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
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
let mockClipboard = '';
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true), getStringAsync: jest.fn(async () => mockClipboard) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
const mockOpenTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (text: string) => mockOpenTutor(text) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

// The runtime lives in a web view: the runner hook is replaced by a scripted one, and the page sandbox by a stand-in.
let mockRun: (job: { code: string; stdin: string }) => Promise<RunResult>;
let mockStatus: 'starting' | 'ready' | 'running' | 'failed' = 'ready';
jest.mock('@/components/code/useCodeRunner', () => ({
  useCodeRunner: () => ({ host: null, status: mockStatus, message: '', progress: null, version: '3.11.3', run: (job: { code: string; stdin: string }) => mockRun(job), stop: jest.fn() }),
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

// Python's one download, answered by the test instead of the internet.
let mockPackReady = false;
const mockEnsurePack = jest.fn(async () => true);
jest.mock('@/studytools/code/runtimeCache', () => ({ packReady: () => mockPackReady, ensurePack: () => mockEnsurePack(), cancelPack: jest.fn() }));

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
/** Presses the innermost thing that says exactly these words. */
const pressText = (r: ReactTestRenderer, words: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).trim().endsWith(words)).slice(-1)[0];
  if (!node) throw new Error(`nothing says "${words}"`);
  act(() => {
    node.props.onPress();
  });
};
const pressRun = async (r: ReactTestRenderer) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && /^Run( again)?$/.test(textOf(n).trim()))[0];
  await act(async () => {
    node.props.onPress();
    await new Promise((res) => setTimeout(res, 0));
  });
};
/** What Python prints for `x = 2` then `print(x)` when it runs under the step recorder. */
const MARKED = (o: object) => `@@ollie-step@@${JSON.stringify(o)}`;
const TRACED = [MARKED({ l: 1, f: '<module>', v: {}, d: 2 }), MARKED({ l: 2, f: '<module>', v: { x: '2' }, d: 2 }), '2', MARKED({ l: 0, f: '<module>', v: { x: '2' }, d: 2, r: 'None' })];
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
  mockPackReady = false;
  mockEnsurePack.mockClear();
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

/** Pushes a language's cartridge into the computer, as the shelf on the home does, and starts with an empty page. */
const startEmpty = async (language: string) => {
  mockParams = { language };
  const r = render(<CodeNew />);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 5));
  });
  return r;
};

describe('home', () => {
  it('greets a new student with the six cartridges and the tasks, and nothing to clutter them', () => {
    const r = render(<CodePlaygroundHome />);
    const text = screenText(r);
    for (const t of ['Hello! Pick a cartridge.', 'Start your first program', 'Coding tasks', '0 of 10 Python tasks solved']) expect(text).toContain(t);
    expect(text).not.toContain('Your programs');
    for (const name of ['Python', 'JavaScript', 'Web page', 'C', 'C++', 'SQL']) expect(r.root.findAll((n) => String(n.props.accessibilityLabel).startsWith(`New ${name} program`) && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
  });

  it('takes the chosen cartridge to the next page', () => {
    const r = render(<CodePlaygroundHome />);
    pressLabel(r, 'New SQL program');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-new', params: { language: 'sql' } });
  });

  it('shows the latest program on the screen, and opens it', () => {
    newProgram('py-hello');
    const newest = newProgram('js-hello');
    const r = render(<CodePlaygroundHome />);
    const text = screenText(r);
    expect(text).toContain('Start something new');
    expect(text).toContain('Hello, JavaScript');
    expect(text).toMatch(/\d+ lines, saved/);
    pressLabel(r, 'Open Hello, JavaScript');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { program: newest } });
  });

  it('lists the programs, opens one and deletes one after asking', () => {
    const a = newProgram('py-hello');
    act(() => {
      useCodeStore.getState().rename(a, 'My marks');
    });
    const b = newProgram('js-hello');
    useCodeStore.setState((s) => ({ programs: { ...s.programs, [b]: { ...s.programs[b], updatedAt: Date.now() + 60_000 } } }));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const r = render(<CodePlaygroundHome />);
    expect(screenText(r)).toContain('Your programs');
    pressLabel(r, 'Open My marks');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { program: a } });

    pressLabel(r, 'Delete My marks');
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => {
      buttons.find((x) => x.text === 'Delete')?.onPress?.();
    });
    expect(useCodeStore.getState().programs[a]).toBeUndefined();
  });

  it('sorts the programs by name on request', () => {
    ['Zebra', 'Mango', 'Apple'].forEach((n, i) => {
      const id = newProgram('py-hello');
      act(() => {
        useCodeStore.getState().rename(id, n);
      });
      useCodeStore.setState((s) => ({ programs: { ...s.programs, [id]: { ...s.programs[id], updatedAt: Date.now() + (3 - i) * 60_000 } } }));
    });
    const r = render(<CodePlaygroundHome />);
    // Only the rows can be deleted, so their order is the order of the list.
    const order = () => [...new Set(r.root.findAll((n) => /^Delete /.test(String(n.props.accessibilityLabel)) && typeof n.props.onPress === 'function').map((n) => String(n.props.accessibilityLabel).slice(7)))];
    expect(order()).toEqual(['Zebra', 'Mango', 'Apple']);
    pressLabel(r, 'Sort');
    pressText(r, 'Name, A to Z');
    expect(order()).toEqual(['Apple', 'Mango', 'Zebra']);
  });
});

describe('a new program', () => {
  it('asks for a cartridge when none was chosen', () => {
    expect(screenText(render(<CodeNew />))).toContain('Pick a cartridge. I will start it up.');
  });

  it('starts the language, then opens an empty page in place of itself', async () => {
    const r = await startEmpty('python');
    expect(screenText(r)).toContain('Easy to read');
    pressText(r, 'Start with an empty page');
    const made = sortedPrograms(useCodeStore.getState().programs);
    expect(made).toHaveLength(1);
    expect(made[0].files).toEqual([{ name: 'main.py', content: '' }]);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { program: made[0].id } });
  });

  it('gives C++ the lines it cannot do without, and says what it cannot run', async () => {
    const r = await startEmpty('cpp');
    expect(screenText(r)).toContain('not available yet');
    pressText(r, 'Start with an empty page');
    const made = sortedPrograms(useCodeStore.getState().programs)[0];
    expect(made.files[0].name).toBe('main.cpp');
    expect(made.files[0].content).toContain('int main()');
  });

  it('starts from an example, with its input', async () => {
    pressLabel(await startEmpty('python'), 'Ask a question');
    expect(sortedPrograms(useCodeStore.getState().programs)[0].input).toBe('Amina\n78');
  });

  it('carries on with an untouched page instead of adding a copy, but not once it was edited', async () => {
    pressText(await startEmpty('python'), 'Start with an empty page');
    pressText(await startEmpty('python'), 'Start with an empty page');
    const all = sortedPrograms(useCodeStore.getState().programs);
    expect(all).toHaveLength(1);
    act(() => {
      useCodeStore.getState().updateFile(all[0].id, 'main.py', 'print("mine")');
    });
    pressText(await startEmpty('python'), 'Start with an empty page');
    expect(sortedPrograms(useCodeStore.getState().programs)).toHaveLength(2);
  });

  it('says so when the phone is full', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    for (let i = 0; i < MAX_PROGRAMS; i += 1) useCodeStore.getState().create({ language: 'python', name: `Mine ${i}`, files: [{ name: 'main.py', content: `print(${i})` }] });
    pressText(await startEmpty('python'), 'Start with an empty page');
    expect(alert).toHaveBeenCalledWith(expect.any(String), expect.stringContaining(String(MAX_PROGRAMS)));
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('editor: text languages', () => {
  it('shows the name, the code and an output panel that says what to do', () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    const text = screenText(r);
    expect(text).toContain('Hello, Python');
    expect(text).toContain('main.py');
    expect(text).toContain('Output');
    expect(byLabel(r, 'Answers for the program')).toBeUndefined();
  });

  it('runs the code and shows what it printed, in plain words', async () => {
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ok(['Hello, Scholar', '40'], 12);
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('Hello, Scholar');
    expect(text).toContain('40');
    expect(text).toContain('Finished');
    expect(text).toContain('Run again');
  });

  it('tells a program that printed nothing how to print', async () => {
    mockParams = { program: newProgram('js-hello') };
    mockRun = async () => ok([]);
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(screenText(r)).toContain('console.log()');
  });

  it('shows an error with the line, a tip, and a way to ask Ollie', async () => {
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ({ ok: false, lines: [], ms: 5, error: { name: 'NameError', message: "name 'x' is not defined", line: 3 } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('A bug on line 3');
    expect(text).toContain("NameError: name 'x' is not defined");
    pressText(r, 'Ask Ollie');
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

  it('asks before downloading Python the first time, and runs the program when it has arrived', async () => {
    useCodeStore.setState({ pythonNoticeSeen: false });
    mockParams = { program: newProgram('py-hello') };
    const run = jest.fn(async () => ok(['hi']));
    mockRun = run;
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(screenText(r)).toContain('Python needs a download');
    expect(screenText(r)).toContain('12 MB');
    expect(mockEnsurePack).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();

    await act(async () => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n) === 'Get Python')[0].props.onPress();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(screenText(r)).toContain('Python is ready');
    await act(async () => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n) === 'Start coding')[0].props.onPress();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(useCodeStore.getState().pythonNoticeSeen).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
    expect(screenText(r)).toContain('hi');
  });

  it('can be left without downloading anything, or for JavaScript', async () => {
    useCodeStore.setState({ pythonNoticeSeen: false });
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    pressLabel(r, 'Use JavaScript instead');
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/study-tools/code-new', params: { language: 'javascript' } });
    expect(useCodeStore.getState().pythonNoticeSeen).toBe(false);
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
    expect(screenText(r)).toContain('could not start');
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

  it('shows what the page says only once it says something, and lets you clear it', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('Your page says');
    message({ type: 'console', level: 'log', text: 'hello' });
    message({ type: 'pageerror', message: 'boom' });
    expect(screenText(r)).toContain('Your page says');
    expect(screenText(r)).toContain('hello');
    pressText(r, 'Clear');
    expect(screenText(r)).not.toContain('Your page says');
    expect(screenText(r)).not.toContain('boom');
  });

  it('tells you when the page is out of date, and Run brings it up to date', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('Changed. Press Run');
    act(() => {
      byLabel(r, 'Code editor, index.html').props.onChangeText('<h1>Changed</h1>');
    });
    expect(screenText(r)).toContain('Changed. Press Run');
    const run = r.root.findAll((n) => typeof n.props.onPress === 'function' && /^Run( again)?$/.test(textOf(n).trim()))[0];
    act(() => {
      run.props.onPress();
    });
    expect(screenText(r)).not.toContain('Changed. Press Run');
    expect(mockSandbox.html).toContain('<h1>Changed</h1>');
  });

  it('pays the run reward only for a page the student ran, not for opening it', () => {
    mockParams = { program: newProgram('web-hello') };
    const r = render(<CodeEditorRoute />);
    const before = useUserStore.getState().totalXp;
    message({ type: 'loaded', ms: 3 });
    expect(useUserStore.getState().totalXp).toBe(before);
    const run = r.root.findAll((n) => typeof n.props.onPress === 'function' && /^Run( again)?$/.test(textOf(n).trim()))[0];
    act(() => {
      run.props.onPress();
    });
    message({ type: 'loaded', ms: 4 });
    expect(useUserStore.getState().totalXp).toBe(before + 5);
  });
});

describe('C and C++', () => {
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
    await pressRun(r);
    const text = screenText(r);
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
    expect(text).not.toContain('are imitated here');
    act(() => {
      r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('How this ran here'))[0].props.onPress();
    });
    expect(screenText(r)).toContain('new and delete are imitated here');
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
    expect(text).toContain('Fix line 5');
    expect(text).toContain('Null pointers cannot be compared or tested here');
    expect(text).not.toContain('NotAvailable');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('SQL', () => {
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
    expect(screenText(r)).toContain('SQLite');
    expect(byLabel(r, 'Answers for the program')).toBeUndefined();
    await pressRun(r);
    const text = screenText(r);
    for (const t of ['name', 'mark', 'Neba', '91', 'Amina', 'NULL', '3 rows', 'Finished']) expect(text).toContain(t);
  });

  it('says how many rows were left out, and explains a missing table', async () => {
    const id = useCodeStore.getState().create({ language: 'sql', files: [{ name: 'query.sql', content: 'SELECT * FROM students;' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 1, tables: [{ columns: ['x'], rows: [[1]], truncated: true, total: 500 }], error: { name: 'SQLError', message: 'no such table: students' } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('A bug');
    expect(text).toContain('no such table: students');
    expect(text).toContain('CREATE TABLE and INSERT');
  });
});

describe('showing where it went wrong', () => {
  it('marks the line with a bug, and forgets it once the code is changed', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'x = 1\nprint(undefined_name)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'NameError', message: "name 'undefined_name' is not defined", line: 2 } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(screenText(r)).toContain('A bug on line 2');
    const marked = () => r.root.findAll((n) => n.props.errorLine !== undefined && n.props.errorLine !== null).map((n) => n.props.errorLine);
    expect(marked()).toContain(2);
    act(() => {
      byLabel(r, 'Code editor, main.py').props.onChangeText('x = 1\nprint(x)\n');
    });
    expect(marked()).toEqual([]);
  });

  it('names the word that was probably meant', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'total = 5\nprint(totl)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'NameError', message: "name 'totl' is not defined", line: 2 } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    expect(screenText(r)).toMatch(/totl.*total/);
  });

  it('cheers when the bug is gone, but not for a run that never had one', async () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    mockRun = async () => ok(['hi']);
    await pressRun(r);
    expect(screenText(r)).not.toContain('Bug gone');
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'NameError', message: "name 'q' is not defined", line: 1 } });
    await pressRun(r);
    mockRun = async () => ok(['hi']);
    await pressRun(r);
    expect(screenText(r)).toContain('Bug gone. Well spotted!');
  });

  it('says why a loop never ended, by the name it waits on', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'n = 1\nwhile n < 20:\n    print(n)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [{ stream: 'out', text: '1' }], ms: 10_000, timedOut: true, error: { name: 'TimeoutError', message: 'too long' } });
    const r = render(<CodeEditorRoute />);
    await pressRun(r);
    const text = screenText(r);
    expect(text).toContain('This loop never ends');
    expect(text).toMatch(/\bn\b/);
    expect(text).not.toContain('TimeoutError');
  });

  it('offers a button that goes to the line that went wrong, only while that line is marked', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'x = 1\nprint(undefined_name)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 3, error: { name: 'NameError', message: "name 'undefined_name' is not defined", line: 2 } });
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('Fix line');
    await pressRun(r);
    pressText(r, 'Fix line 2');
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
    expect(render(<CodeEditorRoute />).root.findAll((n) => n.props.accessibilityLabel === 'Ask Ollie about this code').length).toBeGreaterThan(0);
  });
});

describe('the output card', () => {
  it('copies exactly what the program printed', async () => {
    mockParams = { program: newProgram('py-hello') };
    mockRun = async () => ok(['Hello, Scholar', '40']);
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('Copy');
    await pressRun(r);
    await act(async () => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'Copy' && typeof n.props.onPress === 'function')[0].props.onPress();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Hello, Scholar\n40');
    expect(screenText(r)).toContain('Copied');
  });

  it('has nothing to copy for a program that printed nothing', async () => {
    mockParams = { program: newProgram('py-hello') };
    const r = render(<CodeEditorRoute />);
    mockRun = async () => ok([]);
    await pressRun(r);
    expect(screenText(r)).toContain('print()');
    expect(screenText(r)).not.toContain('Copy');
  });

  it('offers slow motion for Python that worked, and steps through the real run', async () => {
    const id = useCodeStore.getState().create({ language: 'python', files: [{ name: 'main.py', content: 'x = 2\nprint(x)\n' }] })!;
    mockParams = { program: id };
    mockRun = async () => ok(['2']);
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).not.toContain('Slow motion');
    await pressRun(r);
    // What Python itself says when the program is run under the step recorder.
    mockRun = async () => ok(TRACED);
    await act(async () => {
      r.root.findAll((n) => n.props.accessibilityLabel === 'Slow motion' && typeof n.props.onPress === 'function')[0].props.onPress();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(screenText(r)).toContain('Step 1 of 2');
    expect(screenText(r)).toContain('x starts at 2.');
    pressLabel(r, 'Next step');
    expect(screenText(r)).toContain('Step 2 of 2');
    expect(screenText(r)).toContain('It prints 2.');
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
    expect(byLabel(r, 'Type Parentheses')).toBeDefined();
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
    for (const t of ['Small', 'Medium', 'Large']) expect(rows.some((x) => x.includes(t))).toBe(true);
    await tap('Large');
    expect(useCodeStore.getState().textSize).toBe('large');
    // Choosing the same size again is allowed and changes nothing; a new choice replaces it.
    pressLabel(r, 'More options');
    await tap('Text size: Large');
    await tap('Small');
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
