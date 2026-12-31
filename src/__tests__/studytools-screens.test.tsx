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
import SumsScreen from '@/app/study-tools/sums';
import UnitConverterScreen from '@/app/study-tools/unit-converter';
import { translate } from '@/i18n';
import { useAcademicStore } from '@/store/academic';
import { useSettingsStore } from '@/store/settings';
import { searchFormulas } from '@/studytools/formulas/search';
import { useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { TOOLS } from '@/studytools/tools';
import { questsFor } from '@/studytools/game/lab';
import { questToolHref, startsAWord, sumAnswer } from '@/components/studytools/ToolSearch';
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
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, footer, children }: { header?: unknown; footer?: unknown; children?: unknown }) => <>{header as never}{children as never}{footer as never}</> }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (text: string) => mockCopy(text) }));
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn(), audioSessionChanged: jest.fn(), warmSounds: jest.fn() }));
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
/** Runs an action inside act and discards what it returns: the persisted store’s setters return a promise, which act would wait for. */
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
/** Something on the screen is read out as this. */
const said = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.accessibilityLabel === label).length > 0;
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

/** An icon name the app’s font does not have renders as an empty box; the Icon component only warns. Fail on that. */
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
  useSettingsStore.setState({ language: 'en' });
});

describe('Study Tools home', () => {
  const tile = (r: ReactTestRenderer, title: string) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && (n.props.accessibilityLabel === title || n.props.accessibilityLabel === `${title}. Not opened yet.`) && typeof n.props.onPress === 'function')[0];
  const NAMES: Record<string, string> = { calculator: 'Calculator', graph: 'Graphs', 'unit-converter': 'Converter', formulas: 'Formulas', 'periodic-table': 'Periodic table', chemistry: 'Chemistry', code: 'Code', room: 'Quiz Battles', practical: 'Practical Lab' };
  const search = (r: ReactTestRenderer, words: string) => {
    if (!r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0]) press(r, SEARCH);
    run(() => r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0].props.onChangeText(words));
  };
  const startsWith = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label) && typeof n.props.onPress === 'function')[0];
  const SEARCH = 'Find a tool, or type a sum';

  it('hangs every tool on the wall, and each one opens', () => {
    const r = render(<StudyToolsHome />);
    expect(screenText(r)).toContain('Study Tools');
    expect(TOOLS.map((t) => t.id).sort()).toEqual(Object.keys(NAMES).sort());
    for (const t of TOOLS) {
      run(() => tile(r, NAMES[t.id]).props.onPress());
      expect(mockPush).toHaveBeenLastCalledWith(t.href);
    }
  });

  it('has a working back button, which leaves the search first', () => {
    const r = render(<StudyToolsHome />);
    search(r, 'graph');
    press(r, 'Go back');
    expect(mockBack).not.toHaveBeenCalled();
    expect(tile(r, 'Calculator')).toBeDefined();
    press(r, 'Go back');
    expect(mockBack).toHaveBeenCalled();
  });

  it('searches tools, formulas and elements in groups; nothing found is said, and Ollie can be asked', () => {
    const r = render(<StudyToolsHome />);
    search(r, 'molar');
    const text = screenText(r);
    for (const x of ['Tools', 'Chemistry', 'Balance, molar mass and moles', 'Formulas']) expect(text).toContain(x);
    expect(text).not.toContain('Graphs');
    search(r, 'zzzz');
    expect(screenText(r)).toContain('That is not on the wall');
    pressableText(r, 'Ask Ollie instead');
    expect(mockPush).toHaveBeenLastCalledWith('/tutor');
    press(r, 'Clear search');
    expect(r.root.findAll((n) => typeof n.props.onChangeText === 'function')[0].props.value).toBe('');
  });

  it('opens a formula and an element straight from the results', () => {
    const r = render(<StudyToolsHome />);
    search(r, 'Na');
    run(() => startsWith(r, 'Sodium, Na').props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/element', params: { number: '11' } });
    search(r, 'quadratic');
    const first = searchFormulas({ query: 'quadratic', level: 'GCE_AL' })[0];
    run(() => startsWith(r, `${first.name},`).props.onPress());
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/formula', params: { id: first.id } });
  });

  it('matches formulas by the start of a word, and a one- or two-letter search as a whole word', () => {
    expect(startsAWord('discriminant nature of roots', 'na')).toBe(false);
    expect(startsAWord('ohm’s law', 'ohm')).toBe(true);
    expect(startsAWord('molar mass', 'mass mol')).toBe(true);
    expect(startsAWord('ph of a solution', 'ph')).toBe(true);
    const r = render(<StudyToolsHome />);
    search(r, 'Na');
    expect(screenText(r)).not.toContain('Formulas');
    expect(screenText(r)).toContain('Elements');
  });

  it('answers a sum typed in the search and opens it in the calculator', () => {
    const r = render(<StudyToolsHome />);
    search(r, '2^10');
    expect(screenText(r)).toContain('= 1024');
    pressableText(r, 'Open in the calculator');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/calculator', params: { expr: '2^10' } });
    // ASCII * and / work too, and so does a decimal comma; a bare number or a word is not a sum.
    expect(sumAnswer('2*3+4', 'deg')).toBe(10);
    expect(sumAnswer('15 × 240 ÷ 100', 'deg')).toBe(36);
    expect(sumAnswer('3,5 × 2', 'deg')).toBe(7);
    expect(sumAnswer('42', 'deg')).toBeNull();
    expect(sumAnswer('-5', 'deg')).toBeNull();
    expect(sumAnswer('molar mass', 'deg')).toBeNull();
    expect(sumAnswer('5 ÷ 0', 'deg')).toBeNull();
  });

  it('points out a quest that a search would help with today', () => {
    const quest = questsFor(dayKey()).find((q) => q.id !== 'trial')!;
    const tool = TOOLS.find((t) => t.href === questToolHref(quest.href))!;
    const r = render(<StudyToolsHome />);
    search(r, tool.title);
    expect(screenText(r)).toContain('Quest today: ');
    pressableText(r, 'Quest today: ');
    expect(mockPush).toHaveBeenLastCalledWith(quest.href);
  });

  it('finds the tools in French too', () => {
    run(() => useSettingsStore.setState({ language: 'fr' }));
    const r = render(<StudyToolsHome />);
    press(r, translate('fr', 'tl.wall.search'));
    search(r, 'calculatrice');
    expect(screenText(r)).toContain('Calculatrice');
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
    expect(screenText(r)).toContain('You can’t divide by zero.');
    // Delete the 0 and divide by 2 instead.
    keys(r, 'Delete', '2', 'Equals');
    expect(screenText(r)).toContain('2.5');
    expect(screenText(r)).not.toContain('You can’t divide by zero.');
  });

  it('has the scientific keys and uses the angle mode', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    keys(r, 'sin', '9', '0', 'Close bracket', 'Equals');
    expect(screenText(r)).toContain('1');
    // Radians change the answer.
    press(r, 'Degrees. Tap for radians');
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
    const roll = render(<SumsScreen />);
    expect(screenText(roll)).toContain('42');
    press(roll, '6×7 equals 42. Use it again');
    expect(mockPush.mock.calls.length + mockReplace.mock.calls.length + mockDismissTo.mock.calls.length).toBeGreaterThan(0);
  });

  it('shows an answer as a fraction when asked', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    keys(r, '3', 'Divide', '4', 'Equals');
    press(r, 'Show answers as fractions');
    expect(screenText(r)).toContain('= 3/4');
  });
});

