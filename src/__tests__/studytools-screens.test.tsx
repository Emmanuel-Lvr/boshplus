import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import CalculatorScreen from '@/app/study-tools/calculator';
import ChemistryScreen from '@/app/study-tools/chemistry';
import ElementScreen from '@/app/study-tools/element';
import FormulaScreen from '@/app/study-tools/formula';
import FormulasScreen from '@/app/study-tools/formulas';
import GraphScreen from '@/app/study-tools/graph';
import StudyToolsHome from '@/app/study-tools/index';
import PeriodicTableScreen from '@/app/study-tools/periodic-table';
import UnitConverterScreen from '@/app/study-tools/unit-converter';
import { useAcademicStore } from '@/store/academic';
import { FORMULAS } from '@/studytools/formulas/data';
import { searchFormulas } from '@/studytools/formulas/search';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { filterTools, TOOLS } from '@/studytools/tools';
import { searchElements } from '@/studytools/chemistry/search';
import { ELEMENTS } from '@/studytools/chemistry/elements';
import { LANGUAGES } from '@/studytools/code/languages';
import { questsFor } from '@/studytools/game/lab';
import { UNIT_CATEGORIES } from '@/studytools/units/data';
import { questToolHref, startsAWord, sumAnswer, TRY_SEARCHES } from '@/components/studytools/ToolSearch';
import { dayKey } from '@/lib/progress';

const mockPush = jest.fn();
const mockDismissTo = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
const mockCopy = jest.fn(async (_text: string) => true);

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack, dismissTo: mockDismissTo, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));
// The scaffold pulls in the floating navigation; what matters here is its header and its content.
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn() }));
const mockOpenTutor = jest.fn();
jest.mock('@/lib/tutor-handoff', () => ({ openTutorWith: (text: string) => mockOpenTutor(text) }));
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
/** Runs an action inside act and discards what it returns: the persisted store's setters return a promise, which act would wait for. */
const run = (action: () => unknown) =>
  act(() => {
    action();
  });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const screenText = (r: ReactTestRenderer) => textOf(r.root);
const byLabel = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function'))[0];
const press = (r: ReactTestRenderer, label: string) => {
  const node = byLabel(r, label);
  if (!node) throw new Error(`nothing labelled "${label}"`);
  run(() => node.props.onPress());
};
const type = (r: ReactTestRenderer, label: string, value: string) => {
  const node = byLabel(r, label);
  if (!node) throw new Error(`no input labelled "${label}"`);
  run(() => node.props.onChangeText(value));
};
const pressableText = (r: ReactTestRenderer, text: string) => {
  const node = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(text))[0];
  if (!node) throw new Error(`no pressable with text "${text}"`);
  run(() => node.props.onPress());
};

/** An icon name the app's font does not have renders as an empty box; the Icon component only warns. Fail on that. */
let iconWarnings: string[] = [];
let warn: ReturnType<typeof jest.spyOn>;

beforeEach(() => {
  iconWarnings = [];
  warn = jest.spyOn(console, 'warn').mockImplementation((...args: unknown[]) => {
    const message = String(args[0]);
    if (message.includes('[Icon] Unknown')) iconWarnings.push(message);
  });
  mockParams = {};
  useStudyToolsStore.getState().reset();
  useAcademicStore.setState({ profile: { path: 'GCE_AL', subjects: ['al-math'] } });
});
afterEach(() => {
  warn.mockRestore();
  expect(iconWarnings).toEqual([]);
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  mockPush.mockClear();
  mockReplace.mockClear();
  mockBack.mockClear();
  mockCopy.mockClear();
});

