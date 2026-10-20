// Copied from src/studytools/math/format.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
/**
 * Showing numbers. The number a calculation produced is kept whole; only what is drawn is rounded, so a result reused in
 * the next calculation is the exact value, not the rounded text on screen.
 */

/** Significant digits shown: a double holds about 15-17, so 12 hides arithmetic noise like 0.30000000000000004. */
export const DISPLAY_DIGITS = 12;

/** "1234.5", "1.2346e+15", "0.00001234" → "1.234e-5". Never returns "NaN" or "Infinity": callers check first. */
export function formatNumber(value: number, digits: number = DISPLAY_DIGITS): string {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || abs < 1e-6) {
    const [mantissa, exponent] = value.toExponential(digits - 1).split('e');
    const clean = mantissa.includes('.') ? mantissa.replace(/\.?0+$/, '') : mantissa;
    return `${clean}e${Number(exponent)}`;
  }
  const rounded = Number(value.toPrecision(digits));
  // toPrecision can still give an exponent for very small values; toFixed with enough places never does in this range.
  const text = String(rounded);
  if (!/e/i.test(text)) return text;
  return rounded.toFixed(Math.min(20, digits + 6)).replace(/\.?0+$/, '');
}

/** The number as text to put back into an expression: as exact as a double allows, without trailing float noise. */
export function expressionText(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Number(value.toPrecision(15)));
}

/** Group thousands with thin spaces for reading ("1 234 567.89"); used for long integers only. */
export function groupDigits(text: string): string {
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(text);
  if (!m || m[2].length <= 4) return text;
  return `${m[1]}${m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${m[3] ?? ''}`;
}

export interface Fraction {
  numerator: number;
  denominator: number;
}

/**
 * The simple fraction a decimal stands for ("0.75" → 3/4), found with continued fractions, or null when it is not one
 * (an irrational result such as √2 or π has no small fraction that is equal to it, only ones that are close).
 */
export function toFraction(value: number, maxDenominator = 10_000): Fraction | null {
  if (!Number.isFinite(value) || Number.isInteger(value)) return null;
  const sign = value < 0 ? -1 : 1;
  const target = Math.abs(value);
  let h1 = 1;
  let h0 = 0;
  let k1 = 0;
  let k0 = 1;
  let b = target;
  for (let i = 0; i < 40; i += 1) {
    const a = Math.floor(b);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDenominator) return null;
    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;
    // Equal to within the noise of a double: this is the fraction.
    if (Math.abs(target - h1 / k1) <= 1e-12 * Math.max(1, target)) return k1 === 1 ? null : { numerator: sign * h1, denominator: k1 };
    const rest = b - a;
    if (rest < 1e-15) return null;
    b = 1 / rest;
  }
  return null;
}

export const fractionText = (f: Fraction) => `${f.numerator}/${f.denominator}`;