describe('Calculator on paper', () => {
  const keys = (r: ReactTestRenderer, ...labels: string[]) => labels.forEach((l) => press(r, l));

  it('keeps the sums before this one on the paper, and has the whole roll one tap away', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals', 'All clear', '2', 'Add', '2', 'Equals');
    expect(screenText(r)).toContain('6×7');
    pressableText(r, 'See all your sums');
    expect(mockPush).toHaveBeenLastCalledWith('/study-tools/sums');
  });

  it('pays for a calculation', () => {
    run(() => useLabStore.getState().reset());
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals');
    expect(useLabStore.getState().day.xp).toBeGreaterThan(0);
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
    pressableText(r, 'Show me the steps');
    expect(mockOpenTutor).toHaveBeenCalledWith(expect.stringContaining('step by step'));
    pressableText(r, 'Scientific');
    keys(r, 'All clear', 'Previous answer', 'Add', '1', 'Equals');
    expect(byLabel(r, 'Result: 43. Tap to copy.')).toBeDefined();
  });

  it('has the design’s scientific rows, with the rest of the keys on the second layer', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    for (const label of ['Second function', 'sin', 'cos', 'tan', 'Logarithm base 10', 'Natural logarithm', 'Square root', 'Squared', 'Power', 'Pi', 'Euler number', 'Reciprocal', 'Percent', 'Cubed', 'Nth root', 'Factorial', 'Absolute value']) expect(byLabel(r, label)).toBeDefined();
    press(r, 'Second function');
    for (const label of ['Inverse sin', 'Logarithm base 2', 'Ten to the power', 'E to the power', 'Hyperbolic sine', 'Hyperbolic cosine', 'Hyperbolic tangent', 'Remainder']) expect(byLabel(r, label)).toBeDefined();
  });
});

