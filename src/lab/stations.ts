/**
 * Physics practical exam mode: four timed stations (vernier calipers, micrometer, refraction, a resistor), done under exam
 * rules with no hints, then marked together: one mark for the value and one for giving it to the right precision.
 */

import { newCircuit } from './circuit';
import { closeTo, parseNumber, pick, randomStep, sigFigs, type Rng } from './numbers';

export type StationId = 'vernier' | 'micrometer' | 'refraction' | 'resistor';

export interface Station {
  id: StationId;
  title: string;
  task: string;
  unit: string;
  /** The value the apparatus shows, and the numbers needed to draw it. */
  answer: number;
  data: Record<string, number>;
  precision: string;
}

export const STATION_SECONDS = 180;

/** Refractive index of the glass block. */
const GLASS = 1.5;

export function newStations(rng: Rng = Math.random): Station[] {
  const vernier = randomStep(12.0, 48.0, 0.1, rng);
  const micrometer = randomStep(0.2, 1.48, 0.01, rng);
  const i = pick([30, 35, 40, 45, 50, 55, 60], rng);
  const r = Math.round(((Math.asin(Math.sin((i * Math.PI) / 180) / GLASS) * 180) / Math.PI) * 2) / 2;
  const c = newCircuit(rng);
  return [
    { id: 'vernier', title: 'Vernier calipers', task: 'Read the length of the rod on the vernier calipers.', unit: 'mm', answer: vernier, data: { reading: vernier }, precision: 'to 0.1 mm' },
    { id: 'micrometer', title: 'Micrometer screw gauge', task: 'Read the diameter of the wire on the micrometer.', unit: 'mm', answer: micrometer, data: { reading: micrometer }, precision: 'to 0.01 mm' },
    { id: 'refraction', title: 'Refraction through a glass block', task: 'Find the refractive index n = sin i ÷ sin r of the glass.', unit: '', answer: Math.sin((i * Math.PI) / 180) / Math.sin((r * Math.PI) / 180), data: { i, r }, precision: 'to 3 significant figures' },
    { id: 'resistor', title: 'Current and voltage of a resistor', task: 'Find the resistance of R from the meter readings.', unit: 'Ω', answer: c.voltage / c.current, data: { current: c.current, voltage: c.voltage }, precision: 'to 2 or 3 significant figures' },
  ];
}

export interface StationMark {
  id: StationId;
  value: boolean;
  precise: boolean;
  note: string;
}

const decimals = (text: string) => (text.includes('.') ? text.trim().split('.')[1].length : 0);

export function markStation(s: Station, text: string): StationMark {
  const v = parseNumber(text);
  const t = text.trim();
  switch (s.id) {
    case 'vernier': {
      const value = v !== null && Math.abs(v - s.answer) < 0.051;
      const precise = value && decimals(t) === 1;
      return { id: s.id, value, precise, note: `The zero of the vernier is past ${Math.floor(s.answer)} mm on the main scale, and vernier mark ${Math.round((s.answer % 1) * 10)} lines up: ${s.answer.toFixed(1)} mm.` };
    }
    case 'micrometer': {
      const value = v !== null && Math.abs(v - s.answer) < 0.0051;
      const precise = value && decimals(t) === 2;
      const sleeve = Math.floor(s.answer * 2) / 2;
      return { id: s.id, value, precise, note: `Sleeve ${sleeve.toFixed(1)} mm plus thimble ${Math.round((s.answer - sleeve) * 100)} × 0.01 mm = ${s.answer.toFixed(2)} mm.` };
    }
    case 'refraction': {
      const value = closeTo(v, s.answer, 0.01);
      const precise = value && sigFigs(t) === 3;
      return { id: s.id, value, precise, note: `n = sin ${s.data.i}° ÷ sin ${s.data.r}° = ${s.answer.toPrecision(3)}.` };
    }
    case 'resistor': {
      const value = closeTo(v, s.answer, 0.02);
      const sf = sigFigs(t);
      const precise = value && sf !== null && sf >= 2 && sf <= 3;
      return { id: s.id, value, precise, note: `R = V ÷ I = ${s.data.voltage.toFixed(2)} ÷ ${s.data.current.toFixed(2)} = ${s.answer.toPrecision(2)} Ω.` };
    }
  }
}

/** 2 marks a station: 8 in all. */
export const STATIONS_MAX = 8;
