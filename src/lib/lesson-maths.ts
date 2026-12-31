import type { StringKey } from '@/i18n';
import type { GraphFn, Model3D, SimulationName } from './tutor-blocks';

/**
 * The maths behind Professor Ollie's interactive blocks (graphs, simulations, 3D models), kept apart from the drawing so
 * it can be tested. Everything here is worked out on the phone; nothing comes from the AI except the starting numbers.
 */

/* ------------------------------------------------------------------ graphs */

export function graphY(fn: GraphFn, a: number, b: number, c: number, x: number): number {
  switch (fn) {
    case 'quadratic':
      return a * x * x + b * x + c;
    case 'linear':
      return a * x + b;
    case 'sine':
      return a * Math.sin(b * x) + c;
    case 'exponential':
      return a * Math.exp(b * x) + c;
  }
}

export interface GraphSlider {
  key: 'a' | 'b' | 'c';
  label: StringKey;
  min: number;
  max: number;
  step: number;
}

/** Which numbers of each function the student can change, and how far. */
export const GRAPH_SLIDERS: Record<GraphFn, GraphSlider[]> = {
  quadratic: [
    {
      key: 'a',
      label: 'tc.sl.steep',
      min: -5,
      max: 5,
      step: 0.5,
    },
    { key: 'b', label: 'tc.sl.b', min: -10, max: 10, step: 1 },
    {
      key: 'c',
      label: 'tc.sl.crossY',
      min: -20,
      max: 20,
      step: 1,
    },
  ],
  linear: [
    { key: 'a', label: 'tc.sl.gradient', min: -5, max: 5, step: 0.5 },
    { key: 'b', label: 'tc.sl.intercept', min: -10, max: 10, step: 1 },
  ],
  sine: [
    { key: 'a', label: 'tc.sl.amplitude', min: 0.5, max: 5, step: 0.5 },
    { key: 'b', label: 'tc.sl.frequency', min: 0.5, max: 4, step: 0.5 },
    { key: 'c', label: 'tc.sl.shift', min: -5, max: 5, step: 1 },
  ],
  exponential: [
    { key: 'a', label: 'tc.sl.startValue', min: 0.5, max: 5, step: 0.5 },
    { key: 'b', label: 'tc.sl.growth', min: -1, max: 1, step: 0.1 },
    { key: 'c', label: 'tc.sl.shift', min: -5, max: 5, step: 1 },
  ],
};

/** A slider's range, widened so the AI's starting value always fits on it. */
export const sliderRange = (s: GraphSlider, start: number) => ({
  min: Math.min(s.min, start),
  max: Math.max(s.max, start),
});

/** The x range drawn for each function. */
export const GRAPH_X: Record<GraphFn, [number, number]> = {
  quadratic: [-6, 6],
  linear: [-6, 6],
  sine: [-6.3, 6.3],
  exponential: [-4, 4],
};

/** Sample points of the curve, and a y range that shows them well (always including the x-axis, never absurdly tall). */
export function graphSamples(fn: GraphFn, a: number, b: number, c: number, count = 121) {
  const [x0, x1] = GRAPH_X[fn];
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const x = x0 + ((x1 - x0) * i) / (count - 1);
    points.push({ x, y: graphY(fn, a, b, c, x) });
  }
  const ys = points.map((p) => p.y).filter(Number.isFinite);
  let lo = Math.max(-60, Math.min(0, ...ys));
  let hi = Math.min(60, Math.max(0, ...ys));
  if (hi - lo < 4) {
    hi += 2;
    lo -= 2;
  }
  const pad = (hi - lo) * 0.08;
  return {
    points,
    x: [x0, x1] as [number, number],
    y: [lo - pad, hi + pad] as [number, number],
  };
}

/** Where a quadratic crosses the x-axis (none, one or two places), and its turning point. */
export function quadraticFacts(a: number, b: number, c: number): { roots: number[]; vertex?: { x: number; y: number } } {
  if (a === 0) return { roots: b === 0 ? [] : [-c / b] };
  const d = b * b - 4 * a * c;
  const vx = -b / (2 * a);
  const vertex = { x: vx, y: graphY('quadratic', a, b, c, vx) };
  if (d < 0) return { roots: [], vertex };
  if (d === 0) return { roots: [vx], vertex };
  const r = Math.sqrt(d);
  return {
    roots: [(-b - r) / (2 * a), (-b + r) / (2 * a)].sort((m, n) => m - n),
    vertex,
  };
}

/** A number written for reading: at most 2 decimals, a real minus sign. */
export const nice = (n: number, places = 2): string => {
  const v = Math.round(n * 10 ** places) / 10 ** places;
  return (Object.is(v, -0) ? 0 : v).toString().replace('-', '−');
};

/* ------------------------------------------------------------------ simulations */

export interface SimControl {
  key: string;
  label: StringKey;
  unit: string;
  min: number;
  max: number;
  step: number;
  start: number;
}

export const SIM_CONTROLS: Record<SimulationName, SimControl[]> = {
  transformer: [
    {
      key: 'np',
      label: 'tc.sl.np',
      unit: '',
      min: 10,
      max: 1000,
      step: 10,
      start: 100,
    },
    {
      key: 'ns',
      label: 'tc.sl.ns',
      unit: '',
      min: 10,
      max: 1000,
      step: 10,
      start: 400,
    },
    {
      key: 'vp',
      label: 'tc.sl.vp',
      unit: 'V',
      min: 1,
      max: 240,
      step: 1,
      start: 12,
    },
  ],
  'ohms-law': [
    {
      key: 'v',
      label: 'tc.sl.voltage',
      unit: 'V',
      min: 0,
      max: 24,
      step: 0.5,
      start: 6,
    },
    {
      key: 'r',
      label: 'tc.sl.resistance',
      unit: 'Ω',
      min: 1,
      max: 100,
      step: 1,
      start: 10,
    },
  ],
  pendulum: [
    {
      key: 'length',
      label: 'tc.sl.length',
      unit: 'm',
      min: 0.1,
      max: 2,
      step: 0.05,
      start: 1,
    },
  ],
};