describe('Calculator comforts', () => {
  const keys = (r: ReactTestRenderer, ...labels: string[]) => labels.forEach((l) => press(r, l));

  it('works the answer out while the sum is being typed', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '9', 'Multiply', '4', '5');
    expect(said(r, 'Result so far: 405')).toBe(true);
    expect(said(r, 'Sum: 9×45')).toBe(true);
  });

  it('shows an error where the answer goes, and ignores a dangling operator on =', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '5', 'Divide', '0', 'Equals');
    expect(said(r, 'You can’t divide by zero. Change the 0 to another number')).toBe(true);
    keys(r, 'All clear', '8', 'Multiply', 'Equals');
    expect(screenText(r)).not.toContain('A number is missing.');
    expect(byLabel(r, 'Result: 8. Tap to copy.')).toBeDefined();
  });

  it('copies the answer when it is tapped', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '6', 'Multiply', '7', 'Equals');
    press(r, 'Result: 42. Tap to copy.');
    expect(mockCopy).toHaveBeenCalledWith('42');
  });

  it('clears everything when delete is held', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '1', '2', '3');
    const del = r.root.findAll((n) => n.props.accessibilityLabel === 'Delete' && typeof n.props.onLongPress === 'function')[0];
    run(() => del.props.onLongPress());
    expect(said(r, 'Type a sum')).toBe(true);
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
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Sum: 152+3').length).toBeGreaterThan(0);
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
    pressableText(r, 'Scientific');
    keys(r, '8', 'Multiply', '5', 'Equals');
    press(r, 'Add the number on screen to the memory');
    expect(useStudyToolsStore.getState().calcMemory).toBe(40);
    keys(r, 'All clear', '1', '5');
    press(r, 'Take the number on screen from the memory');
    expect(useStudyToolsStore.getState().calcMemory).toBe(25);
    keys(r, 'All clear');
    press(r, 'Recall the memory');
    expect(said(r, 'Sum: 25')).toBe(true);
    press(r, 'Clear the memory');
    expect(useStudyToolsStore.getState().calcMemory).toBe(0);
  });

  it('groups the digits of a long answer for reading, and copies them without the spaces', () => {
    const r = render(<CalculatorScreen />);
    keys(r, '1', '2', '3', '4', '5', '6', '7', 'Add', '1', 'Equals');
    expect(screenText(r)).toContain('1\u2009234\u2009568');
    press(r, 'Result: 1\u2009234\u2009568. Tap to copy.');
    expect(mockCopy).toHaveBeenCalledWith('1234568');
  });

  it('writes and copies a French answer with a comma', () => {
    run(() => useSettingsStore.setState({ language: 'fr' }));
    mockParams = { expr: '5 ÷ 2' };
    const r = render(<CalculatorScreen />);
    expect(screenText(r)).toContain('2,5');
    press(r, translate('fr', 'tl.copyResult'));
    expect(mockCopy).toHaveBeenCalledWith('2,5');
  });

  /** Both faces of a turning key are drawn; the one behind is kept from touches and from screen readers. */
  const live = (r: ReactTestRenderer, label: string) => {
    for (let n: ReactTestInstance | null = byLabel(r, label); n; n = n.parent) if (n.props.accessibilityElementsHidden === true) return false;
    return true;
  };

  it('has a second layer with hyperbolic functions and other logarithms that drops back after use', () => {
    const r = render(<CalculatorScreen />);
    pressableText(r, 'Scientific');
    press(r, 'Second function');
    for (const label of ['Hyperbolic sine', 'Logarithm base 2']) expect(live(r, label)).toBe(true);
    expect(live(r, 'Squared')).toBe(false);
    press(r, 'Hyperbolic sine');
    expect(live(r, 'Squared')).toBe(true);
    expect(live(r, 'Hyperbolic sine')).toBe(false);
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
    expect(screenText(render(<CalculatorScreen />))).not.toContain('That sum did not work');
  });
});

