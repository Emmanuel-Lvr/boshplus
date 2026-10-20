// Copied from src/studytools/units/convert.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
import { formatNumber } from '../math/format';

import { UNIT_CATEGORIES, type Quantity, type Unit, type UnitCategory } from './data';

export class ConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConversionError';
  }
}

export const getCategory = (id: string): UnitCategory | undefined => UNIT_CATEGORIES.find((c) => c.id === id);

/** The quantity that holds a unit id, in a category (a unit id is unique inside its quantity, not across them). */
export function findQuantity(category: UnitCategory, quantityId?: string): Quantity {
  return category.quantities.find((q) => q.id === quantityId) ?? category.quantities[0];
}

export const getUnit = (quantity: Quantity, unitId: string): Unit | undefined => quantity.units.find((x) => x.id === unitId);

/** Lowest temperature there is: nothing can be colder than absolute zero. */
const ABSOLUTE_ZERO_K = 0;

export type ConvertResult = { ok: true; value: number } | { ok: false; error: string };

/** Parses what a student typed into a number: "1,5" and "1.5" both work, "1e3" works, "abc" does not. */
export function parseQuantity(text: string): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = text.trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (trimmed === '' || trimmed === '-' || trimmed === '.') return { ok: false, error: 'Enter a number.' };
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) return { ok: false, error: 'Use digits only, for example 12.5 or 1e3.' };
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { ok: false, error: 'That number is too large.' };
  return { ok: true, value };
}

/**
 * Converts a value inside one quantity. Both units must belong to the quantity: asking for metres in kilograms is refused,
 * not guessed at. A temperature below absolute zero is refused too.
 */
export function convert(quantity: Quantity, fromId: string, toId: string, value: number): ConvertResult {
  const from = getUnit(quantity, fromId);
  const to = getUnit(quantity, toId);
  if (!from || !to) return { ok: false, error: `${fromId} and ${toId} are not both ${quantity.name.toLowerCase()} units, so they cannot be converted into each other.` };
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a number.' };
  const base = from.toBase ? from.toBase(value) : value * from.factor;
  if (quantity.id === 'temperature' && base < ABSOLUTE_ZERO_K - 1e-9) return { ok: false, error: 'That is below absolute zero (0 K), the lowest temperature there is.' };
  const out = to.fromBase ? to.fromBase(base) : base / to.factor;
  if (!Number.isFinite(out)) return { ok: false, error: 'The result is too large to show.' };
  // Removes the 1e-14 residue that unit round trips leave (100 °C → 212.00000000000006 °F).
  return { ok: true, value: Number(out.toPrecision(12)) };
}

/** The line that shows how the conversion is done: "1 km = 1000 m", or the temperature formula. */
export function formulaLine(quantity: Quantity, fromId: string, toId: string): string {
  const from = getUnit(quantity, fromId);
  const to = getUnit(quantity, toId);
  if (!from || !to) return '';
  if (quantity.id === 'temperature') {
    const key = `${from.id}>${to.id}`;
    const table: Record<string, string> = {
      'c>f': '°F = °C × 9/5 + 32',
      'f>c': '°C = (°F − 32) × 5/9',
      'c>k': 'K = °C + 273.15',
      'k>c': '°C = K − 273.15',
      'f>k': 'K = (°F − 32) × 5/9 + 273.15',
      'k>f': '°F = (K − 273.15) × 9/5 + 32',
      'c>r': '°R = (°C + 273.15) × 9/5',
      'r>c': '°C = °R × 5/9 − 273.15',
      'f>r': '°R = °F + 459.67',
      'r>f': '°F = °R − 459.67',
      'k>r': '°R = K × 9/5',
      'r>k': 'K = °R × 5/9',
    };
    return from.id === to.id ? `${to.symbol} = ${from.symbol}` : (table[key] ?? '');
  }
  const ratio = from.factor / to.factor;
  return `1 ${from.symbol} = ${formatNumber(Number(ratio.toPrecision(10)), 10)} ${to.symbol}`;
}

/** "5 km → 5000 m" as a saved entry. */
export interface ConversionRecord {
  category: string;
  quantity: string;
  from: string;
  to: string;
  /** What was typed, so it can be put back. */
  input: string;
}

export const sameConversion = (a: Pick<ConversionRecord, 'category' | 'quantity' | 'from' | 'to'>, b: Pick<ConversionRecord, 'category' | 'quantity' | 'from' | 'to'>) =>
  a.category === b.category && a.quantity === b.quantity && a.from === b.from && a.to === b.to;

/** Result text with units, for copying: "5000 m". */
export function resultText(value: number, unit: Unit): string {
  return `${formatNumber(value, 10)} ${unit.symbol}`;
}