/** The starting values: the AI's numbers when they fit on the sliders, otherwise the defaults. */
export function simStart(model: SimulationName, start: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of SIM_CONTROLS[model]) {
    const v = start[c.key];
    out[c.key] = typeof v === 'number' && Number.isFinite(v) ? Math.min(c.max, Math.max(c.min, Math.round(v / c.step) * c.step)) : c.start;
  }
  return out;
}

export const G = 9.81;

/** Ideal transformer: Vs = Vp × Ns / Np. */
export const transformerOut = (np: number, ns: number, vp: number) =>
  ({
    vs: (vp * ns) / np,
    kind: ns > np ? 'step-up' : ns < np ? 'step-down' : 'same',
  }) as const;
/** Ohm's law: I = V / R, P = V × I. */
export const ohmsLaw = (v: number, r: number) => ({ i: v / r, p: (v * v) / r });
/** Simple pendulum, small swings: T = 2π √(L / g). */
export const pendulumPeriod = (length: number) => 2 * Math.PI * Math.sqrt(length / G);

/* ------------------------------------------------------------------ 3D models */

export type Vec3 = [number, number, number];
export interface ModelPart {
  name: StringKey;
  /** Kit colour name, resolved by the view. */
  tone: 'core' | 'primary' | 'secondary' | 'north' | 'south' | 'coil' | 'field';
  /** Each line is a list of points joined in order. */
  lines: Vec3[][];
  dashed?: boolean;
}

function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Vec3[][] {
  const f: Vec3[] = [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y1, z0],
    [x0, y1, z0],
    [x0, y0, z0],
  ];
  const b = f.map(([x, y]) => [x, y, z1] as Vec3);
  return [f, b, ...f.slice(0, 4).map((p, i) => [p, b[i]])];
}

function helix(axis: 'x' | 'y', centre: [number, number], from: number, to: number, radius: number, turns: number): Vec3[][] {
  const pts: Vec3[] = [];
  const steps = Math.max(24, turns * 18);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns * Math.PI * 2;
    const along = from + ((to - from) * i) / steps;
    const u = Math.cos(t) * radius;
    const w = Math.sin(t) * radius;
    pts.push(axis === 'y' ? [centre[0] + u, along, centre[1] + w] : [along, centre[0] + u, centre[1] + w]);
  }
  return [pts];
}

function arc(from: Vec3, to: Vec3, lift: Vec3, steps = 20): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(Math.PI * t);
    pts.push([from[0] + (to[0] - from[0]) * t + lift[0] * s, from[1] + (to[1] - from[1]) * t + lift[1] * s, from[2] + (to[2] - from[2]) * t + lift[2] * s]);
  }
  return pts;
}

export const MODEL_PARTS: Record<Model3D, ModelPart[]> = {
  transformer: [
    {
      name: 'tc.pt.ironCore',
      tone: 'core',
      lines: [...box(-1.3, 1.3, -1.1, 1.1, -0.25, 0.25), ...box(-0.6, 0.6, -0.5, 0.5, -0.25, 0.25)],
    },
    {
      name: 'tc.pt.primaryCoil',
      tone: 'primary',
      lines: helix('y', [-0.95, 0], -0.75, 0.75, 0.45, 6),
    },
    {
      name: 'tc.pt.secondaryCoil',
      tone: 'secondary',
      lines: helix('y', [0.95, 0], -0.85, 0.85, 0.45, 12),
    },
  ],
  'magnet-coil': [
    {
      name: 'tc.pt.north',
      tone: 'north',
      lines: box(-2.3, -1.45, -0.28, 0.28, -0.28, 0.28),
    },
    {
      name: 'tc.pt.south',
      tone: 'south',
      lines: box(-1.45, -0.6, -0.28, 0.28, -0.28, 0.28),
    },
    { name: 'tc.pt.coil', tone: 'coil', lines: helix('x', [0, 0], 0.2, 2.1, 0.6, 8) },
    {
      name: 'tc.pt.field',
      tone: 'field',
      dashed: true,
      lines: [
        arc([-2.3, 0.1, 0], [-0.6, 0.1, 0], [0, 1, 0]),
        arc([-2.3, -0.1, 0], [-0.6, -0.1, 0], [0, -1, 0]),
        arc([-2.3, 0, 0.1], [-0.6, 0, 0.1], [0, 0, 1.1]),
        arc([-2.3, 0, -0.1], [-0.6, 0, -0.1], [0, 0, -1.1]),
      ],
    },
  ],
};

/** Turns a point by `yaw` (around the vertical) and `pitch` (tilting towards the student), then draws it in perspective. */
export function project([x, y, z]: Vec3, yaw: number, pitch: number, scale: number, cx: number, cy: number): { x: number; y: number; depth: number } {
  const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
  const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
  const y2 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
  const z2 = y * Math.sin(pitch) + z1 * Math.cos(pitch);
  const k = 6 / (6 + z2);
  return { x: cx + x1 * scale * k, y: cy - y2 * scale * k, depth: z2 };
}