describe('Study Tools home', () => {
  const tile = (r: ReactTestRenderer, title: string) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`${title}.`) && typeof n.props.onPress === 'function')[0];

  it('shows the header and every tool as a tile, each named with what it does', () => {
    const r = render(<StudyToolsHome />);
    expect(screenText(r)).toContain('Study Tools');
    for (const t of TOOLS) expect(tile(r, t.title).props.accessibilityLabel).toContain(t.description);
    expect(byLabel(r, 'See all your progress')).toBeDefined();
  });

  it('has a working back button', () => {
    const r = render(<StudyToolsHome />);
    press(r, 'Go back');
    expect(mockBack).toHaveBeenCalled();
  });

  it('opens each tool from its tile', () => {
    const r = render(<StudyToolsHome />);
    for (const t of TOOLS) {
      run(() => tile(r, t.title).props.onPress());
      expect(mockPush).toHaveBeenLastCalledWith(t.href);
    }
  });

  it('shows one true fact on the tiles, worked out from the data', () => {
    const text = screenText(render(<StudyToolsHome />));
    for (const fact of [`${ELEMENTS.length} ELEMENTS`, String(FORMULAS.length), `${UNIT_CATEGORIES.length} TYPES`, `${LANGUAGES.length} LANGUAGES RUN`, 'BASIC & SCIENTIFIC', 'Sodium', '= 18.02 g/mol']) expect(text).toContain(fact);
  });

  it('fades the tools outside a category without taking them away, with a count on each chip', () => {
    const r = render(<StudyToolsHome />);
    const text = screenText(r);
    for (const label of ['All · 8', 'Mathematics · 3', 'Chemistry · 3', 'Physics · 2', 'Engineering · 2', 'Coding · 1', 'General · 3']) expect(text).toContain(label);
    press(r, 'Chemistry · 3');
    expect(tile(r, 'Periodic Table').props.accessibilityLabel).not.toContain('Not in this category');
    expect(tile(r, 'Chemistry Toolkit').props.accessibilityLabel).not.toContain('Not in this category');
    expect(tile(r, 'Graph Plotter').props.accessibilityLabel).toContain('Not in this category');
    const strip = r.root.findAll((n) => n.props.accessibilityLabel === 'Tool categories' && n.props.horizontal === true);
    expect(strip.length).toBeGreaterThan(0);
  });

  it('only shows Continue once a tool has been used, and opens it', () => {
    const r = render(<StudyToolsHome />);
    expect(screenText(r)).not.toContain('CONTINUE');
    run(() => {
      for (const id of ['formulas', 'graph'] as const) useStudyToolsStore.getState().markToolUsed(id);
    });
    press(r, 'Continue where you left off: Graph Plotter');
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools/graph');
  });

  it('searches tools, formulas and elements in groups, with an empty state and a clear button', () => {
    const r = render(<StudyToolsHome />);
    type(r, 'Search tools', 'molar');
    let text = screenText(r);
    expect(text).toContain('TOOLS · 1');
    expect(text).toContain('Chemistry Toolkit');
    expect(text).toContain('FORMULAS');
    expect(text).not.toContain('Graph Plotter');
    type(r, 'Search tools', 'zzzz');
    expect(screenText(r)).toContain('Nothing for “zzzz”');
    pressableText(r, 'Clear search');
    expect(byLabel(r, 'Search tools').props.value).toBe('');
    expect(tile(r, 'Graph Plotter')).toBeDefined();
  });

  it('opens a formula and an element straight from the results', () => {
    const r = render(<StudyToolsHome />);
    type(r, 'Search tools', 'Na');
    const sodium = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Sodium, Na') && typeof n.props.onPress === 'function')[0];
    run(() => sodium.props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/element', params: { number: '11' } });
    type(r, 'Search tools', 'quadratic');
    const first = searchFormulas({ query: 'quadratic', level: 'GCE_AL' })[0];
    const row = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`${first.name},`) && typeof n.props.onPress === 'function')[0];
    run(() => row.props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/formula', params: { id: first.id } });
  });

  it('matches formulas by the start of a word, and a one- or two-letter search as a whole word', () => {
    expect(startsAWord('discriminant nature of roots', 'na')).toBe(false);
    expect(startsAWord("ohm's law", 'ohm')).toBe(true);
    expect(startsAWord('molar mass', 'mass mol')).toBe(true);
    expect(startsAWord('ph of a solution', 'ph')).toBe(true);
    const r = render(<StudyToolsHome />);
    type(r, 'Search tools', 'Na');
    expect(screenText(r)).not.toContain('FORMULAS');
    expect(screenText(r)).toContain('ELEMENTS · 1');
  });

  it('answers a sum typed in the search, copies it and opens it in the calculator', async () => {
    const r = render(<StudyToolsHome />);
    type(r, 'Search tools', '2^10');
    expect(screenText(r)).toContain('ANSWER');
    expect(screenText(r)).toContain('= 1024');
    pressableText(r, 'COPY');
    await flush();
    expect(mockCopy).toHaveBeenCalledWith('1024');
    pressableText(r, 'OPEN IN CALCULATOR');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/calculator', params: { expr: '2^10' } });
    // ASCII * and / work too; a bare number or a word is not a sum.
    expect(sumAnswer('2*3+4', 'deg')).toBe(10);
    expect(sumAnswer('15 × 240 ÷ 100', 'deg')).toBe(36);
    expect(sumAnswer('42', 'deg')).toBeNull();
    expect(sumAnswer('-5', 'deg')).toBeNull();
    expect(sumAnswer('molar mass', 'deg')).toBeNull();
    expect(sumAnswer('5 ÷ 0', 'deg')).toBeNull();
  });

  it('suggests searches to a new student, each of which finds something', () => {
    const r = render(<StudyToolsHome />);
    press(r, 'Search for molar mass');
    expect(byLabel(r, 'Search tools').props.value).toBe('molar mass');
    expect(screenText(r)).toContain('Chemistry Toolkit');
    for (const s of TRY_SEARCHES) expect(sumAnswer(s, 'deg') !== null || filterTools({ query: s }).length + searchFormulas({ query: s }).length + searchElements(s).length > 0).toBe(true);
  });

  it('leaves the suggestions out once there is a tool to continue with', () => {
    run(() => useStudyToolsStore.getState().markToolUsed('graph'));
    const r = render(<StudyToolsHome />);
    expect(byLabel(r, 'Search for molar mass')).toBeUndefined();
    expect(screenText(r)).toContain('CONTINUE');
  });

  it('points out a quest that a search would help with today', () => {
    const quest = questsFor(dayKey()).find((q) => q.id !== 'trial')!;
    const tool = TOOLS.find((t) => t.href === questToolHref(quest.href))!;
    const r = render(<StudyToolsHome />);
    type(r, 'Search tools', tool.title);
    expect(screenText(r)).toContain(quest.title);
  });
});

