/**
 * The circuit builder: place an ammeter and a voltmeter to measure the resistance of R, then work out R = V ÷ I from the
 * meter readings.
 */

import { closeTo, parseNumber, pick, round2, sigFigs, type Rng } from './numbers';

export type Meter = '' | 'A' | 'V';
/** Tapping a spot cycles: empty → ammeter → voltmeter → empty. */
export const NEXT_METER: Record<Meter, Meter> = { '': 'A', A: 'V', V: '' };

export type CircuitVerdict = 'ok' | 'short' | 'noCurrent' | 'missing';

/** `across` is the spot in parallel with R, `loop` the spot in the main loop. */
export function circuitVerdict(across: Meter, loop: Meter): CircuitVerdict {
  if (loop === 'A' && across === 'V') return 'ok';
  if (across === 'A') return 'short';
  if (loop === 'V') return 'noCurrent';
  return 'missing';
}

export const VERDICT_TEXT: Record<CircuitVerdict, { title: string; body: string }> = {
  ok: { title: 'Correct! Now read the meters', body: 'Ammeter in series with R, voltmeter in parallel across it. Use the readings to work out R.' },
  short: { title: 'Short circuit!', body: 'An ammeter has almost no resistance. Across R it takes all the current, so R is bypassed. Put it in the main loop.' },
  noCurrent: { title: 'Almost no current flows', body: 'A voltmeter has a very high resistance. In series it stops the current. It belongs across R.' },
  missing: { title: 'Both meters are needed', body: 'Place an ammeter and a voltmeter, then switch on.' },
};

export interface CircuitSetup {
  /** The resistance of R in ohms. */
  r: number;
  current: number;
  voltage: number;
}

const PAIRS: CircuitSetup[] = [
  { r: 6.0, current: 0.25, voltage: 1.5 },
  { r: 5.0, current: 0.3, voltage: 1.5 },
  { r: 4.0, current: 0.45, voltage: 1.8 },
  { r: 8.0, current: 0.15, voltage: 1.2 },
  { r: 10.0, current: 0.2, voltage: 2.0 },
  { r: 12.0, current: 0.2, voltage: 2.4 },
  { r: 6.8, current: 0.25, voltage: 1.7 },
];

export const newCircuit = (rng: Rng = Math.random): CircuitSetup => pick(PAIRS, rng);

export interface CircuitMarks {
  total: number;
  max: number;
  valueOk: boolean;
  figuresOk: boolean;
  note: string;
}

/**
 * 4 marks: the ammeter and the voltmeter each placed right at the first switch-on, R worked out right, and R given to 2 or 3
 * significant figures (the readings have 2 or 3).
 */
export function markCircuit(setup: CircuitSetup, firstTry: { ammeter: boolean; voltmeter: boolean }, rText: string): CircuitMarks {
  const value = parseNumber(rText);
  const valueOk = closeTo(value, round2(setup.voltage / setup.current), 0.02);
  const sf = sigFigs(rText);
  const figuresOk = valueOk && sf !== null && sf >= 2 && sf <= 3;
  const total = (firstTry.ammeter ? 1 : 0) + (firstTry.voltmeter ? 1 : 0) + (valueOk ? 1 : 0) + (figuresOk ? 1 : 0);
  const exact = (setup.voltage / setup.current).toPrecision(2);
  const note = !valueOk
    ? `R = V ÷ I = ${setup.voltage.toFixed(2)} ÷ ${setup.current.toFixed(2)} = ${exact} Ω.`
    : !figuresOk
      ? `Right value. Give it to 2 or 3 significant figures, like the readings: ${exact} Ω.`
      : `R = ${setup.voltage.toFixed(2)} ÷ ${setup.current.toFixed(2)} = ${exact} Ω. Change the current and repeat to plot a graph of V against I.`;
  return { total, max: 4, valueOk, figuresOk, note };
}
