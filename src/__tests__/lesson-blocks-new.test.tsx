import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { Block } from '@/components/lesson/LessonBlocks';
import type { LessonBlock } from '@/content';
import { draw } from '@/server/diagrams';
import { lessonMaterial } from '@/server/question-context';
import { lessonForSpeech } from '@/lib/speech-text';
import { lessonBody } from '@/content/search';

jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Image: (props: { source: { uri: string }; accessibilityLabel?: string }) => <View testID="figure-image" accessibilityLabel={props.accessibilityLabel} nativeID={props.source.uri} /> };
});
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SvgXml: (props: { xml: string; width: number; height: number }) => <View testID="svg" nativeID={`${props.width}x${Math.round(props.height)}:${props.xml.length}`} /> };
});

const mounted: ReactTestRenderer[] = [];
afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const render = (block: LessonBlock) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<Block block={block} />);
  });
  mounted.push(r);
  return r;
};

const diagram = draw({ kind: 'bar-chart', title: 'Rate against temperature', bars: [{ label: '20 °C', value: 2 }, { label: '37 °C', value: 9 }] });
if (!diagram.ok) throw new Error('diagram');

const blocks: LessonBlock[] = [
  { type: 'heading', text: 'How enzymes work' },
  { type: 'list', title: 'By the end you can', items: ['explain the **active site**', 'describe denaturation'] },
  { type: 'table', title: 'Mass and weight', columns: ['Quantity', 'Unit', 'Changes with gravity?'], rows: [['Mass', 'kg', 'No'], ['Weight', 'N', 'Yes']] },
  { type: 'diagram', title: 'Rate against temperature', svg: diagram.svg },
  { type: 'figure', caption: 'An enzyme and its substrate', uri: 'https://x.supabase.co/storage/v1/object/public/kb-media/e.png', width: 960, height: 640, credit: 'A. Author, CC BY-SA 3.0, via Wikimedia Commons' },
  { type: 'sources', items: ['[1] "Enzyme", Wikipedia (Wikipedia contributors), licensed under CC BY-SA 4.0'] },
];

describe('the new lesson parts', () => {
  it('render a heading, a list with bold, and a table with every cell', () => {
    expect(textOf(render(blocks[0]).root)).toBe('How enzymes work');
    const list = textOf(render(blocks[1]).root);
    expect(list).toContain('By the end you can');
    expect(list).toContain('active site');
    const table = textOf(render(blocks[2]).root);
    for (const cell of ['Quantity', 'Changes with gravity?', 'Mass', 'kg', 'Weight', 'N', 'Yes']) expect(table).toContain(cell);
  });

  it('draw the diagram at its own proportions, labelled for screen readers', () => {
    const r = render(blocks[3]);
    const svg = r.root.findByProps({ testID: 'svg' });
    const [w, h] = svg.props.nativeID.split(':')[0].split('x').map(Number);
    const vb = diagram.svg.match(/viewBox="0 0 (\d+) (\d+)"/)!;
    expect(h / w).toBeCloseTo(Number(vb[2]) / Number(vb[1]), 1);
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Rate against temperature').length).toBeGreaterThan(0);
  });

  it('show a picture with its caption and its credit line', () => {
    const r = render(blocks[4]);
    expect(r.root.findByProps({ testID: 'figure-image' }).props.nativeID).toBe('https://x.supabase.co/storage/v1/object/public/kb-media/e.png');
    const text = textOf(r.root);
    expect(text).toContain('An enzyme and its substrate');
    expect(text).toContain('A. Author, CC BY-SA 3.0, via Wikimedia Commons');
  });

  it('list the sources under a "Sources" heading', () => {
    const text = textOf(render(blocks[5]).root);
    expect(text).toContain('Sources');
    expect(text).toContain('licensed under CC BY-SA 4.0');
  });

  it('are read aloud, searched and given to the question writer', () => {
    const lesson = { id: 'x', title: 'Enzymes', minutes: 5, xp: 10, blocks, questions: [] };
    const speech = lessonForSpeech(lesson);
    expect(speech).toContain('How enzymes work.');
    expect(speech).toContain('Diagram: Rate against temperature.');
    expect(speech).not.toContain('<svg');
    expect(lessonBody(lesson)).toContain('Changes with gravity?');
    expect(lessonMaterial(lesson)).toContain('(Diagram: Rate against temperature)');
  });
});
