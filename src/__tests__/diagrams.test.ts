/** @jest-environment node */
import { describe, expect, it } from '@jest/globals';

import { draw, expectedShells, specHash, validateDiagram } from '@/server/diagrams';

const ok = (spec: unknown) => {
  const r = draw(spec);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.svg;
};
const refused = (spec: unknown) => {
  const r = validateDiagram(spec);
  return r.ok ? [] : r.errors;
};

describe('diagram engine: drawing', () => {
  it('draws every kind as a standalone SVG with no scripts, links or outside references', () => {
    const specs = [
      { kind: 'function-graph', title: 'A parabola', x: [-3, 5], functions: [{ expr: 'x^2-2*x' }], points: [{ x: 1, y: -1, label: 'min' }] },
      { kind: 'geometry', title: 'Right triangle', points: { A: [0, 0], B: [4, 0], C: [0, 3] }, segments: [['A', 'B'], ['B', 'C'], ['C', 'A']], segmentLabels: { 'A-B': '4 cm' }, angles: [{ at: 'A', from: 'B', to: 'C', right: true }, { at: 'B', from: 'A', to: 'C', label: 'θ' }] },
      { kind: 'binary-tree', title: 'BST', root: { value: '8', left: { value: '3', left: { value: '1' }, right: { value: '6' } }, right: { value: '10', right: { value: '14' } } } },
      { kind: 'flowchart', title: 'Even or odd', nodes: [{ id: 's', type: 'start', text: 'Start' }, { id: 'i', type: 'io', text: 'Read n' }, { id: 'd', type: 'decision', text: 'n mod 2 = 0?' }, { id: 'e', type: 'io', text: 'Print even' }, { id: 'o', type: 'io', text: 'Print odd' }, { id: 'x', type: 'end', text: 'Stop' }], edges: [{ from: 's', to: 'i' }, { from: 'i', to: 'd' }, { from: 'd', to: 'e', label: 'Yes' }, { from: 'd', to: 'o', label: 'No' }, { from: 'e', to: 'x' }, { from: 'o', to: 'x' }] },
      { kind: 'network', title: 'Star', topology: 'star', nodes: ['Switch', 'PC1', 'PC2', 'PC3', 'Printer'], hub: 'Switch' },
      { kind: 'network', title: 'Ring', topology: 'ring', nodes: ['A', 'B', 'C', 'D'] },
      { kind: 'network', title: 'Bus', topology: 'bus', nodes: ['A', 'B', 'C'] },
      { kind: 'circuit', title: 'Series', arrangement: 'series', source: { kind: 'battery', label: '6 V' }, components: [{ kind: 'switch' }, { kind: 'resistor', label: '4 Ω' }, { kind: 'bulb' }, { kind: 'ammeter' }] },
      { kind: 'circuit', title: 'Parallel', arrangement: 'parallel', source: { kind: 'cell' }, components: [{ kind: 'bulb' }, { kind: 'resistor' }, { kind: 'voltmeter' }, { kind: 'ammeter' }] },
      { kind: 'bar-chart', title: 'Rainfall', bars: [{ label: 'Jan', value: 20 }, { label: 'Feb', value: 35 }], xLabel: 'Month', yLabel: 'mm' },
      { kind: 'er-diagram', title: 'School', entities: [{ name: 'Student', attributes: ['StudentID', 'Name'], key: 'StudentID' }, { name: 'Course', attributes: ['CourseID', 'Title'], key: 'CourseID' }], relations: [{ from: 'Student', to: 'Course', cardinality: 'M:N', label: 'enrols' }] },
      { kind: 'atom', title: 'Sodium', symbol: 'Na', protons: 11, neutrons: 12, shells: [2, 8, 1] },
    ];
    for (const spec of specs) {
      const svg = ok(spec);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(svg).toMatch(/viewBox="0 0 360 \d+"/);
      expect(svg).not.toMatch(/<script|on[a-z]+=|href=|xlink|<image|<foreignObject|https?:\/\/(?!www\.w3\.org)/i);
      expect(svg).toContain(spec.title);
    }
  });

  it('escapes every piece of text, so a description can never inject markup', () => {
    const svg = ok({ kind: 'bar-chart', title: '<script>alert(1)</script>', bars: [{ label: '<img onerror=1>', value: 1 }] });
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img');
    expect(svg).toContain('&lt;script&gt;');
  });

  it('gives the same hash to the same description, whatever the key order', () => {
    expect(specHash({ a: 1, b: { c: 2, d: 3 } })).toBe(specHash({ b: { d: 3, c: 2 }, a: 1 }));
    expect(specHash({ a: 1 })).not.toBe(specHash({ a: 2 }));
  });
});