describe('Periodic table', () => {
  const tiles = (r: ReactTestRenderer) => new Set(r.root.findAll((n) => /, [A-Z][a-z]?, number \d+$/.test(String(n.props.accessibilityLabel)) && typeof n.props.onPress === 'function').map((n) => String(n.props.accessibilityLabel)));

  it('shows a big part of the table through the frame, and a tile opens its element', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    expect(screenText(r)).toMatch(/Groups \d+ to \d+/);
    expect(tiles(r).size).toBeGreaterThan(30);
    run(() => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Carbon, C') && typeof n.props.onPress === 'function')[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/element', params: { number: '6' } });
  });

  it('counts the elements that were opened', async () => {
    run(() => useLabStore.getState().reset());
    run(() => useLabStore.getState().record('element', 'e26', 26));
    const r = render(<PeriodicTableScreen />);
    await flush();
    expect(screenText(r)).toContain('You have opened 1 of 118');
  });

  it('lists every member of a family, wherever it stands in the table', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    for (const label of ['All', 'Alkali metals', 'Alkaline earth metals', 'Transition metals', 'Post-transition metals', 'Metalloids', 'Nonmetals', 'Halogens', 'Noble gases', 'Lanthanides', 'Actinides']) expect(byLabel(r, label)).toBeDefined();
    press(r, 'Alkali metals');
    for (const label of ['Lithium, Li, number 3', 'Sodium, Na, number 11', 'Potassium, K, number 19', 'Francium, Fr, number 87']) expect(tiles(r).has(label)).toBe(true);
  });

  it('searches by symbol, name and atomic number', async () => {
    const r = render(<PeriodicTableScreen />);
    await flush();
    press(r, 'Search elements');
    type(r, 'Search elements', 'Fe');
    expect(screenText(r)).toContain('Iron');
    type(r, 'Search elements', 'sodium');
    expect(screenText(r)).toContain('11 · ');
    type(r, 'Search elements', '79');
    expect(screenText(r)).toContain('Gold');
    type(r, 'Search elements', 'qqqq');
    expect(screenText(r)).toContain('No element has that name');
  });
});

describe('Element details', () => {
  it('shows the properties of an element', () => {
    mockParams = { number: '26' };
    const r = render(<ElementScreen />);
    pressableText(r, 'More facts');
    const text = screenText(r);
    for (const expected of ['Iron', 'Fe', 'Number 26, transition metal, a solid', '55.845', '[Ar] 3d⁶ 4s²', '+2, +3', '7.874 g/cm³', '1538 °C', '2861 °C', '2, 8, 14, 2', 'Ferrum', 'A magnet pulls it']) expect(text).toContain(expected);
  });

  it('can be kept, practised, and taken to the molar mass', () => {
    mockParams = { number: '26' };
    const r = render(<ElementScreen />);
    press(r, 'Keep Iron');
    expect(useStudyToolsStore.getState().favoriteElements).toEqual([26]);
    press(r, 'Stop keeping Iron');
    expect(useStudyToolsStore.getState().favoriteElements).toEqual([]);
    pressableText(r, 'Practise it');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/trial', params: { element: '26' } });
    pressableText(r, 'Molar mass');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/chemistry', params: { formula: 'Fe', tab: 'mass' } });
  });

  it('shows the ions an element forms, and marks the ferromagnetic ones', () => {
    mockParams = { number: '26' };
    const iron = render(<ElementScreen />);
    pressableText(iron, 'More facts');
    expect(screenText(iron)).toContain('Fe²⁺, Fe³⁺');
    mockParams = { number: '11' };
    const sodium = render(<ElementScreen />);
    pressableText(sodium, 'More facts');
    expect(screenText(sodium)).toContain('Na⁺');
    expect(screenText(sodium)).not.toContain('A magnet pulls it');
  });

  it('counts the neutrons of another isotope', () => {
    mockParams = { number: '26' };
    const r = render(<ElementScreen />);
    expect(screenText(r)).toContain('Neutrons: 56 − 26 = 30');
    press(r, 'One neutron more');
    expect(screenText(r)).toContain('Neutrons: 57 − 26 = 31');
    press(r, 'One neutron less');
    press(r, 'One neutron less');
    expect(screenText(r)).toContain('Fe-55');
  });

  it('is honest about elements with no standard atomic weight and estimated values', () => {
    mockParams = { number: '43' };
    const technetium = render(<ElementScreen />);
    expect(screenText(technetium)).toContain('mass number');
    pressableText(technetium, 'More facts');
    expect(screenText(technetium)).toContain('It has no stable form');
    mockParams = { number: '118' };
    const og = render(<ElementScreen />);
    pressableText(og, 'More facts');
    expect(screenText(og)).toContain('Too few atoms have been made');
    expect(screenText(og)).toContain('an estimate');
  });

  it('copes with a number that is not an element', () => {
    mockParams = { number: '500' };
    expect(screenText(render(<ElementScreen />))).toContain('There is no element with that number');
    mockParams = {};
    expect(screenText(render(<ElementScreen />))).toContain('There is no element with that number');
  });
});

