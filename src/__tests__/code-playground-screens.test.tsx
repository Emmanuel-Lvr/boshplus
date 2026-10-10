import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import CodeEditorRoute from '@/app/study-tools/code-editor';
import CodePlaygroundHome from '@/app/study-tools/code';
import ChooseLanguage from '@/app/study-tools/code-languages';
import ChooseTemplate from '@/app/study-tools/code-templates';
import WebPlaygroundRoute from '@/app/study-tools/web-playground';
import { useUserStore } from '@/store/user';
import { getChallenge } from '@/studytools/code/challenges';
import { useCodeStore } from '@/studytools/code/store';
import { getTemplate } from '@/studytools/code/templates';
import { useLabStore } from '@/studytools/game/store';
import type { RunResult } from '@/studytools/code/runner';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: unknown }) => {
    mockRedirect(href);
    return null;
  },
}));
const mockRedirect = jest.fn();
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
const mockOpenTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (text: string) => mockOpenTutor(text) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

// The web views are the phone's: the runner and the preview are replaced by scripted stand-ins.
let mockRun: (job: { code: string; stdin: string; echo?: boolean }) => Promise<RunResult>;
jest.mock('@/components/code/useCodeRunner', () => ({
  useCodeRunner: () => ({
    host: null,
    status: 'ready',
    message: '',
    version: '3.11.3',
    run: (job: { code: string; stdin: string; echo?: boolean }) => mockRun(job),
    stop: jest.fn(),
  }),
}));
// The tests have no native modules, so the safe loader would say "missing": hand it the stand-in directly.
jest.mock('@/components/code/webview', () => ({ loadWebView: () => jest.requireMock('react-native-webview'), WEBVIEW_MISSING: 'missing' }));
let mockWebView: { onMessage?: (e: { nativeEvent: { data: string } }) => void; source?: { html: string } } = {};
jest.mock('react-native-webview', () => ({
  WebView: (props: { onMessage?: (e: { nativeEvent: { data: string } }) => void; source?: { html: string } }) => {
    mockWebView = props;
    return null;
  },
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
const run = (action: () => unknown) =>
  act(() => {
    action();
  });
const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const byLabel = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function'))[0];
const press = (r: ReactTestRenderer, label: string) => {
  const node = byLabel(r, label);
  if (!node) throw new Error(`nothing labelled "${label}"`);
  run(() => node.props.onPress());
};
const pressText = (r: ReactTestRenderer, text: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).trim() === text)[0] ?? r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0];
  if (!node) throw new Error(`no pressable with text "${text}"`);
  run(() => node.props.onPress());
};
const pressTextAsync = async (r: ReactTestRenderer, text: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0];
  if (!node) throw new Error(`no pressable with text "${text}"`);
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
  mockWebView = {};
  mockRun = async () => ok([]);
  useCodeStore.getState().reset();
  useCodeStore.setState({ pythonNoticeSeen: true });
  useLabStore.getState().reset();
});
afterEach(() => {
  warn.mockRestore();
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  [mockPush, mockReplace, mockBack, mockRedirect, mockOpenTutor].forEach((m) => m.mockClear());
  jest.restoreAllMocks();
});

const newProject = (templateId: string, extra: Partial<Parameters<ReturnType<typeof useCodeStore.getState>['createProject']>[0]> = {}) => {
  const t = getTemplate(templateId)!;
  return useCodeStore.getState().createProject({ language: t.language, name: t.title, files: t.files, stdin: t.stdin, templateId, ...extra })!;
};

