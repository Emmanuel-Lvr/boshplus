import { describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance } from 'react-test-renderer';

import { LessonBody, LessonMap, type BlockHandlers } from '@/components/tutor/blocks/LessonBlocks';
import { checkBlocks, placeholder, type TutorBlock } from '@/lib/tutor-blocks';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/components/smartscan/LatexView', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { LatexView: ({ label }: { label: string }) => createElement(Text, null, `KATEX: ${label}`) };
});
jest.mock('@/lib/sounds', () => ({ playSound: jest.fn(), playEvent: jest.fn() }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn(), error: jest.fn() } }));
const mockRun = jest.fn<(job: { code: string; stdin: string }) => Promise<unknown>>();
jest.mock('@/components/code/useCodeRunner', () => ({ useCodeRunner: () => ({ host: null, status: 'ready', message: '', run: mockRun, stop: jest.fn() }) }));

const texts = (root: ReactTestInstance) =>
  root
    .findAll((n) => typeof n.props.children === 'string' || (Array.isArray(n.props.children) && n.props.children.every((c: unknown) => typeof c === 'string' || typeof c === 'number')))
    .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children)));
const has = (root: ReactTestInstance, s: string) => texts(root).some((t) => t.includes(s));
const press = async (root: ReactTestInstance, label: string) => {
  const hit = root.findAll((n) => typeof n.props.onPress === 'function' && (n.props.accessibilityLabel === label || texts(n).some((t) => t === label)));
  if (!hit.length) throw new Error(`nothing to press called "${label}"`);
  await act(async () => hit[hit.length - 1].props.onPress());
};

/** One block of every kind, checked exactly as the app checks what the server sends. */
const blocks = checkBlocks([
  { id: 'b1', kind: 'equation', latex: 'V = IR', symbols: [{ symbol: 'V', meaning: 'voltage' }] },
  { id: 'b2', kind: 'steps', title: 'Find I', steps: [{ body: 'Write V = IR' }, { body: 'Divide by R' }] },
  { id: 'b3', kind: 'quiz', question: 'What is 6 ÷ 3?', options: ['3', '2'], answer: 1, why: 'Six shared into three is two.' },
  { id: 'b4', kind: 'cards', cards: [{ front: 'Unit of current', back: 'Ampere' }] },
  { id: 'b5', kind: 'table', columns: ['Quantity', 'Unit'], rows: [['Current', 'A']] },
  { id: 'b6', kind: 'code', lang: 'python', source: 'print(6 / 3)' },
  { id: 'b7', kind: 'diagram', name: 'circuit', notes: { resistor: 'Limits the current' } },
  { id: 'b8', kind: 'graph', fn: 'quadratic', a: 1, b: -5, c: 6 },
  { id: 'b9', kind: 'chart', type: 'bar', labels: ['Mon', 'Tue'], values: [3, 5], unit: 'h' },
  { id: 'b10', kind: 'sim', model: 'ohms-law', start: { v: 6, r: 3 } },
  { id: 'b11', kind: 'model3d', model: 'transformer' },
  { id: 'b12', kind: 'callout', tone: 'mistake', text: 'Do not forget the units.' },
]);
const text = blocks.map((b) => `Part ${b.id}.\n\n${placeholder(b.id)}`).join('\n\n');

function handlers(): BlockHandlers & { calls: { state: unknown[]; xp: number; saved: unknown[] } } {
  const calls = { state: [] as unknown[], xp: 0, saved: [] as unknown[] };
  return {
    calls,
    onState: (id, patch) => calls.state.push([id, patch]),
    onRight: () => {
      calls.xp += 5;
      return 5;
    },
    onSaveCards: (cards) => calls.saved.push(...cards),
  };
}

