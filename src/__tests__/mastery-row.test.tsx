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
/** The component that shows exactly this text (the kit's T, which carries a `k` or a style). */
const textNode = (r: ReactTestRenderer, text: string) => r.root.findAll((n) => typeof n.type === 'function' && n.props.children !== undefined && textOf(n) === text)[0]!;

describe('a subject row on the Profile screen', () => {
  afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

  it('shows the name, the status, the score and the count', () => {
    const r = render();
    for (const text of ['Pure Mathematics with Mechanics', '20%']) expect(textNode(r, text)).toBeDefined();
    expect(textOf(r.root)).toContain('4 to fix · 1/3 Papers');
  });

  // Names are long, and the row used to run the score off the card: the name wraps (two lines at most) and the score stays on its own.
  it('lets a long name wrap beside a score that keeps its width, and reads the whole row aloud', () => {
    const r = render({ ...row, name: 'Mathematics (GCE A-Level)', quiz: '17% Lesson quizzes' });
    const name = textNode(r, 'Mathematics (GCE A-Level)');
    expect(name.props.numberOfLines).toBe(2);
    expect(name.props.style).toEqual(expect.objectContaining({ flex: 1 }));
    const press = r.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Mathematics (GCE A-Level): 20'))[0];
    expect(press.props.accessibilityLabel).toContain('4 to fix');
    expect(press.props.accessibilityLabel).toContain('1/3 Papers');
  });
});
