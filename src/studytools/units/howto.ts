// Kept apart from convert.ts, which the website copies word for word.
import { getUnit } from './convert';
import type { Quantity } from './data';

export type HowStep = { do: 'add' | 'sub' | 'times' | 'divide'; n: number };
/** How the conversion is done by hand: one fact and one sum for most units, a few steps for temperature. */
export type How = { kind: 'same' } | { kind: 'times' | 'divide'; n: number } | { kind: 'steps'; steps: HowStep[] };

const add = (n: number): HowStep => ({ do: 'add', n });
const sub = (n: number): HowStep => ({ do: 'sub', n });
const x95: HowStep[] = [{ do: 'times', n: 9 }, { do: 'divide', n: 5 }];
const x59: HowStep[] = [{ do: 'times', n: 5 }, { do: 'divide', n: 9 }];
const TEMPERATURE_STEPS: Record<string, HowStep[]> = {
  'c>f': [...x95, add(32)],
  'f>c': [sub(32), ...x59],
  'c>k': [add(273.15)],
  'k>c': [sub(273.15)],
  'f>k': [sub(32), ...x59, add(273.15)],
  'k>f': [sub(273.15), ...x95, add(32)],
  'c>r': [add(273.15), ...x95],
  'r>c': [...x59, sub(273.15)],
  'f>r': [add(459.67)],
  'r>f': [sub(459.67)],
  'k>r': x95,
  'r>k': x59,
};

export function howTo(quantity: Quantity, fromId: string, toId: string): How {
  const from = getUnit(quantity, fromId);
  const to = getUnit(quantity, toId);
  if (!from || !to || from.id === to.id) return { kind: 'same' };
  if (quantity.id === 'temperature') return { kind: 'steps', steps: TEMPERATURE_STEPS[`${from.id}>${to.id}`] ?? [] };
  const ratio = Number((from.factor / to.factor).toPrecision(10));
  if (ratio === 1) return { kind: 'same' };
  // Always the bigger number: "1 in = 2.54 cm, so divide by 2.54" is easier than "multiply by 0.3937007874".
  return ratio > 1 ? { kind: 'times', n: ratio } : { kind: 'divide', n: Number((to.factor / from.factor).toPrecision(10)) };
}
