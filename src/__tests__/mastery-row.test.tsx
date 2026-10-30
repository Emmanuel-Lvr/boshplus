import { afterEach, describe, expect, it } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { MasteryRowView } from '@/components/profile/MasteryRowView';
import type { MasteryRow } from '@/data/profile';

const row: MasteryRow = {
  name: 'Pure Mathematics with Mechanics',
  badge: '4 to fix',
  weak: true,
  quiz: '20% Past papers',
  pct: 20,
  fill: '#3d5afe',
  detailLeft: 'Papers attempted',
  detailRight: '1/3 Papers',
};

const mounted: ReactTestRenderer[] = [];
const render = (data: MasteryRow = row) => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(<MasteryRowView row={data} />);
  });
  mounted.push(renderer);
  return renderer;
};

const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
const classOf = (node: ReactTestInstance) => String(node.props.className ?? '');
/** The component that shows exactly this text (the app's Text wrapper, which carries the className). */
const textNode = (r: ReactTestRenderer, text: string) => r.root.findAll((n) => typeof n.props.variant === 'string' && textOf(n) === text)[0]!;

describe('a subject row on the Profile screen', () => {
  afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

  it('shows the name, the status badge, the score and the counts', () => {
    const r = render();
    for (const text of ['Pure Mathematics with Mechanics', '4 to fix', '20% Past papers', 'Papers attempted', '1/3 Papers']) expect(textNode(r, text)).toBeDefined();
  });

  // Names and scores are long, and the row used to be one line that could not wrap, so the score ran off the card.
  // These are the layout rules that stop that: the name and badge share what the score leaves and wrap, the score keeps its width.
  it('lets the name and badge wrap beside a score that keeps its width', () => {
    const r = render({ ...row, name: 'Mathematics (GCE A-Level)', quiz: '17% Lesson quizzes' });
    expect(classOf(textNode(r, 'Mathematics (GCE A-Level)'))).toContain('shrink');
    const nameGroup = textNode(r, 'Mathematics (GCE A-Level)').parent!.parent!;
    expect(classOf(nameGroup)).toEqual(expect.stringContaining('flex-wrap'));
    expect(classOf(nameGroup)).toEqual(expect.stringContaining('min-w-0'));
    expect(classOf(nameGroup)).toEqual(expect.stringContaining('flex-1'));
    expect(classOf(textNode(r, '17% Lesson quizzes'))).toContain('shrink-0');
    expect(classOf(textNode(r, '1/3 Papers'))).toContain('shrink-0');
  });
});