describe('Scientific Calculator', () => {
  const keys = (r: ReactTestRenderer, ...labels: string[]) => labels.forEach((l) => press(r, l));

  it('adds, multiplies in the right order and shows the answer', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '2', 'Add', '3', 'Multiply', '4', 'Equals');
    expect(screenText(r)).toContain('14');
    expect(useStudyToolsStore.getState().history[0]).toMatchObject({ expression: '2+3×4', result: 14 });
  });

  it('handles brackets', () => {
    const r = render(<CalculatorScreen />);
    keys(r, 'Open bracket', '2', 'Add', '3', 'Close bracket', 'Multiply', '4', 'Equals');
    expect(screenText(r)).toContain('20');
  });

  it('shows a clear error for division by zero and carries on', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '5', 'Divide', '0', 'Equals');
    expect(screenText(r)).toContain('Cannot divide by zero.');
    // Delete the 0 and divide by 2 instead.
    keys(r, 'Delete', '2', 'Equals');
    expect(screenText(r)).toContain('2.5');
    expect(screenText(r)).not.toContain('Cannot divide by zero.');
  });

  it('has the scientific keys and uses the angle mode', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    keys(r, 'sin', '9', '0', 'Close bracket', 'Equals');
    expect(screenText(r)).toContain('1');
    // Radians change the answer.
    press(r, 'Angle mode: degrees. Tap to change.');
    expect(useStudyToolsStore.getState().calcAngle).toBe('rad');
    keys(r, 'Equals');
    expect(screenText(r)).toContain('0.893996663601');
  });

  it('takes the square root, the factorial and constants', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    keys(r, 'Square root', '1', '4', '4', 'Equals');
    expect(screenText(r)).toContain('12');
    keys(r, 'All clear', '5', 'Factorial', 'Equals');
    expect(screenText(r)).toContain('120');
  });

  it('copies the result and reuses an earlier one from the history', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals');
    press(r, 'Copy result');
    expect(mockCopy).toHaveBeenCalledWith('42');
    press(r, 'All clear');
    // The recent calculations are always on the page: no need to open anything.
    expect(screenText(r)).toContain('= 42');
    press(r, 'Use result 42');
    keys(r, 'Add', '1', 'Equals');
    expect(screenText(r)).toContain('43');
  });

  it('shows an answer as a fraction when asked', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '3', 'Divide', '4', 'Equals');
    press(r, 'Show answers as fractions');
    expect(screenText(r)).toContain('= 3/4');
  });
});

describe('Calculator in the arcade design', () => {
  const keys = (r: ReactTestRenderer, ...labels: string[]) => labels.forEach((l) => press(r, l));

  it('shows Ollie\'s strip, the display label and the recent calculations tray', () => {
    const text = screenText(render(<CalculatorScreen />));
    expect(text).toContain("Ollie's Lab");
    expect(text).toContain('ready');
    expect(text).toContain('BoshPlus Math');
    expect(text).toContain('Recent Calculations');
    expect(text).toContain('Need step-by-step breakdown?');
  });

  it('marks the = key with what a calculation pays, until the day is used up', () => {
    run(() => useLabStore.getState().reset());
    expect(screenText(render(<CalculatorScreen />))).toContain('+2 XP');
    run(() => {
      for (let i = 0; i < 20; i += 1) useLabStore.getState().record('calc', `${i}+${i}`);
    });
    expect(screenText(render(<CalculatorScreen />))).not.toContain('+2 XP');
  });

  it('shows = for an exact answer and ≈ for a rounded one', () => {
    const exact = render(<CalculatorScreen />);
    keys(exact, '6', 'Multiply', '7', 'Equals');
    expect(screenText(exact)).toContain('=');
    const rounded = render(<CalculatorScreen />);
    keys(rounded, '1', 'Divide', '3', 'Equals');
    expect(screenText(rounded)).toContain('≈');
  });

  it('brings the last answer back with ANS, and the tutor opens with the sum', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals');
    keys(r, 'All clear', 'Previous answer');
    expect(byLabel(r, 'Result so far: 42')).toBeDefined();
    keys(r, 'Ask the tutor to explain this calculation');
    expect(mockOpenTutor).toHaveBeenCalledWith(expect.stringContaining('step by step'));
  });

  it('has the design\'s scientific rows, with the rest of the keys on the second layer', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    for (const label of ['Second function', 'sin', 'cos', 'tan', 'Logarithm base 10', 'Natural logarithm', 'Square root', 'Squared', 'Power', 'Pi', 'Euler number', 'Reciprocal', 'Percent', 'Cubed', 'Nth root', 'Factorial', 'Absolute value']) expect(byLabel(r, label)).toBeDefined();
    press(r, 'Second function');
    for (const label of ['Inverse sin', 'Logarithm base 2', 'Ten to the power', 'E to the power', 'Hyperbolic sine', 'Hyperbolic cosine', 'Hyperbolic tangent', 'Remainder']) expect(byLabel(r, label)).toBeDefined();
  });
});