describe('Unit Converter', () => {
  const length = () => {
    mockParams = { category: 'length' };
    const r = render(<UnitConverterScreen />);
    return r;
  };
  /** Chooses a unit on one side, from the list that opens under it. */
  const choose = (r: ReactTestRenderer, side: 'From' | 'To', unit: string) => {
    const button = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(`${side}: `) && typeof n.props.onPress === 'function')[0];
    run(() => button.props.onPress());
    pressableText(r, unit);
  };

  it('converts as you type, and says how in one line', () => {
    const r = render(<UnitConverterScreen />);
    expect(screenText(r)).toContain('1 L = 1000 mL, so multiply by 1000');
    type(r, 'Value in litre', '2.75');
    expect(screenText(r)).toContain('2750');
  });

  it('converts temperatures with the right offsets', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Temperature');
    type(r, 'Value in degree Celsius', '100');
    choose(r, 'To', 'degree Fahrenheit');
    expect(screenText(r)).toContain('212');
    expect(screenText(r)).toMatch(/Times .*, then add 32/);
    type(r, 'Value in degree Celsius', '-40');
    expect(screenText(r)).toContain('-40');
  });

  it('swaps the units and carries the result across', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in litre', '2');
    press(r, 'Swap the two units');
    expect(byLabel(r, 'Value in millilitre').props.value).toBe('2000');
  });

  it('explains an invalid number instead of guessing, and an impossible temperature', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in litre', '1.2.3');
    expect(screenText(r)).toContain('Use digits only');
    press(r, 'Temperature');
    type(r, 'Value in degree Celsius', '-500');
    expect(screenText(r)).toContain('Nothing can be that cold');
  });

  it('clears the input and copies the result', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in litre', '10');
    pressableText(r, 'Copy result');
    expect(mockCopy).toHaveBeenCalledWith('10 L = 10000 mL');
    press(r, 'Clear the value');
    expect(byLabel(r, 'Value in litre').props.value).toBe('');
    expect(screenText(r)).toContain('Type a number to convert.');
  });

  it('keeps electrical quantities apart', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Electrical');
    for (const q of ['Current', 'Voltage', 'Resistance', 'Charge', 'Capacitance']) expect(byLabel(r, q)).toBeDefined();
    press(r, 'Voltage');
    type(r, 'Value in volt', '11');
    expect(screenText(r)).toContain('kV');
  });

  it('opens on the category it was linked to', () => {
    mockParams = { category: 'mass' };
    const r = render(<UnitConverterScreen />);
    expect(r.root.findAll((n) => /^Value in (kilo)?gram$/.test(String(n.props.accessibilityLabel))).length).toBeGreaterThan(0);
  });

  it('shows the same amount in other units, and changes to one when it is tapped', () => {
    const r = render(<UnitConverterScreen />);
    type(r, 'Value in litre', '2');
    press(r, 'Convert to cubic centimetre: 2000');
    expect(byLabel(r, 'To: cubic centimetre. Change')).toBeDefined();
  });

  it('slides two rulers for lengths', () => {
    const r = length();
    expect(r.root.findAll((n) => String(n.props.accessibilityLabel).startsWith('Two rulers side by side')).length).toBeGreaterThan(0);
  });

  it('clears the last conversions', () => {
    run(() => useStudyToolsStore.getState().addRecentConversion({ category: 'length', quantity: 'length', from: 'km', to: 'mi', input: '5' }));
    const r = render(<UnitConverterScreen />);
    expect(screenText(r)).toContain('Last ones');
    expect(screenText(r)).toContain('5 km = 3.106856 mi');
    pressableText(r, 'Clear');
    expect(useStudyToolsStore.getState().recentConversions).toEqual([]);
  });

  it('starts a practice round and opens the tutor with a question', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Practise 5 conversions');
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/study-tools/trial', params: { units: '1' } });
    pressableText(r, 'Why do units matter in exams?');
    expect(mockOpenTutor).toHaveBeenCalledWith(expect.stringContaining('units matter'));
  });

  it('pins a conversion and shows it again', () => {
    const r = render(<UnitConverterScreen />);
    press(r, 'Pin L → mL');
    expect(useStudyToolsStore.getState().favoriteConversions).toHaveLength(1);
    expect(screenText(r)).toContain('Your pins');
    press(r, 'Unpin L → mL');
    expect(useStudyToolsStore.getState().favoriteConversions).toHaveLength(0);
  });

  it('reads and writes a decimal comma in French', () => {
    run(() => useSettingsStore.setState({ language: 'fr' }));
    const r = render(<UnitConverterScreen />);
    type(r, 'Valeur en litre', '2,5');
    expect(screenText(r)).toContain('2500');
    expect(screenText(r)).toContain('0,0025');
  });
});