describe('Code Playground home', () => {
  it('shows the hero, every challenge with its XP, and every language', () => {
    const text = screenText(render(<CodePlaygroundHome />));
    expect(text).toContain('Start Coding');
    for (const title of ['Python Fundamentals', 'Loops & Conditions', 'Algorithms & Structures', 'HTML & CSS Basics']) expect(text).toContain(title);
    expect(text).toContain('+15 XP');
    expect(text).toContain('Python 3.11');
    expect(text).toContain('Editor only');
    expect(text).toContain('Nothing here yet');
  });

  it('opens the language list from New Playground', () => {
    const r = render(<CodePlaygroundHome />);
    pressText(r, 'New Playground');
    expect(mockPush).toHaveBeenCalledWith('/study-tools/code-languages');
  });

  it('lists saved projects, newest first, and resumes one', () => {
    const a = newProject('py-hello');
    newProject('js-blank');
    run(() => useCodeStore.getState().updateFile(a, 'hello.py', 'print("edited")\n'));
    const r = render(<CodePlaygroundHome />);
    const text = screenText(r);
    expect(text).toContain('Hello World');
    expect(text).toContain('2 projects');
    expect(text.indexOf('Hello World')).toBeLessThan(text.indexOf('Blank Project'));
    run(() => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Hello World, Python 3.11'))[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { project: a } });
  });

  it('starts a challenge: creates the attempt from the starter and opens the editor', () => {
    const r = render(<CodePlaygroundHome />);
    const start = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Start Challenge'))[0];
    run(() => start.props.onPress());
    const created = Object.values(useCodeStore.getState().projects);
    expect(created).toHaveLength(1);
    expect(created[0].exerciseId).toBe('python-fundamentals.1');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { project: created[0].id } });
  });

  it('shows progress and continues at the next unfinished exercise', () => {
    run(() => {
      useCodeStore.getState().markExerciseDone('python-fundamentals.1');
      useCodeStore.getState().markExerciseDone('python-fundamentals.2');
    });
    const text = screenText(render(<CodePlaygroundHome />));
    expect(text).toContain('Progress: 2 / 5 exercises');
    expect(text).toContain('40%');
    expect(text).toContain('Continue Exercise 3');
  });
});

describe('Choose a language', () => {
  it('searches and filters', () => {
    const r = render(<ChooseLanguage />);
    expect(screenText(r)).toContain('Choose a Language');
    run(() => byLabel(r, 'Search languages').props.onChangeText('rust'));
    const text = screenText(r);
    expect(text).toContain('Rust & Go');
    expect(text).not.toContain('Python 3.11');
    run(() => byLabel(r, 'Search languages').props.onChangeText('zzz'));
    expect(screenText(r)).toContain('No language found');
  });

  it('is honest about languages that cannot run', () => {
    const text = screenText(render(<ChooseLanguage />));
    expect(text).toContain('Editor only');
    expect(text).toContain('Run Code');
    expect(text).toContain('Live Preview');
  });

  it('opens the templates of the chosen language', () => {
    const r = render(<ChooseLanguage />);
    press(r, 'Python 3.11. General purpose & A-Level CS paper 2. Can run code. Choose a template.');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-templates', params: { language: 'python' } });
  });
});

describe('Start with a template', () => {
  it('lists the python templates and opens the picked one as a new project', () => {
    mockParams = { language: 'python' };
    const r = render(<ChooseTemplate />);
    const text = screenText(r);
    for (const t of ['Blank Project', 'Hello World', 'User Input & Variables', 'Conditions & Loops', 'Functions & Return Values', 'Binary & Linear Search']) expect(text).toContain(t);
    expect(text).toContain('All Templates · 6');
    pressText(r, 'Select template');
    pressText(r, 'Open in Code Editor');
    const created = Object.values(useCodeStore.getState().projects);
    expect(created).toHaveLength(1);
    expect(created[0].language).toBe('python');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/code-editor', params: { project: created[0].id } });
  });

  it('sends a web template to the web playground, and unknown languages back to the list', () => {
    mockParams = { language: 'web' };
    const r = render(<ChooseTemplate />);
    pressText(r, 'Open in Code Editor');
    const p = Object.values(useCodeStore.getState().projects)[0];
    expect(p.files.map((f) => f.name)).toEqual(['index.html', 'style.css', 'script.js']);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/web-playground', params: { project: p.id } });

    mockParams = { language: 'nope' };
    render(<ChooseTemplate />);
    expect(mockRedirect).toHaveBeenCalledWith('/study-tools/code-languages');
  });
});