describe('Calculator comforts', () => {
  const keys = (r: ReactTestRenderer, ...labels: string[]) => labels.forEach((l) => press(r, l));

  it('shows the number being typed on the big line, not a stale 0', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '9');
    expect(byLabel(r, 'Result so far: 9')).toBeDefined();
    keys(r, 'Multiply');
    expect(byLabel(r, 'Result so far: 9')).toBeDefined();
    keys(r, '4', '5');
    expect(byLabel(r, 'Result so far: 405')).toBeDefined();
  });

  it('shows an error where the answer goes, and ignores a dangling operator on =', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '5', 'Divide', '0', 'Equals');
    expect(byLabel(r, 'Error: Cannot divide by zero.')).toBeDefined();
    keys(r, 'All clear', '8', 'Multiply', 'Equals');
    expect(screenText(r)).not.toContain('The expression ends too soon.');
    expect(byLabel(r, 'Result: 8. Tap to copy.')).toBeDefined();
  });

  it('copies the answer when it is tapped', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals');
    press(r, 'Result: 42. Tap to copy.');
    expect(mockCopy).toHaveBeenCalledWith('42');
  });

  it('offers the latest answers to use again with one tap', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals');
    press(r, 'Recent answer 42, from 6×7. Tap to use it.');
    keys(r, 'Add', '1', 'Equals');
    expect(byLabel(r, 'Result: 43. Tap to copy.')).toBeDefined();
  });

  it('clears everything when delete is held', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '1', '2', '3');
    const del = r.root.findAll((n) => n.props.accessibilityLabel === 'Delete' && typeof n.props.onLongPress === 'function')[0];
    run(() => del.props.onLongPress());
    expect(byLabel(r, 'No result yet')).toBeDefined();
  });

  it('remembers Basic or Scientific for next time', () => {
    const r = render(<CalculatorScreen />);
    expect(useStudyToolsStore.getState().calcMode).toBe('basic');
    pressableText(r, 'Scientific');
    expect(useStudyToolsStore.getState().calcMode).toBe('scientific');
    const again = render(<CalculatorScreen />);
    expect(byLabel(again, 'Square root')).toBeDefined();
  });
});

describe('Calculator editing and memory', () => {
  const keys = (r: ReactTestRenderer, ...labels: string[]) => labels.forEach((l) => press(r, l));

  it('moves the cursor to fix a digit in the middle of a sum', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '1', '2', 'Add', '3');
    keys(r, 'Move the cursor left', 'Move the cursor left', 'Move the cursor left', '5');
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Expression: 152+3').length).toBeGreaterThan(0);
    keys(r, 'Equals');
    expect(byLabel(r, 'Result: 155. Tap to copy.')).toBeDefined();
  });

  it('disables the arrows when there is nowhere to go', () => {
    const r = render(<CalculatorScreen />);
    expect(byLabel(r, 'Move the cursor left').props.disabled).toBe(true);
    keys(r, '7');
    expect(byLabel(r, 'Move the cursor left').props.disabled).toBe(false);
    expect(byLabel(r, 'Move the cursor right').props.disabled).toBe(true);
  });

  it('shows brackets that are still open, and "=" closes them', () => {
    const r = render(<CalculatorScreen />);
    keys(r, 'Open bracket', '2', 'Add', '3');
    expect(screenText(r)).toContain(')');
    keys(r, 'Equals');
    expect(byLabel(r, 'Result: 5. Tap to copy.')).toBeDefined();
  });

  it('repeats the last step when = is pressed again', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '2', 'Add', '3', 'Equals', 'Equals', 'Equals');
    expect(byLabel(r, 'Result: 11. Tap to copy.')).toBeDefined();
  });

  it('has memory keys that add, subtract, recall and clear', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '8', 'Multiply', '5', 'Equals');
    press(r, 'Add the number on screen to the memory');
    expect(useStudyToolsStore.getState().calcMemory).toBe(40);
    expect(byLabel(r, 'Memory holds 40')).toBeUndefined();
    keys(r, 'All clear', '1', '5');
    press(r, 'Take the number on screen from the memory');
    expect(useStudyToolsStore.getState().calcMemory).toBe(25);
    keys(r, 'All clear');
    press(r, 'Recall the memory');
    expect(byLabel(r, 'Result so far: 25')).toBeDefined();
    press(r, 'Clear the memory');
    expect(useStudyToolsStore.getState().calcMemory).toBe(0);
  });

  it('shows an M when the memory holds something', () => {
    run(() => useStudyToolsStore.getState().setCalcMemory(12));
    const r = render(<CalculatorScreen />);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Memory holds 12').length).toBeGreaterThan(0);
  });

  it('groups the digits of a long answer for reading, and copies them without the spaces', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '1', '2', '3', '4', '5', '6', '7', 'Add', '1', 'Equals');
    expect(screenText(r)).toContain('1\u2009234\u2009568');
    press(r, 'Result: 1234568. Tap to copy.');
    expect(mockCopy).toHaveBeenCalledWith('1234568');
  });

  it('has a second layer with hyperbolic functions and other logarithms that drops back after use', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    press(r, 'Second function');
    expect(byLabel(r, 'Hyperbolic sine')).toBeDefined();
    expect(byLabel(r, 'Logarithm base 2')).toBeDefined();
    press(r, 'Hyperbolic sine');
    expect(byLabel(r, 'Squared')).toBeDefined();
    expect(byLabel(r, 'Hyperbolic sine')).toBeUndefined();
  });
});