describe('Formula box', () => {
  it('stands the cards of a subject in the box, and searches every subject', () => {
    const r = render(<FormulasScreen />);
    expect(screenText(r)).toContain('Newton’s second law');
    press(r, 'Maths');
    expect(screenText(r)).toContain('Quadratic formula');
    press(r, 'Search formulas');
    type(r, 'Search formulas', 'ohm');
    expect(screenText(r)).toContain('Ohm’s law');
    expect(screenText(r)).not.toContain('Quadratic formula');
    type(r, 'Search formulas', 'zzzzzz');
    expect(screenText(r)).toContain('No formula has those words');
  });

  it('opens a card and keeps favourites in a box of their own', () => {
    run(() => useStudyToolsStore.getState().toggleFavoriteFormula('quadratic-formula'));
    const r = render(<FormulasScreen />);
    press(r, 'Kept');
    expect(screenText(r)).toContain('1 card');
    expect(screenText(r)).not.toContain('Ohm’s law');
    const row = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Quadratic formula.') && typeof n.props.onPress === 'function')[0];
    run(() => row.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/study-tools/formula', params: { id: 'quadratic-formula' } });
  });

  it('starts on a subject when linked to one', () => {
    mockParams = { subject: 'chemistry' };
    const text = screenText(render(<FormulasScreen />));
    expect(text).toContain('Ideal gas equation');
    expect(text).not.toContain('Newton’s second law');
  });

  it('shows a formula in full, and turns over to a worked example', () => {
    mockParams = { id: 'quadratic-formula' };
    const r = render(<FormulaScreen />);
    const text = screenText(r);
    for (const expected of ['Quadratic formula', 'the coefficients in ax² + bx + c = 0', 'When you can use it', 'a ≠ 0']) expect(text).toContain(expected);
    // The equation is drawn, not shown as raw markup.
    expect(text).not.toContain('{−b');
    expect(text).not.toContain('\\frac');
    pressableText(r, 'Copy');
    expect(mockCopy).toHaveBeenCalledWith('Quadratic formula: x = (−b ± √(b² − 4ac))/(2a)');
    expect(useStudyToolsStore.getState().recentFormulas).toEqual(['quadratic-formula']);
    pressableText(r, 'Show me how');
    expect(screenText(r)).toContain('Worked example');
    expect(screenText(r)).toContain('Turn it back');
  });

  it('copes with an unknown formula', () => {
    mockParams = { id: 'nope' };
    expect(screenText(render(<FormulaScreen />))).toContain('This card is not in the box');
  });
});

describe('Graph Plotter', () => {
  it('finds where the starting function crosses the axes', () => {
    const r = render(<GraphScreen />);
    type(r, 'Function 1', 'x^2 - 4x + 3');
    pressableText(r, 'special points found');
    const text = screenText(r);
    for (const x of ['Crosses the x-axis', 'x = 1 and x = 3', 'Crosses the y-axis', '(0, 3)', 'some values are rounded']) expect(text).toContain(x);
    pressableText(r, 'Ask Ollie why');
    expect(mockOpenTutor).toHaveBeenLastCalledWith(expect.stringContaining('y = x^2 - 4x + 3'));
  });

  it('shows what is wrong with a function, and adds another that is valid', () => {
    const r = render(<GraphScreen />);
    type(r, 'Function 1', 'y = x +');
    expect(screenText(r)).toContain('Something is missing after the + sign');
    type(r, 'Function 1', 'y = x^2');
    press(r, 'Plot y = 2x + 3');
    pressableText(r, 'special points found');
    expect(screenText(r)).toContain('The two meet');
    expect(screenText(r)).toContain('(−1, 1)');
    expect(screenText(r)).toContain('(3, 9)');
  });

  it('says where a function has no value', () => {
    const r = render(<GraphScreen />);
    type(r, 'Function 1', 'log(x)');
    pressableText(r, 'special point');
    expect(screenText(r)).toContain('Has no value for x in');
  });

  it('zooms, resets, and takes a typed x range', () => {
    const r = render(<GraphScreen />);
    pressableText(r, 'Range, angles and values');
    const start = byLabel(r, 'x minimum').props.value;
    press(r, 'Zoom in');
    expect(byLabel(r, 'x minimum').props.value).not.toBe(start);
    press(r, 'Reset the view');
    expect(byLabel(r, 'x minimum').props.value).toBe(start);
    type(r, 'x minimum', '0');
    type(r, 'x maximum', '5');
    run(() => byLabel(r, 'x maximum').props.onSubmitEditing());
    expect(screenText(r)).not.toContain('The first number must be smaller');
    type(r, 'x minimum', '9');
    run(() => byLabel(r, 'x minimum').props.onSubmitEditing());
    expect(screenText(r)).toContain('The first number must be smaller');
  });

  it('works out y at a typed x and switches between radians and degrees', () => {
    const r = render(<GraphScreen />);
    pressableText(r, 'Range, angles and values');
    type(r, 'Function 1', 'sin(x)');
    type(r, 'y when x is', '90');
    expect(screenText(r)).toContain('0.894');
    pressableText(r, 'Degrees');
    expect(screenText(r)).not.toContain('0.894');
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
    for (const x of ['74.092 g/mol', 'Calcium', 'Oxygen', 'A number after a bracket multiplies everything inside it.']) expect(text).toContain(x);
  });

  it('explains an invalid formula', () => {
    mockParams = { formula: 'H2O' };
    const r = render(<ChemistryScreen />);
    type(r, 'Chemical formula', 'Ca(OH');
    expect(screenText(r)).toContain('A bracket is missing');
    type(r, 'Chemical formula', 'Xx2');
    expect(screenText(r)).toContain('“Xx” is not an element');
  });

  const labelled = (r: ReactTestRenderer, end: string) => r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.endsWith(end) && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function'))[0];

  it('balances an equation on the scale, one number at a time, and shows the steps', () => {
    jest.useFakeTimers();
    try {
      const r = render(<ChemistryScreen />);
      run(() => labelled(r, 'Change the equation').props.onPress());
      type(r, 'Equation', 'H2 + O2 -> H2O');
      run(() => byLabel(r, 'Equation').props.onSubmitEditing());
      expect(said(r, 'A balance scale. Left: 1 H₂, 1 O₂. Right: 1 H₂O. The left side is heavier.')).toBe(true);
      pressableText(r, 'Balance it for me');
      for (let i = 0; i < 6; i += 1) act(() => { jest.advanceTimersByTime(3000); });
      expect(said(r, 'A balance scale. Left: 2 H₂, 1 O₂. Right: 2 H₂O. It is level.')).toBe(true);
      expect(labelled(r, 'Change the equation').props.accessibilityLabel).toContain('2H2 + O2 → 2H2O');
      pressableText(r, 'Show me the steps');
      expect(screenText(r)).toContain('Check both sides');
    } finally {
      jest.useRealTimers();
    }
  });

  it('says why an equation can’t be balanced', () => {
    const r = render(<ChemistryScreen />);
    run(() => labelled(r, 'Change the equation').props.onPress());
    type(r, 'Equation', 'H2 -> O2');
    run(() => byLabel(r, 'Equation').props.onSubmitEditing());
    expect(screenText(r)).toContain('This one can’t be balanced');
    expect(screenText(r)).toContain('only on the left');
  });

  it('calculates moles from a mass', () => {
    const r = render(<ChemistryScreen />);
    pressableText(r, 'Moles');
    type(r, 'mass, g', '36.03');
    type(r, 'molar mass, g/mol', '18.015');
    expect(screenText(r)).toContain('That is 1.204 × 10²⁴ particles');
  });
});