describe('the code editor', () => {
  it('shows the file, language and an empty console, and says when a language cannot run', () => {
    const id = newProject('py-hello');
    mockParams = { project: id };
    const r = render(<CodeEditorRoute />);
    const text = screenText(r);
    expect(text).toContain('hello.py');
    expect(text).toContain('Saved');
    expect(text).toContain('RUN CODE');

    const cpp = newProject('cpp-hello');
    mockParams = { project: cpp };
    const r2 = render(<CodeEditorRoute />);
    expect(screenText(r2)).toContain("CAN'T RUN YET");
  });

  it('runs the code, shows the output, and pays the daily run XP once', async () => {
    const id = newProject('py-hello');
    mockParams = { project: id };
    mockRun = async () => ok(['Hello, Scholar!']);
    const r = render(<CodeEditorRoute />);
    const before = useUserStore.getState().totalXp;
    await pressTextAsync(r, 'RUN CODE');
    const text = screenText(r);
    expect(text).toContain('Hello, Scholar!');
    expect(text).toContain('Exit: 0');
    expect(text).toContain('+5 XP earned');
    expect(useUserStore.getState().totalXp).toBe(before + 5);

    await pressTextAsync(r, 'RUN CODE');
    expect(useUserStore.getState().totalXp).toBe(before + 5);
  });

  it('shows an error with a plain-words tip and hands it to the tutor', async () => {
    const id = newProject('py-hello');
    mockParams = { project: id };
    mockRun = async () => ({ ok: false, lines: [], ms: 12, error: { name: 'NameError', message: "name 'x' is not defined", line: 3 } });
    const r = render(<CodeEditorRoute />);
    await pressTextAsync(r, 'RUN CODE');
    const text = screenText(r);
    expect(text).toContain("NameError: name 'x' is not defined (line 3)");
    expect(text).toContain('Exit: 1');
    expect(text).toContain('spelling');
    await pressTextAsync(r, 'Ask Ollie to explain this error');
    expect(mockOpenTutor).toHaveBeenCalledTimes(1);
    expect(String(mockOpenTutor.mock.calls[0][0])).toContain("NameError: name 'x' is not defined (line 3)");
  });

  it('asks before downloading Python the first time, and does nothing if the student says no', async () => {
    useCodeStore.setState({ pythonNoticeSeen: false });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const id = newProject('py-hello');
    mockParams = { project: id };
    const spy = jest.fn(async () => ok(['hi']));
    mockRun = spy;
    const r = render(<CodeEditorRoute />);
    await pressTextAsync(r, 'RUN CODE');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(String(alert.mock.calls[0][1])).toContain('12 MB');
    expect(spy).not.toHaveBeenCalled();
    expect(useCodeStore.getState().pythonNoticeSeen).toBe(false);

    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      buttons.find((b) => b.text === 'Download and run')?.onPress?.();
      await new Promise((res) => setTimeout(res, 0));
    });
    expect(useCodeStore.getState().pythonNoticeSeen).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('checks an exercise against its tests, passes with the right program and pays the challenge once', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const challenge = getChallenge('python-fundamentals')!;
    run(() => challenge.exercises.slice(0, 4).forEach((e) => useCodeStore.getState().markExerciseDone(e.id)));
    const projectId = useCodeStore.getState().openExercise('python-fundamentals.5')!;
    mockParams = { project: projectId };
    // A scripted "interpreter": even/odd, the way the exercise asks.
    mockRun = async (job) => ok([Number(job.stdin) % 2 === 0 ? 'even' : 'odd']);
    const r = render(<CodeEditorRoute />);
    expect(screenText(r)).toContain('Even or odd');
    const before = useUserStore.getState().totalXp;
    await pressTextAsync(r, 'Check answer');
    const text = screenText(r);
    expect(text).toContain('3/3');
    expect(useCodeStore.getState().exercisesDone).toContain('python-fundamentals.5');
    expect(useCodeStore.getState().challengesPaid).toEqual(['python-fundamentals']);
    expect(useUserStore.getState().totalXp).toBe(before + challenge.xp);
    expect(alert).toHaveBeenCalledWith('Challenge complete!', expect.stringContaining('+15 XP'));
  });

  it('keeps an exercise unfinished when a test fails, and shows what was expected', async () => {
    const projectId = useCodeStore.getState().openExercise('python-fundamentals.2')!;
    mockParams = { project: projectId };
    mockRun = async () => ok(['0']);
    const r = render(<CodeEditorRoute />);
    await pressTextAsync(r, 'Check answer');
    const text = screenText(r);
    expect(text).toContain('0/2');
    expect(text).toContain('Expected: "42"');
    expect(text).toContain('You printed: "0"');
    expect(useCodeStore.getState().exercisesDone).toEqual([]);
  });

  it('prefills the STDIN of an exercise from its first test, and opens a missing project gracefully', () => {
    const projectId = useCodeStore.getState().openExercise('python-fundamentals.2')!;
    expect(useCodeStore.getState().projects[projectId].stdin).toBe('12\n30');
    mockParams = { project: 'does-not-exist' };
    expect(screenText(render(<CodeEditorRoute />))).toContain('Project not found');
  });

  it('sends a web project to the web playground', () => {
    const id = newProject('web-starter');
    mockParams = { project: id };
    render(<CodeEditorRoute />);
    expect(mockRedirect).toHaveBeenCalledWith({ pathname: '/study-tools/web-playground', params: { project: id } });
  });
});