describe('Calculator opened from the toolbox', () => {
  it('starts with the sum already worked out', () => {
    mockParams = { expr: '15 × 240 ÷ 100' };
    const text = screenText(render(<CalculatorScreen />));
    expect(text).toContain('15×240÷100');
    expect(text).toContain('36');
  });

  it('ignores a missing or empty sum', () => {
    mockParams = { expr: '   ' };
    expect(screenText(render(<CalculatorScreen />))).toContain('0');
    mockParams = {};
    expect(screenText(render(<CalculatorScreen />))).not.toContain('Cannot');
  });
});

describe('every tool screen has its own icon in the header', () => {
  it('shows the tool icon beside the title', () => {
    const iconOf = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && n.props.importantForAccessibility === 'no' && n.props.accessibilityElementsHidden === true).length;
    // The calculator uses the arcade header, which has no tool icon.
    expect(iconOf(render(<CalculatorScreen />))).toBe(0);
    expect(iconOf(render(<GraphScreen />))).toBe(1);
    expect(iconOf(render(<ChemistryScreen />))).toBe(1);
    expect(iconOf(render(<UnitConverterScreen />))).toBe(1);
    expect(iconOf(render(<FormulasScreen />))).toBe(1);
    // The toolbox itself does not need one.
    expect(iconOf(render(<StudyToolsHome />))).toBe(0);
  });
});

describe('Periodic Table', () => {
  it('draws all 118 elements as buttons, shows the picked one in the spotlight and opens it', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    const cells = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && /, symbol [A-Z][a-z]?, atomic number \d+$/.test(n.props.accessibilityLabel) && typeof n.props.onPress === 'function');
    expect(cells).toHaveLength(118);
    // Tapping an element puts it in the spotlight under the table; its button then opens the page.
    run(() => cells.find((c) => c.props.accessibilityLabel.startsWith('Iron,'))!.props.onPress());
    expect(mockPush).not.toHaveBeenCalled();
    expect(screenText(r)).toContain('Iron (Ferrum)');
    expect(screenText(r)).toContain('2, 8, 14, 2');
    press(r, 'Add Iron to favourites');
    expect(useStudyToolsStore.getState().favoriteElements).toContain(26);
    pressableText(r, 'Open Iron Deep Dive');
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/element', params: { number: '26' } });
  });

  it('has the arcade header, the collection card and the table card', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    const text = screenText(r);
    expect(text).toContain('Arcade');
    expect(text).toContain('Quest Codex');
    expect(text).toContain('Discovered');
    expect(text).toContain('Swipe 18 Groups horizontally');
    expect(text).toContain('P1 – P7');
    expect(text).toContain('GRP');
  });

  it('shows an All chip and a count on every category chip, in the short names of the design', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    const text = screenText(r);
    expect(text).toContain('All (118)');
    for (const label of ['Alkali (6)', 'Alkaline Earth (6)', 'Transition Metals', 'Post-Transition', 'Metalloids', 'Nonmetals', 'Halogens', 'Noble Gases (7)', 'Lanthanides', 'Actinides']) expect(text).toContain(label);
    press(r, 'Noble gases, 7 elements');
    expect(screenText(r)).toContain('7 elements match');
    press(r, 'All elements, 118');
    expect(screenText(r)).not.toContain('7 elements match');
  });

  it('keeps the search behind the header icon, and searches by symbol, name and atomic number', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Search elements' && typeof n.props.onChangeText === 'function')).toHaveLength(0);
    press(r, 'Open search');
    type(r, 'Search elements', 'Fe');
    expect(screenText(r)).toContain('Iron');
    type(r, 'Search elements', 'sodium');
    expect(screenText(r)).toContain('No. 11');
    type(r, 'Search elements', '79');
    expect(screenText(r)).toContain('Gold');
    type(r, 'Search elements', 'qqqq');
    expect(screenText(r)).toContain('No element found');
  });

  it('opens the profile from the header avatar', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    press(r, 'Open your profile');
    // Back down to the tabs already underneath, rather than stacking a second copy of them on top of the toolbox.
    expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)/profile');
  });
});

