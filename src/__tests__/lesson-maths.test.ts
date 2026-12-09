import { describe, expect, it } from '@jest/globals';

import { graphSamples, graphY, MODEL_PARTS, nice, ohmsLaw, pendulumPeriod, project, quadraticFacts, simStart, sliderRange, GRAPH_SLIDERS, transformerOut } from '@/lib/lesson-maths';

describe('graphs', () => {
  it('works out each function', () => {
    expect(graphY('quadratic', 1, -5, 6, 2)).toBe(0);
    expect(graphY('linear', 2, 1, 99, 3)).toBe(7);
    expect(graphY('sine', 2, 1, 1, Math.PI / 2)).toBeCloseTo(3);
    expect(graphY('exponential', 1, 1, 0, 0)).toBe(1);
  });

  it('finds roots and the turning point of a quadratic', () => {
    expect(quadraticFacts(1, -5, 6)).toEqual({ roots: [2, 3], vertex: { x: 2.5, y: -0.25 } });
    expect(quadraticFacts(1, 0, 1).roots).toEqual([]);
    expect(quadraticFacts(1, -2, 1).roots).toEqual([1]);
    expect(quadraticFacts(0, 2, -4)).toEqual({ roots: [2] });
  });

  it('frames the curve sensibly: the x-axis always shows and huge values are cut off', () => {
    const steep = graphSamples('exponential', 5, 1, 0);
    expect(steep.y[1]).toBeLessThan(70);
    const above = graphSamples('quadratic', 1, 0, 10);
    expect(above.y[0]).toBeLessThan(0);
    expect(above.points).toHaveLength(121);
  });

  it('widens a slider so the starting value fits', () => {
    expect(sliderRange(GRAPH_SLIDERS.quadratic[0], 8)).toEqual({ min: -5, max: 8 });
  });

  it('writes numbers for reading', () => {
    expect(nice(-2.456)).toBe('−2.46');
    expect(nice(-0.001)).toBe('0');
  });
});

describe('simulations', () => {
  it('uses the real formulas', () => {
    expect(transformerOut(100, 400, 12)).toEqual({ vs: 48, kind: 'step-up' });
    expect(transformerOut(500, 50, 230).kind).toBe('step-down');
    expect(ohmsLaw(6, 3)).toEqual({ i: 2, p: 12 });
    expect(pendulumPeriod(1)).toBeCloseTo(2.006, 2);
  });

  it('starts from the AI numbers only when they fit the sliders', () => {
    expect(simStart('transformer', { np: 200, ns: 50000, vp: 'x' as unknown as number })).toEqual({ np: 200, ns: 1000, vp: 12 });
    expect(simStart('pendulum', {})).toEqual({ length: 1 });
  });
});

describe('3D models', () => {
  it('projects the centre to the middle and turns points round the vertical', () => {
    expect(project([0, 0, 0], 0, 0, 50, 160, 110)).toEqual({ x: 160, y: 110, depth: 0 });
    const turned = project([1, 0, 0], Math.PI / 2, 0, 50, 0, 0);
    expect(turned.x).toBeCloseTo(0);
    expect(turned.depth).toBeCloseTo(-1);
  });

  it('has named parts made of real lines', () => {
    for (const parts of Object.values(MODEL_PARTS)) {
      for (const part of parts) {
        expect(part.lines.length).toBeGreaterThan(0);
        for (const ln of part.lines) for (const pt of ln) expect(pt.every(Number.isFinite)).toBe(true);
      }
    }
  });
});