describe('lesson blocks', () => {
  it('checks and draws one block of every kind, in place, without crashing', async () => {
    expect(blocks.map((b) => b.kind)).toEqual(['equation', 'steps', 'quiz', 'cards', 'table', 'code', 'diagram', 'graph', 'chart', 'sim', 'model3d', 'callout']);
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<LessonBody text={text} blocks={blocks} final handlers={handlers()} />);
    });
    const root = tree.root;
    expect(has(root, 'KATEX: Formula: V = IR')).toBe(true);
    expect(has(root, 'What is 6 ÷ 3?')).toBe(true);
    expect(has(root, 'Unit of current')).toBe(true);
    expect(has(root, 'Resistor')).toBe(true);
    expect(has(root, 'x² − 5x + 6')).toBe(true);
    expect(has(root, 'Roots: x = 2, 3')).toBe(true);
    expect(has(root, 'I = V ÷ R = 6 ÷ 3 = 2 A')).toBe(true);
    expect(has(root, 'Iron core')).toBe(true);
    expect(has(root, 'Do not forget the units.')).toBe(true);
    expect(has(root, '[[ollie:')).toBe(false);
    act(() => tree.unmount());
  });

  it('marks a quiz, gives XP on a right first try only, and keeps the result', async () => {
    const h = handlers();
    const quiz = blocks.filter((b): b is Extract<TutorBlock, { kind: 'quiz' }> => b.kind === 'quiz');
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<LessonBody text={placeholder('b3')} blocks={quiz} final handlers={h} />);
    });
    await press(tree.root, '3');
    await press(tree.root, 'Check');
    expect(has(tree.root, 'NOT QUITE')).toBe(true);
    expect(h.calls.xp).toBe(0);
    await press(tree.root, '2');
    await press(tree.root, 'Check');
    expect(has(tree.root, 'Six shared into three is two.')).toBe(true);
    expect(h.calls.xp).toBe(0); // Right, but on the second try.
    expect(h.calls.state.at(-1)).toEqual(['b3', { picked: 1, right: true, tries: 2 }]);
    act(() => tree.unmount());

    // Reopened, an answered quiz shows its result straight away.
    await act(async () => {
      tree = create(<LessonBody text={placeholder('b3')} blocks={quiz} blockState={{ b3: { picked: 1, right: true, tries: 2 } }} final handlers={handlers()} />);
    });
    expect(has(tree.root, 'Six shared into three is two.')).toBe(true);
    act(() => tree.unmount());
  });

  it('gives XP for a right first try', async () => {
    const h = handlers();
    const quiz = blocks.filter((b) => b.kind === 'quiz');
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<LessonBody text={placeholder('b3')} blocks={quiz} final handlers={h} />);
    });
    await press(tree.root, '2');
    await press(tree.root, 'Check');
    expect(h.calls.xp).toBe(5);
    expect(has(tree.root, '+5 XP')).toBe(true);
    act(() => tree.unmount());
  });

  it('saves revision cards and opens worked steps one at a time', async () => {
    const h = handlers();
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<LessonBody text={`${placeholder('b2')}\n\n${placeholder('b4')}`} blocks={blocks.filter((b) => b.id === 'b2' || b.id === 'b4')} final handlers={h} />);
    });
    expect(has(tree.root, 'Divide by R')).toBe(false);
    await press(tree.root, 'Next step');
    expect(has(tree.root, 'Divide by R')).toBe(true);
    await press(tree.root, 'Save this card to Revise');
    expect(h.calls.saved).toEqual([{ front: 'Unit of current', back: 'Ampere' }]);
    expect(h.calls.state).toEqual([['b4', { saved: true }]]);
    act(() => tree.unmount());
  });

  it('runs code only when the student taps Run, and shows what it printed', async () => {
    mockRun.mockResolvedValue({ ok: true, lines: [{ stream: 'out', text: '2.0' }], ms: 4 });
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<LessonBody text={placeholder('b6')} blocks={blocks.filter((b) => b.kind === 'code')} final />);
    });
    expect(mockRun).not.toHaveBeenCalled();
    await press(tree.root, 'Run the code');
    await act(async () => undefined);
    expect(mockRun).toHaveBeenCalledWith({ code: 'print(6 / 3)', stdin: '' });
    expect(has(tree.root, '2.0')).toBe(true);
    act(() => tree.unmount());
  });

  it('ticks the lesson plan off as parts arrive', async () => {
    const plan = [
      { kind: 'text' as const, label: 'The idea' },
      { kind: 'diagram' as const, label: 'The set-up' },
      { kind: 'quiz' as const, label: 'Check yourself' },
    ];
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<LessonMap plan={plan} blocks={1} final={false} />);
    });
    // The explanation and the diagram are done; the quiz is next.
    const now = tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.endsWith(', on its way'));
    expect(now.length).toBeGreaterThan(0);
    // Count each tick once (the icon part and the glyph it draws both carry the name).
    expect(tree.root.findAll((n) => n.props.name === 'check' && !n.findAll((c) => c !== n && c.props.name === 'check').length).length).toBe(2);
    act(() => tree.unmount());
  });
});

describe('words inside blocks', () => {
  it('cleans bare LaTeX and writes one-letter subscripts properly', () => {
    const { blockText } = jest.requireActual<typeof import('@/components/tutor/blocks/shared')>('@/components/tutor/blocks/shared');
    expect(blockText('Using V_s / V_p = N_s / N_p, we get V_s = 240 \\times (100 / 500) = 48 V.')).toBe('Using Vₛ / Vₚ = Nₛ / Nₚ, we get Vₛ = 240 × (100 / 500) = 48 V.');
    expect(blockText('It is $1.33\\,\\text{V}$')).toBe('It is 1.33 V');
    expect(blockText('snake_case and x_1')).toBe('snake_case and x₁');
  });
});

describe('lesson map jumps and the induction loop', () => {
  it('points each plan line at its part: drawn lines at their block, explanations at the next text', () => {
    const { planTargets } = jest.requireActual<typeof import('@/components/tutor/blocks/LessonBlocks')>('@/components/tutor/blocks/LessonBlocks');
    const blocks = [
      { id: 'b1', kind: 'callout', tone: 'tip', text: 'A tip' },
      { id: 'b2', kind: 'callout', tone: 'tip', text: 'Another' },
    ] as never;
    const plan = [
      { kind: 'text', label: 'The idea' },
      { kind: 'callout', label: 'Tip' },
      { kind: 'text', label: 'More' },
      { kind: 'callout', label: 'Tip 2' },
      { kind: 'quiz', label: 'Check' },
    ] as never;
    expect(planTargets(plan, 'Idea.\n\n[[ollie:b1]]\n\nMore.\n\n[[ollie:b2]]', blocks)).toEqual([0, 1, 2, 3, -1]);
  });

  it('moves the needle with the magnet’s speed, not its place', () => {
    const { inductionAt } = jest.requireActual<typeof import('@/components/tutor/blocks/Diagrams')>('@/components/tutor/blocks/Diagrams');
    expect(inductionAt(0.5).needle).toBeGreaterThan(30);
    expect(inductionAt(1.5)).toEqual({ dx: 60, needle: 0 });
    expect(inductionAt(2.5).needle).toBeLessThan(-30);
    expect(inductionAt(3.5)).toEqual({ dx: 0, needle: 0 });
  });
});