describe('Element details', () => {
  it('shows the properties of an element', () => {
    mockParams = { number: '26' };
    const text = screenText(render(<ElementScreen />));
    for (const expected of ['Iron', 'Fe', 'Atomic number', '26', '55.845 u', '[Ar] 3d⁶ 4s²', '+2, +3', 'Solid', '7.874 g/cm³', '1538 °C', '2861 °C', 'Transition metal', 'd-block']) expect(text).toContain(expected);
  });

  it('has a favourite star, a practice button for that element and the molar mass shortcut', () => {
    mockParams = { number: '26' };
    const r = render(<ElementScreen />);
    press(r, 'Add Iron to favourites');
    expect(useStudyToolsStore.getState().favoriteElements).toEqual([26]);
    press(r, 'Remove Iron from favourites');
    expect(useStudyToolsStore.getState().favoriteElements).toEqual([]);
    pressableText(r, 'Practice Iron questions');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/trial', params: { element: '26' } });
    pressableText(r, 'Molar mass of Fe');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/chemistry', params: { formula: 'Fe' } });
  });

  it('shows the ions an element forms, and marks the ferromagnetic ones', () => {
    mockParams = { number: '26' };
    const text = screenText(render(<ElementScreen />));
    expect(text).toContain('Fe²⁺ · Fe³⁺');
    expect(text).toContain('Ferromagnetic');
    mockParams = { number: '11' };
    const sodium = screenText(render(<ElementScreen />));
    expect(sodium).toContain('Na⁺');
    expect(sodium).not.toContain('Ferromagnetic');
  });

  it('only works out neutrons once an isotope is given', () => {
    mockParams = { number: '26' };
    const r = render(<ElementScreen />);
    expect(screenText(r)).not.toContain('neutrons,');
    type(r, 'Mass number of the isotope', '56');
    expect(screenText(r)).toContain('Fe-56: 26 protons, 30 neutrons');
    type(r, 'Mass number of the isotope', '20');
    expect(screenText(r)).toContain('must be a whole number of at least 26');
  });

  it('is honest about elements with no standard atomic weight and estimated values', () => {
    mockParams = { number: '43' };
    const text = screenText(render(<ElementScreen />));
    expect(text).toContain('[98] u');
    expect(text).toContain('no standard atomic weight');
    mockParams = { number: '118' };
    const og = screenText(render(<ElementScreen />));
    expect(og).toContain('Not known');
    expect(og).toContain('predicted');
  });

  it('copes with a number that is not an element', () => {
    mockParams = { number: '500' };
    expect(screenText(render(<ElementScreen />))).toContain('Element not found');
    mockParams = {};
    expect(screenText(render(<ElementScreen />))).toContain('Element not found');
  });
});

