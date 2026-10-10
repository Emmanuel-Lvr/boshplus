import { describe, expect, it } from '@jest/globals';

import { clampViewport, findIntersections, findRoots, fitYRange, gridTicks, MAX_SPAN, MIN_SPAN, niceStep, panViewport, parseFunctionInput, sampleRuns, undefinedRanges, yIntercept, zoomViewport, DEFAULT_VIEWPORT } from '@/studytools/graph/plot';

const fn = (input: string, angle: 'deg' | 'rad' = 'rad') => {
  const r = parseFunctionInput(input, angle);
  if (!r.ok) throw new Error(r.error);
  return r.f;
};

describe('graph input', () => {
  it('accepts the usual ways of writing a function', () => {
    for (const text of ['y = x^2', 'y=x^2', 'f(x) = x^2', 'x^2', 'Y = X^2'.replace('X', 'x')]) {
      const r = parseFunctionInput(text, 'rad');
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.f(3)).toBe(9);
    }
    expect(fn('y = 2x + 3')(4)).toBe(11);
    expect(fn('y = sin(x)')(Math.PI / 2)).toBe(1);
    expect(fn('y = cos(x)')(0)).toBe(1);
    expect(fn('y = log(x)')(100)).toBe(2);
    expect(fn('y = ln(x)')(Math.E)).toBeCloseTo(1, 12);
    expect(fn('y = e^x')(0)).toBe(1);
    expect(fn('y = |x|'.replace('|x|', 'abs(x)'))(-3)).toBe(3);
    expect(fn('y = √x')(16)).toBe(4);
    expect(fn('y = 3x^2 - 2x + 1')(2)).toBe(9);
    expect(fn('y = 1/x')(4)).toBe(0.25);
  });

  it('respects degrees and radians for trig functions', () => {
    expect(fn('y = sin(x)', 'deg')(30)).toBeCloseTo(0.5, 12);
    expect(fn('y = sin(x)', 'rad')(30)).toBeCloseTo(-0.98803162, 7);
  });

  it('reports a bad function clearly and never throws', () => {
    for (const bad of ['', '   ', 'y =', 'y = x +', 'y = sin(', 'y = foo(x)', 'y = x = 2', 'x^', '2 3', 'y = (x', 'y = alert(1)', 'y = x ** 2'.replace('**', '@')]) {
      const r = parseFunctionInput(bad, 'rad');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });

  it('gives gaps (not exceptions) where a function has no value', () => {
    const f = fn('y = log(x)');
    expect(f(-1)).toBeNaN();
    expect(f(0)).not.toBe(f(0.0001));
    expect(fn('y = √x')(-4)).toBeNaN();
    expect(fn('y = 1/x')(0)).toBe(Infinity);
    // tan at exactly π/2 is undefined: a gap, not a number of 1.6e16.
    expect(fn('y = tan(x)')(Math.PI / 2)).toBeNaN();
  });
});

describe('sampling and domains', () => {
  const vp = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };

  it('draws a smooth polynomial as one run', () => {
    const runs = sampleRuns(fn('y = x^2'), vp, 400);
    expect(runs).toHaveLength(1);
    expect(runs[0][0].x).toBeCloseTo(-5, 9);
    expect(runs[0].at(-1)!.x).toBeCloseTo(5, 9);
  });

  it('leaves a gap where log(x) is undefined', () => {
    const runs = sampleRuns(fn('y = log(x)'), vp, 400);
    expect(runs).toHaveLength(1);
    expect(runs[0][0].x).toBeGreaterThan(0);
    const ranges = undefinedRanges(fn('y = log(x)'), -5, 5);
    expect(ranges).toHaveLength(1);
    expect(ranges[0][0]).toBeCloseTo(-5, 6);
    expect(ranges[0][1]).toBeLessThanOrEqual(0.0001);
    expect(undefinedRanges(fn('y = x^2'), -5, 5)).toEqual([]);
  });

  it('breaks a curve at an asymptote instead of joining the branches', () => {
    const runs = sampleRuns(fn('y = 1/x'), vp, 401);
    expect(runs.length).toBeGreaterThanOrEqual(2);
    for (const run of runs) expect(run.every((p) => !(p.x < 0) || p.y < 0)).toBe(true);
    const tan = sampleRuns(fn('y = tan(x)'), { xMin: -4, xMax: 4, yMin: -5, yMax: 5 }, 800);
    expect(tan.length).toBeGreaterThanOrEqual(3);
  });

  it('survives extreme values', () => {
    expect(() => sampleRuns(fn('y = e^(x^2)'), { xMin: -50, xMax: 50, yMin: -5, yMax: 5 }, 400)).not.toThrow();
    expect(() => sampleRuns(fn('y = 10^x'), { xMin: -400, xMax: 400, yMin: -5, yMax: 5 }, 400)).not.toThrow();
    const runs = sampleRuns(fn('y = x^3'), { xMin: -1e5, xMax: 1e5, yMin: -1, yMax: 1 }, 200);
    for (const run of runs) for (const p of run) expect(Number.isFinite(p.y)).toBe(true);
  });
});