describe('diagram engine: scientific checks', () => {
  it('knows the real electron arrangement of the first 20 elements', () => {
    expect(expectedShells(1)).toEqual([1]);
    expect(expectedShells(8)).toEqual([2, 6]);
    expect(expectedShells(17)).toEqual([2, 8, 7]);
    expect(expectedShells(20)).toEqual([2, 8, 8, 2]);
    expect(expectedShells(26)).toBeNull();
  });

  it('refuses a wrong atom', () => {
    expect(refused({ kind: 'atom', title: 'x', symbol: 'Na', protons: 11, neutrons: 12, shells: [2, 9] })).toContain('the electron arrangement of Na is 2,8,1');
    expect(refused({ kind: 'atom', title: 'x', symbol: 'K', protons: 11, neutrons: 12, shells: [2, 8, 1] })).toContain('the element with 11 protons is Na, not K');
    expect(refused({ kind: 'atom', title: 'x', symbol: 'Fe', protons: 26, neutrons: 30, shells: [2, 8, 14, 2] })[0]).toMatch(/hydrogen \(1\) to calcium \(20\)/);
  });

  it('refuses a circuit that would be drawn wrong', () => {
    expect(refused({ kind: 'circuit', title: 'x', arrangement: 'series', source: { kind: 'cell' }, components: [{ kind: 'voltmeter' }, { kind: 'bulb' }] })).toContain('a voltmeter is connected in parallel, never in series');
    expect(refused({ kind: 'circuit', title: 'x', arrangement: 'series', components: [{ kind: 'bulb' }] })[0]).toMatch(/no source is not a circuit/);
  });

  it('refuses a right-angle mark on an angle that is not 90°', () => {
    const errors = refused({ kind: 'geometry', title: 'x', points: { A: [0, 0], B: [4, 0], C: [1, 3] }, segments: [['A', 'B']], angles: [{ at: 'A', from: 'B', to: 'C', right: true }] });
    expect(errors[0]).toMatch(/BAC is marked as a right angle but is not 90°/);
  });

  it('refuses a labelled point that is not on its curve', () => {
    expect(refused({ kind: 'function-graph', title: 'x', x: [-3, 3], functions: [{ expr: 'x^2' }], points: [{ x: 2, y: 5, label: 'P' }] })[0]).toMatch(/is not on y = x\^2 \(y = 4 there\)/);
    expect(refused({ kind: 'function-graph', title: 'x', x: [-3, 3], functions: [{ expr: 'x^2 +' }] })[0]).toMatch(/cannot read the function/);
  });

  it('refuses a flowchart with no start, or a decision without two exits', () => {
    expect(refused({ kind: 'flowchart', title: 'x', nodes: [{ id: 'a', type: 'process', text: 'A' }, { id: 'b', type: 'end', text: 'B' }], edges: [{ from: 'a', to: 'b' }] })).toContain('exactly one start box');
    expect(refused({ kind: 'flowchart', title: 'x', nodes: [{ id: 's', type: 'start', text: 'S' }, { id: 'd', type: 'decision', text: '?' }, { id: 'e', type: 'end', text: 'E' }], edges: [{ from: 's', to: 'd' }, { from: 'd', to: 'e' }] })).toContain('decision d needs exactly two arrows out (yes and no)');
  });

  it('refuses an ER key that is not an attribute, and unknown kinds', () => {
    expect(refused({ kind: 'er-diagram', title: 'x', entities: [{ name: 'A', attributes: ['x'], key: 'id' }], relations: [] })).toContain('entity A: its key must be one of its attributes');
    expect(refused({ kind: 'cell', title: 'Animal cell' })).toEqual(['unknown diagram kind "cell"']);
    expect(refused(null)).toEqual(['not a diagram description']);
  });
});