describe('Unit Converter', () => {
  it('converts as you type, with the working shown', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in kilometre', '5');
    const text = screenText(r);
    expect(text).toContain('3.106855961 mi');
    expect(text).toContain('1 km = 0.6213711922 mi');
  });

  it('converts temperatures with the right offsets', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Temperature');
    type(r, 'Value in degree Celsius', '100');
    expect(screenText(r)).toContain('212 °F');
    expect(screenText(r)).toContain('°F = °C × 9/5 + 32');
    type(r, 'Value in degree Celsius', '-40');
    expect(screenText(r)).toContain('-40 °F');
  });

  it('swaps the units and carries the result across', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Temperature');
    type(r, 'Value in degree Celsius', '0');
    press(r, 'Swap the two units');
    // 0 °C = 32 °F, so the input is now 32 in °F.
    expect(byLabel(r, 'Value in degree Fahrenheit').props.value).toBe('32');
    expect(screenText(r)).toContain('0 °C');
  });

  it('explains an invalid number instead of guessing, and an impossible temperature', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in kilometre', '1.2.3');
    expect(screenText(r)).toContain('Use digits only');
    press(r, 'Temperature');
    type(r, 'Value in degree Celsius', '-500');
    expect(screenText(r)).toContain('below absolute zero');
  });

  it('clears the input and copies the result', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in kilometre', '10');
    press(r, 'Copy result');
    expect(mockCopy).toHaveBeenCalledWith('10 km = 6.213711922 mi');
    press(r, 'Clear the value');
    expect(byLabel(r, 'Value in kilometre').props.value).toBe('');
    expect(screenText(r)).toContain('Enter a number to convert.');
  });

  it('keeps electrical quantities apart', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Electrical');
    for (const q of ['Current', 'Voltage', 'Resistance', 'Charge', 'Capacitance']) expect(screenText(r)).toContain(q);
    press(r, 'Voltage');
    type(r, 'Value in volt', '11');
    expect(screenText(r)).toContain('kV');
  });

  it('opens on the category it was linked to', () => {
    mockParams = { category: 'mass' };
    const r = render(<UnitConverterScreen />);
    expect(byLabel(r, 'Value in kilogram')).toBeDefined();
  });

  it('shows the same value in other units, and switches the To unit when one is tapped', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in kilometre', '2');
    expect(screenText(r)).toContain('Quick target units');
    const metres = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Convert to metre:') && typeof n.props.onPress === 'function')[0];
    expect(metres.props.accessibilityLabel).toContain('2000 m');
    run(() => metres.props.onPress());
    expect(screenText(r)).toContain('2000');
  });

  it('shows the conversion quest and what a conversion pays', () => {
    run(() => useLabStore.getState().reset());
    const text = screenText(render(<UnitConverterScreen />));
    expect(text).toMatch(/Convert 2 measurements|unit types tried/);
    expect(text).toMatch(/\+2 XP/);
  });

  it('clears the recent conversions', () => {
    run(() => useStudyToolsStore.getState().addRecentConversion({ category: 'length', quantity: 'length', from: 'km', to: 'mi', input: '5' }));
    const r = render(<UnitConverterScreen />);
    expect(screenText(r)).toContain('Recent conversions');
    press(r, 'Clear');
    expect(useStudyToolsStore.getState().recentConversions).toEqual([]);
  });

  it('starts a practice round and opens the tutor with a question', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Practice unit conversions');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/trial', params: { units: '1' } });
    press(r, 'Ask Ollie why units matter in physics exams');
    expect(mockOpenTutor).toHaveBeenCalledWith(expect.stringContaining('units matter'));
  });

  it('saves a conversion and shows it again', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Save this conversion');
    expect(useStudyToolsStore.getState().favoriteConversions).toHaveLength(1);
    expect(screenText(r)).toContain('Pinned exam conversions');
  });
});

