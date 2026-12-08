/**
 * The simple pendulum (A Level Physics): time 20 swings at four lengths, plot T² against l, and find g from the gradient,
 * g = 4π² ÷ gradient. The pendulum swings at its real period, so the student's own timing gives the scatter.
 */

import { closeTo, parseNumber, sigFigs } from './numbers';

export const G = 9.81;
export const SWINGS = 20;
export const LENGTHS = [0.2, 0.4, 0.6, 0.8];

/** The period of a simple pendulum, T = 2π√(l/g). */
export const period = (length: number, g = G): number => 2 * Math.PI * Math.sqrt(length / g);

export interface PendulumRow {
  length: number;
  /** The time for the swings, as the stopwatch showed it (to 0.1 s). */
  time: number;
  /** How many swings the counter showed when the student stopped. */
  counted: number;
}

export const rowT = (r: PendulumRow): number => r.time / SWINGS;
export const rowT2 = (r: PendulumRow): number => rowT(r) ** 2;

/** The best straight line through the origin: gradient = Σ(l·T²) ÷ Σ(l²). */
export function gradientThroughOrigin(rows: PendulumRow[]): number {
  const sxy = rows.reduce((s, r) => s + r.length * rowT2(r), 0);
  const sxx = rows.reduce((s, r) => s + r.length * r.length, 0);
  return sxx ? sxy / sxx : 0;
}

/** The gradient triangle drawn on the graph: as big as the line allows, from l = 0.10 m to 0.90 m. */
export function gradientTriangle(gradient: number) {
  return { x1: 0.1, x2: 0.9, dl: 0.8, dT2: gradient * 0.8, y1: gradient * 0.1, y2: gradient * 0.9 };
}

export const gFromGradient = (gradient: number): number => (gradient ? (4 * Math.PI * Math.PI) / gradient : 0);

export interface PendulumMarks {
  total: number;
  max: number;
  notes: { ok: boolean; text: string }[];
  gradient: number;
  g: number;
}

/**
 * 5 marks: timing exactly 20 swings each time (2), the gradient from the triangle (1), g from the student's own gradient
 * (1, error carried forward), and g to 3 significant figures (1).
 */
export function markPendulum(rows: PendulumRow[], gradientText: string, gText: string): PendulumMarks {
  const notes: PendulumMarks['notes'] = [];
  const exact = rows.filter((r) => r.counted === SWINGS).length;
  const timing = exact === rows.length ? 2 : exact >= rows.length / 2 ? 1 : 0;
  notes.push(timing === 2 ? { ok: true, text: 'You timed exactly 20 swings every time.' } : { ok: false, text: `Stop the clock on the 20th swing: ${rows.length - exact} of your timings counted a different number of swings.` });

  const best = gradientThroughOrigin(rows);
  const gradient = parseNumber(gradientText);
  const gradOk = closeTo(gradient, best, 0.02);
  const tri = gradientTriangle(best);
  notes.push(gradOk ? { ok: true, text: `Gradient = ${tri.dT2.toFixed(2)} ÷ ${tri.dl.toFixed(2)} = ${best.toFixed(2)} s² m⁻¹, from a big triangle.` } : { ok: false, text: `Gradient = ΔT² ÷ Δl from the big triangle = ${tri.dT2.toFixed(2)} ÷ ${tri.dl.toFixed(2)} = ${best.toFixed(2)} s² m⁻¹.` });

  const used = gradient && gradient > 0 ? gradient : best;
  const gExpected = gFromGradient(used);
  const g = parseNumber(gText);
  const gOk = closeTo(g, gExpected, 0.02);
  notes.push(gOk ? { ok: true, text: `g = 4π² ÷ ${used.toFixed(2)} = ${gExpected.toFixed(2)} m s⁻². The accepted value is 9.81.` } : { ok: false, text: `g = 4π² ÷ gradient = 39.5 ÷ ${used.toFixed(2)} = ${gExpected.toFixed(2)} m s⁻².` });

  const sfOk = gOk && sigFigs(gText.trim()) === 3;
  notes.push(sfOk ? { ok: true, text: 'Given to 3 significant figures, like your data.' } : { ok: false, text: 'Give g to 3 significant figures, such as 9.80 m s⁻².' });

  return { total: timing + (gradOk ? 1 : 0) + (gOk ? 1 : 0) + (sfOk ? 1 : 0), max: 5, notes, gradient: used, g: g ?? gExpected };
}