describe('roots, intercepts and intersections', () => {
  it('finds the roots of a quadratic', () => {
    const roots = findRoots(fn('y = x^2 - 5x + 6'), -10, 10);
    expect(roots).toHaveLength(2);
    expect(roots[0]).toBeCloseTo(2, 8);
    expect(roots[1]).toBeCloseTo(3, 8);
  });

  it('finds the roots of sin(x) on an interval', () => {
    const roots = findRoots(fn('y = sin(x)'), -7, 7);
    expect(roots).toHaveLength(5);
    expect(roots[2]).toBeCloseTo(0, 8);
    expect(roots[3]).toBeCloseTo(Math.PI, 8);
    expect(roots[0]).toBeCloseTo(-2 * Math.PI, 8);
  });

  it('finds a root where the curve only touches the axis', () => {
    const roots = findRoots(fn('y = (x - 2)^2'), -10, 10);
    expect(roots).toHaveLength(1);
    expect(roots[0]).toBeCloseTo(2, 4);
  });

  it('does not report an asymptote as a root', () => {
    expect(findRoots(fn('y = 1/x'), -5, 5)).toEqual([]);
    expect(findRoots(fn('y = tan(x)'), 1, 2)).toEqual([]);
  });

  it('does not report roots where the function does not exist', () => {
    const roots = findRoots(fn('y = log(x)'), -5, 5);
    expect(roots).toHaveLength(1);
    expect(roots[0]).toBeCloseTo(1, 8);
  });

  it('has the y-intercept when there is one', () => {
    expect(yIntercept(fn('y = 2x + 3'))).toBe(3);
    expect(yIntercept(fn('y = cos(x)'))).toBe(1);
    expect(yIntercept(fn('y = 1/x'))).toBeNull();
    expect(yIntercept(fn('y = log(x)'))).toBeNull();
  });

  it('finds where two functions meet', () => {
    const points = findIntersections(fn('y = x^2'), fn('y = 2x + 3'), -10, 10);
    expect(points).toHaveLength(2);
    expect(points[0].x).toBeCloseTo(-1, 8);
    expect(points[0].y).toBeCloseTo(1, 8);
    expect(points[1].x).toBeCloseTo(3, 8);
    expect(points[1].y).toBeCloseTo(9, 8);
    expect(findIntersections(fn('y = x'), fn('y = x + 1'), -10, 10)).toEqual([]);
  });
});

describe('the view', () => {
  it('zooms about a point and pans', () => {
    const z = zoomViewport(DEFAULT_VIEWPORT, 0.5);
    expect(z).toEqual({ xMin: -5, xMax: 5, yMin: -5, yMax: 5 });
    const zAbout = zoomViewport(DEFAULT_VIEWPORT, 0.5, 10, 0);
    expect(zAbout.xMax).toBe(10);
    expect(zAbout.xMin).toBe(0);
    expect(panViewport(DEFAULT_VIEWPORT, 3, -2)).toEqual({ xMin: -7, xMax: 13, yMin: -12, yMax: 8 });
  });

  it('cannot be zoomed out of sense', () => {
    let v = DEFAULT_VIEWPORT;
    for (let i = 0; i < 200; i += 1) v = zoomViewport(v, 0.5);
    expect(v.xMax - v.xMin).toBeGreaterThanOrEqual(MIN_SPAN * 0.999);
    v = DEFAULT_VIEWPORT;
    for (let i = 0; i < 200; i += 1) v = zoomViewport(v, 2);
    expect(v.xMax - v.xMin).toBeLessThanOrEqual(MAX_SPAN * 1.001);
    expect(clampViewport({ xMin: 5, xMax: 5, yMin: Number.NaN, yMax: 1 })).toMatchObject({ xMin: -5, xMax: 15 });
  });

  it('picks sensible grid lines', () => {
    expect(niceStep(20)).toBe(2);
    expect(niceStep(10)).toBe(1);
    expect(niceStep(1)).toBe(0.1);
    expect(niceStep(1000)).toBe(100);
    expect(gridTicks(-10, 10, 5)).toEqual([-10, -5, 0, 5, 10]);
    expect(gridTicks(0, 1, 0.25)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it('can fit the y range to the curves', () => {
    const fit = fitYRange([fn('y = x^2')], -3, 3)!;
    expect(fit.yMin).toBeLessThan(0.1);
    expect(fit.yMax).toBeGreaterThan(8);
    expect(fitYRange([fn('y = log(x)')], -5, -1)).toBeNull();
  });
});
