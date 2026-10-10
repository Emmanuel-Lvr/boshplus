import { compileFunction, type AngleMode } from '../math/expression';

/**
 * The numbers behind the graph plotter: sampling a function over a view, finding where it is undefined, and locating roots
 * and intersections numerically. Drawing is somewhere else; nothing here knows about the screen.
 *
 * Roots and intersections are numerical approximations (bisection on a sign change, refined for a touching root). They
 * are labelled as approximations wherever they are shown.
 */

export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export const DEFAULT_VIEWPORT: Viewport = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };

/** Smallest and largest the view may be on either axis, so zooming cannot run off into numbers that break the drawing. */
export const MIN_SPAN = 1e-4;
export const MAX_SPAN = 1e6;

export function clampViewport(v: Viewport): Viewport {
  const fix = (min: number, max: number): [number, number] => {
    const mid = (min + max) / 2;
    let span = Math.abs(max - min);
    if (!Number.isFinite(span) || span === 0) span = 20;
    span = Math.min(MAX_SPAN, Math.max(MIN_SPAN, span));
    return [mid - span / 2, mid + span / 2];
  };
  const [xMin, xMax] = fix(v.xMin, v.xMax);
  const [yMin, yMax] = fix(v.yMin, v.yMax);
  return { xMin, xMax, yMin, yMax };
}

export function zoomViewport(v: Viewport, factor: number, centerX = (v.xMin + v.xMax) / 2, centerY = (v.yMin + v.yMax) / 2): Viewport {
  return clampViewport({
    xMin: centerX - (centerX - v.xMin) * factor,
    xMax: centerX + (v.xMax - centerX) * factor,
    yMin: centerY - (centerY - v.yMin) * factor,
    yMax: centerY + (v.yMax - centerY) * factor,
  });
}

export function panViewport(v: Viewport, dx: number, dy: number): Viewport {
  return clampViewport({ xMin: v.xMin + dx, xMax: v.xMax + dx, yMin: v.yMin + dy, yMax: v.yMax + dy });
}

/** A "nice" grid step (1, 2 or 5 × a power of ten) giving roughly `target` lines across `span`. */
export function niceStep(span: number, target = 8): number {
  const raw = span / target;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const frac = raw / power;
  const nice = frac < 1.5 ? 1 : frac < 3.5 ? 2 : frac < 7.5 ? 5 : 10;
  return nice * power;
}

export function gridTicks(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  const start = Math.ceil(min / step - 1e-9);
  for (let i = start; i * step <= max + 1e-9 && out.length < 200; i += 1) out.push(Number((i * step).toPrecision(12)));
  return out;
}

/* ------------------------------------------------------------------ input */

export interface ParsedFunction {
  ok: true;
  /** What was typed, without the "y =" or "f(x) =". */
  body: string;
  f: (x: number) => number;
}

export interface BadFunction {
  ok: false;
  error: string;
}

/** Accepts "y = x^2", "f(x) = x^2" and "x^2". */
export function parseFunctionInput(input: string, angle: AngleMode): ParsedFunction | BadFunction {
  const text = input.trim();
  if (text === '') return { ok: false, error: 'Type a function of x, for example y = x^2.' };
  const body = text.replace(/^\s*(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\))\s*=\s*/i, '');
  if (/=/.test(body)) return { ok: false, error: 'Write the function as y = an expression in x. Equations with y on both sides are not supported.' };
  const compiled = compileFunction(body, angle);
  if (!compiled.ok) return { ok: false, error: compiled.error.message };
  return { ok: true, body, f: compiled.f };
}

/* ------------------------------------------------------------------ drawing data */

export interface Point {
  x: number;
  y: number;
}

/**
 * Breaks a function into drawable runs. A run stops where the function is undefined (log of a negative number) or jumps
 * across an asymptote (tan x, 1/x), so no false line is drawn between the two branches.
 */
export function sampleRuns(f: (x: number) => number, vp: Viewport, samples: number): Point[][] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  const height = vp.yMax - vp.yMin;
  const far = height * 50;
  let prev: Point | null = null;
  const flush = () => {
    if (run.length > 1) runs.push(run);
    run = [];
    prev = null;
  };
  for (let i = 0; i <= samples; i += 1) {
    const x = vp.xMin + ((vp.xMax - vp.xMin) * i) / samples;
    const y = f(x);
    if (!Number.isFinite(y) || Math.abs(y) > far + Math.abs(vp.yMin) + Math.abs(vp.yMax)) {
      flush();
      continue;
    }
    // A jump of several view-heights between neighbouring samples with a sign change is an asymptote, not a steep curve.
    if (prev && Math.abs(y - prev.y) > height * 4 && Math.sign(y) !== Math.sign(prev.y)) flush();
    const p = { x, y };
    run.push(p);
    prev = p;
  }
  flush();
  return runs;
}

/** The stretches of [a, b] where the function has no real value, merged ("log(x)" is undefined for x ≤ 0). */
export function undefinedRanges(f: (x: number) => number, a: number, b: number, samples = 400): [number, number][] {
  const out: [number, number][] = [];
  let start: number | null = null;
  const step = (b - a) / samples;
  for (let i = 0; i <= samples; i += 1) {
    const x = a + step * i;
    const bad = !Number.isFinite(f(x));
    if (bad && start === null) start = x;
    if (!bad && start !== null) {
      out.push([start, x - step]);
      start = null;
    }
  }
  if (start !== null) out.push([start, b]);
  return out;
}

