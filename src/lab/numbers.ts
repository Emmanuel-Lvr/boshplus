/**
 * Number helpers for the Practical Lab: rounding, the 2-decimal-place rule for burette readings, and reading what a student
 * typed ("0.0965", "2.413e-3", "2.413 × 10^-3"). Parsing is a fixed pattern, never eval.
 */

export type Rng = () => number;

/** Rounded to 2 decimal places, without the 0.1 + 0.2 floating-point fuzz. */
export const round2 = (v: number): number => Math.round((v + Number.EPSILON) * 100) / 100;

/** A burette value as written in a results table: always 2 decimal places. */
export const fmt2 = (v: number): string => round2(v).toFixed(2);

/** True when two values are the same to within a hundredth of a hundredth (float-safe equality for cm³ values). */
export const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** A random value from `min` to `max` (both included), in steps of `step`. */
export function randomStep(min: number, max: number, step: number, rng: Rng = Math.random): number {
  const steps = Math.round((max - min) / step);
  return round2(min + Math.floor(rng() * (steps + 1)) * step);
}

export function pick<T>(list: readonly T[], rng: Rng = Math.random): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A burette reading written the way examiners want it: digits, a point, exactly two decimals ("24.10", "0.00"). */
export const isTwoDp = (text: string): boolean => /^\d{1,2}\.\d{2}$/.test(text.trim());

const SUPERSCRIPT: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

/**
 * A number the student typed, or null. Takes plain decimals, a comma as the decimal point, "2.413e-3" and
 * "2.413 × 10^-3" (or x, *, and superscript powers).
 */
export function parseNumber(text: string): number | null {
  let s = text.trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g, (c) => SUPERSCRIPT[c] ?? c);
  s = s.replace(/\s+/g, '').replace(/,/g, '.');
  if (s === '') return null;
  const sci = /^([+-]?\d*\.?\d+)(?:[x×*]10\^?([+-]?\d+))$/i.exec(s);
  if (sci) return Number(sci[1]) * 10 ** Number(sci[2]);
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Within `rel` (0.01 = 1 %) of the expected value. */
export function closeTo(value: number | null, expected: number, rel: number): boolean {
  if (value === null || !Number.isFinite(value)) return false;
  if (expected === 0) return Math.abs(value) < 1e-12;
  return Math.abs(value - expected) / Math.abs(expected) <= rel;
}

/** How many significant figures a typed number shows ("6.0" → 2, "0.0965" → 3, "6" → 1, "10" → 2). Null when it is not a number. */
export function sigFigs(text: string): number | null {
  const s = text.trim().replace(/^[+-]/, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const digits = s.replace('.', '').replace(/^0+/, '');
  if (digits === '') return 1;
  // A whole number's trailing zeros are counted too ("10 Ω" is read as 2 s.f., as examiners do with meter values).
  return digits.length;
}

const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
const superscript = (n: number) => `${n < 0 ? '⁻' : ''}${String(Math.abs(n)).split('').map((d) => SUP[Number(d)]).join('')}`;

/** Standard form with `sf` significant figures: 2.413 × 10⁻³. */
export function fmtSci(v: number, sf = 4): string {
  if (v === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(v)));
  const mant = v / 10 ** exp;
  return `${mant.toFixed(sf - 1)} × 10${superscript(exp)}`;
}

/** A value to `sf` significant figures, as text (0.0965). */
export const fmtSf = (v: number, sf = 3): string => Number(v.toPrecision(sf)).toString();