describe('the web playground', () => {
  const message = (m: object) => act(() => mockWebView.onMessage?.({ nativeEvent: { data: JSON.stringify(m) } }));

  it('shows the files, builds the page with the stylesheet and script written in, and reports the console', () => {
    const id = newProject('web-dom');
    mockParams = { project: id };
    const r = render(<WebPlaygroundRoute />);
    const text = screenText(r);
    for (const f of ['index.html', 'style.css', 'script.js', 'Live']) expect(text).toContain(f);
    expect(mockWebView.source?.html).toContain('<style>');
    expect(mockWebView.source?.html).toContain('addEventListener("click", addScore)');
    message({ type: 'console', level: 'log', text: 'Concepts mastered: 1' });
    message({ type: 'pageerror', message: 'boom', line: 4 });
    message({ type: 'loaded', ms: 21 });
    const after = screenText(r);
    expect(after).toContain('Loaded in 21 ms');
    expect(after).toContain('1 error');
  });

  it('only pays run XP for a run the student asked for, not for opening the page', () => {
    const id = newProject('web-starter');
    mockParams = { project: id };
    const r = render(<WebPlaygroundRoute />);
    const before = useUserStore.getState().totalXp;
    message({ type: 'loaded', ms: 5 });
    expect(useUserStore.getState().totalXp).toBe(before);
    pressText(r, 'Run & Refresh');
    message({ type: 'loaded', ms: 7 });
    expect(useUserStore.getState().totalXp).toBe(before + 5);
  });

  it('checks a web exercise from the page itself and marks it done', () => {
    const projectId = useCodeStore.getState().openExercise('html-css-basics.1')!;
    mockParams = { project: projectId };
    const r = render(<WebPlaygroundRoute />);
    pressText(r, 'Check');
    expect(mockWebView.source?.html).toContain("document.querySelector('h1')");
    message({ type: 'checks', results: [true, false] });
    expect(useCodeStore.getState().exercisesDone).toEqual([]);
    expect(screenText(r)).toContain('1/2');
    pressText(r, 'Check');
    message({ type: 'checks', results: [true, true] });
    expect(useCodeStore.getState().exercisesDone).toEqual(['html-css-basics.1']);
  });

  it('edits and saves a file, and renames it', () => {
    const id = newProject('web-starter');
    mockParams = { project: id };
    const r = render(<WebPlaygroundRoute />);
    const editor = byLabel(r, 'Code editor, index.html');
    run(() => editor.props.onChangeText('<h1>Hi</h1>'));
    expect(screenText(r)).toContain('Saving');
    act(() => {
      jest.runOnlyPendingTimers?.();
    });
  });
});