/* ------------------------------------------------------------------ numerical analysis */

const finite = (n: number) => Number.isFinite(n);

/** Bisection on [lo, hi], where f changes sign; returns null when the change is a jump rather than a crossing. */
function bisect(f: (x: number) => number, lo: number, hi: number): number | null {
  let a = lo;
  let b = hi;
  let fa = f(a);
  const fb0 = f(b);
  if (!finite(fa) || !finite(fb0)) return null;
  for (let i = 0; i < 80; i += 1) {
    const mid = (a + b) / 2;
    const fm = f(mid);
    if (!finite(fm)) return null;
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = mid;
      fa = fm;
    } else b = mid;
  }
  const root = (a + b) / 2;
  const scale = Math.max(1, Math.abs(f(lo)), Math.abs(f(hi)));
  // A jump (tan x at π/2, 1/x at 0) changes sign but is not zero there.
  return Math.abs(f(root)) <= 1e-6 * scale ? root : null;
}

/** Local minimum of |f| on [lo, hi] by golden-section search, for roots that touch the axis without crossing (x² at 0). */
function touchingRoot(f: (x: number) => number, lo: number, hi: number): number | null {
  const g = (x: number) => Math.abs(f(x));
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  for (let i = 0; i < 80; i += 1) {
    const c = b - phi * (b - a);
    const d = a + phi * (b - a);
    if (g(c) < g(d)) b = d;
    else a = c;
  }
  const x = (a + b) / 2;
  return g(x) < 1e-9 ? x : null;
}

const dedupe = (values: number[], tol: number) => {
  const sorted = [...values].sort((p, q) => p - q);
  const out: number[] = [];
  for (const v of sorted) if (out.length === 0 || Math.abs(v - out[out.length - 1]) > tol) out.push(v);
  return out;
};

/** The x values in [a, b] where f(x) = 0, to about 10 decimal places. Looks at `samples` points, so very fine wiggles can be missed. */
export function findRoots(f: (x: number) => number, a: number, b: number, samples = 1200): number[] {
  const roots: number[] = [];
  const step = (b - a) / samples;
  let prevX = a;
  let prevY = f(a);
  const tol = (b - a) * 1e-6;
  for (let i = 1; i <= samples; i += 1) {
    const x = a + step * i;
    const y = f(x);
    if (finite(prevY) && finite(y)) {
      if (prevY === 0) roots.push(prevX);
      else if (Math.sign(prevY) !== Math.sign(y) && y !== 0) {
        const r = bisect(f, prevX, x);
        if (r !== null) roots.push(r);
      } else if (i >= 2) {
        // |f| has a dip to ~0 here without a sign change: a touching root such as x² at 0, or (x−2)² at 2.
        const before = f(prevX - step);
        if (finite(before) && Math.abs(prevY) <= Math.abs(before) && Math.abs(prevY) <= Math.abs(y) && Math.abs(prevY) < 0.05 * (Math.abs(before) + Math.abs(y) + 1e-12)) {
          const r = touchingRoot(f, prevX - step, x);
          if (r !== null) roots.push(r);
        }
      }
    }
    prevX = x;
    prevY = y;
  }
  if (finite(prevY) && prevY === 0) roots.push(prevX);
  return dedupe(roots, tol);
}

/** The points where two functions are equal, found as the roots of their difference. */
export function findIntersections(f: (x: number) => number, g: (x: number) => number, a: number, b: number, samples = 1200): Point[] {
  const xs = findRoots((x) => f(x) - g(x), a, b, samples);
  return xs.map((x) => ({ x, y: f(x) })).filter((p) => finite(p.y));
}

export const yIntercept = (f: (x: number) => number): number | null => {
  const y = f(0);
  return finite(y) ? y : null;
};

/** The y range that shows the interesting part of a curve over [a, b], ignoring spikes beyond the 5th/95th percentile. */
export function fitYRange(fs: ((x: number) => number)[], a: number, b: number, samples = 300): { yMin: number; yMax: number } | null {
  const ys: number[] = [];
  for (const f of fs) for (let i = 0; i <= samples; i += 1) {
    const y = f(a + ((b - a) * i) / samples);
    if (finite(y)) ys.push(y);
  }
  if (ys.length < 2) return null;
  ys.sort((p, q) => p - q);
  const lo = ys[Math.floor(ys.length * 0.03)];
  const hi = ys[Math.ceil(ys.length * 0.97) - 1];
  const span = hi - lo || Math.max(1, Math.abs(hi)) * 2;
  return { yMin: lo - span * 0.12, yMax: hi + span * 0.12 };
}

/** Shortens a number for a label or a list: up to 5 significant digits, no trailing zeros. */
export function shortNumber(v: number): string {
  if (!finite(v)) return '—';
  if (v === 0 || Math.abs(v) < 1e-12) return '0';
  const abs = Math.abs(v);
  if (abs >= 1e6 || abs < 1e-3) return v.toExponential(3).replace(/\.?0+e/, 'e').replace('e+', 'e');
  return String(Number(v.toPrecision(5)));
}