describe('Formula Library', () => {
  it('lists formulas and filters by search and subject', () => {
    const r = render(<FormulasScreen />);
    expect(screenText(r)).toContain('Quadratic formula');
    type(r, 'Search formulas', 'ohm');
    let text = screenText(r);
    expect(text).toContain("Ohm's law");
    expect(text).not.toContain('Quadratic formula');
    type(r, 'Search formulas', '');
    press(r, 'Chemistry');
    text = screenText(r);
    expect(text).toContain('Ideal gas equation');
    expect(text).not.toContain('Quadratic formula');
    type(r, 'Search formulas', 'zzzzzz');
    expect(screenText(r)).toContain('No formulas found');
  });

  it('opens a formula and keeps favourites', () => {
    const r = render(<FormulasScreen />);
    press(r, 'Add Quadratic formula to favourites');
    expect(useStudyToolsStore.getState().favoriteFormulas).toEqual(['quadratic-formula']);
    press(r, 'Only my favourite formulas');
    expect(screenText(r)).toContain('Quadratic formula');
    expect(screenText(r)).not.toContain("Ohm's law");
    const row = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Quadratic formula,') && typeof n.props.onPress === 'function')[0];
    run(() => row.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/formula', params: { id: 'quadratic-formula' } });
  });

  it('starts on a subject when linked to one', () => {
    mockParams = { subject: 'chemistry' };
    const text = screenText(render(<FormulasScreen />));
    expect(text).toContain('Ideal gas equation');
    expect(text).not.toContain('Quadratic formula');
  });

  it('shows a formula in full with its variables and a worked example', () => {
    mockParams = { id: 'quadratic-formula' };
    const r = render(<FormulaScreen />);
    const text = screenText(r);
    for (const expected of ['Quadratic formula', 'Where', 'the coefficients in ax² + bx + c = 0', 'Worked example', 'x = 3 or x = 2', 'Conditions: a ≠ 0']) expect(text).toContain(expected);
    // The equation is drawn, not shown as raw markup.
    expect(text).not.toContain('{−b');
    expect(text).not.toContain('\frac');
    press(r, 'Copy formula');
    expect(mockCopy).toHaveBeenCalledWith('Quadratic formula: x = (−b ± √(b² − 4ac))/(2a)');
    expect(useStudyToolsStore.getState().recentFormulas).toEqual(['quadratic-formula']);
  });

  it('copes with an unknown formula', () => {
    mockParams = { id: 'nope' };
    expect(screenText(render(<FormulaScreen />))).toContain('Formula not found');
  });
});

describe('Graph Plotter', () => {
  it('plots the starting function and finds its root', () => {
    const r = render(<GraphScreen />);
    const text = screenText(r);
    expect(text).toContain('Roots, intercepts and intersections');
    expect(text).toContain('x ≈ 0');
    expect(text).toContain('(0, 0)');
    expect(text).toContain('numerical approximations');
  });

  it('shows what is wrong with a function, and adds another that is valid', () => {
    const r = render(<GraphScreen />);
    type(r, 'Function 1', 'y = x +');
    expect(screenText(r)).toContain('The expression ends too soon.');
    type(r, 'Function 1', 'y = x^2 - 4');
    expect(screenText(r)).toContain('x ≈ -2, x ≈ 2');
    press(r, 'Plot y = 2x + 3');
    expect(screenText(r)).toContain('f₁ and f₂ meet at');
  });

  it('says where a function is not defined', () => {
    const r = render(<GraphScreen />);
    type(r, 'Function 1', 'y = log(x)');
    expect(screenText(r)).toContain('Not defined for x in');
  });

  it('zooms, resets, and takes a typed x range', () => {
    const r = render(<GraphScreen />);
    press(r, 'Zoom in');
    expect(byLabel(r, 'x minimum').props.value).toBe('-6');
    press(r, 'Reset the view');
    expect(byLabel(r, 'x minimum').props.value).toBe('-10');
    type(r, 'x minimum', '0');
    type(r, 'x maximum', '5');
    run(() => byLabel(r, 'x maximum').props.onSubmitEditing());
    expect(screenText(r)).not.toContain('x min must be smaller');
    type(r, 'x minimum', '9');
    run(() => byLabel(r, 'x minimum').props.onSubmitEditing());
    expect(screenText(r)).toContain('x min must be smaller than x max.');
  });

  it('evaluates at a typed x and switches between radians and degrees', () => {
    const r = render(<GraphScreen />);
    type(r, 'Function 1', 'y = sin(x)');
    type(r, 'Evaluate every function at x', '90');
    expect(screenText(r)).toContain('f₁(90) = 0.894');
    pressableText(r, 'Degrees');
    expect(screenText(r)).toContain('f₁(90) = 1');
    expect(useStudyToolsStore.getState().graphAngle).toBe('deg');
  });
});

describe('Chemistry Toolkit', () => {
  it('works out molar masses, with the breakdown', () => {
    mockParams = { formula: 'H2O' };
    const r = render(<ChemistryScreen />);
    expect(screenText(r)).toContain('18.015 g/mol');
    type(r, 'Chemical formula', 'CO2');
    expect(screenText(r)).toContain('44.009 g/mol');
    type(r, 'Chemical formula', 'Ca(OH)2');
    const text = screenText(r);
    expect(text).toContain('74.092 g/mol');
    expect(text).toContain('Calcium (Ca)');
    expect(text).toContain('Oxygen (O)');
  });

  it('explains an invalid formula', () => {
    const r = render(<ChemistryScreen />);
    type(r, 'Chemical formula', 'Ca(OH');
    expect(screenText(r)).toContain('is not closed');
    type(r, 'Chemical formula', 'Xx2');
    expect(screenText(r)).toContain('not an element symbol');
  });

  it('balances an equation and shows the check', () => {
    const r = render(<ChemistryScreen />);
    pressableText(r, 'Balance');
    type(r, 'Chemical equation', 'H2 + O2 -> H2O');
    pressableText(r, 'Balance equation');
    const text = screenText(r);
    expect(text).toContain('2H₂ + O₂ → 2H₂O');
    expect(text).toContain('H: 4 = 4');
    expect(text).toContain('O: 2 = 2');
    type(r, 'Chemical equation', 'H2 -> O2');
    pressableText(r, 'Balance equation');
    expect(screenText(r)).toContain('only on the');
  });

  it('calculates moles from a mass', () => {
    const r = render(<ChemistryScreen />);
    pressableText(r, 'Moles');
    type(r, 'Mass (m)', '36');
    type(r, 'Molar mass (M)', '18');
    pressableText(r, 'Calculate');
    expect(screenText(r)).toContain('n = 2 mol');
    expect(screenText(r)).toContain('n = m ÷ M');
  });

  it('links to the periodic table, the formula library and the converter', () => {
    const r = render(<ChemistryScreen />);
    pressableText(r, 'Periodic Table');
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools/periodic-table');
    pressableText(r, 'Chemistry formulas');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/formulas', params: { subject: 'chemistry' } });
    pressableText(r, 'Mass and volume conversions');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/unit-converter', params: { category: 'mass' } });
  });
});
