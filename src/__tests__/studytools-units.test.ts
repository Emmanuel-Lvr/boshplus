import { describe, expect, it } from '@jest/globals';

import icons from '@/components/ui/material-symbols.json';
import { UNIT_CATEGORIES } from '@/studytools/units/data';
import { convert, findQuantity, formulaLine, getCategory, parseQuantity } from '@/studytools/units/convert';

const q = (category: string, quantity?: string) => findQuantity(getCategory(category)!, quantity);
const conv = (category: string, from: string, to: string, value: number, quantity?: string) => {
  const r = convert(q(category, quantity), from, to, value);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

describe('unit conversion', () => {
  it('length', () => {
    expect(conv('length', 'km', 'm', 1)).toBe(1000);
    expect(conv('length', 'mi', 'km', 1)).toBeCloseTo(1.609344, 9);
    expect(conv('length', 'in', 'cm', 1)).toBeCloseTo(2.54, 12);
    expect(conv('length', 'ft', 'in', 1)).toBeCloseTo(12, 12);
    expect(conv('length', 'cm', 'mm', 2.5)).toBe(25);
  });

  it('mass', () => {
    expect(conv('mass', 'kg', 'g', 2)).toBe(2000);
    expect(conv('mass', 'lb', 'kg', 1)).toBeCloseTo(0.45359237, 10);
    expect(conv('mass', 'kg', 'lb', 1)).toBeCloseTo(2.20462262, 7);
    expect(conv('mass', 't', 'kg', 1.5)).toBe(1500);
  });

  it('temperature: Celsius, Fahrenheit and Kelvin with the right offsets', () => {
    expect(conv('temperature', 'c', 'f', 100)).toBe(212);
    expect(conv('temperature', 'c', 'f', 0)).toBe(32);
    expect(conv('temperature', 'c', 'f', 37)).toBeCloseTo(98.6, 10);
    expect(conv('temperature', 'f', 'c', 212)).toBe(100);
    expect(conv('temperature', 'f', 'c', -40)).toBe(-40);
    expect(conv('temperature', 'f', 'k', 32)).toBeCloseTo(273.15, 10);
    expect(conv('temperature', 'f', 'k', 212)).toBeCloseTo(373.15, 10);
    expect(conv('temperature', 'k', 'c', 0)).toBeCloseTo(-273.15, 10);
    expect(conv('temperature', 'c', 'k', 25)).toBeCloseTo(298.15, 10);
    expect(conv('temperature', 'k', 'f', 0)).toBeCloseTo(-459.67, 10);
    expect(conv('temperature', 'c', 'c', 21.5)).toBe(21.5);
  });

  it('refuses a temperature below absolute zero', () => {
    const r = convert(q('temperature'), 'c', 'k', -300);
    expect(r.ok).toBe(false);
    expect(convert(q('temperature'), 'k', 'c', -1).ok).toBe(false);
    expect(convert(q('temperature'), 'c', 'k', -273.15).ok).toBe(true);
  });

  it('area, volume, time, speed', () => {
    expect(conv('area', 'ha', 'm2', 1)).toBe(10000);
    expect(conv('area', 'ac', 'm2', 1)).toBeCloseTo(4046.8564224, 7);
    expect(conv('volume', 'l', 'ml', 1)).toBeCloseTo(1000, 9);
    expect(conv('volume', 'galus', 'l', 1)).toBeCloseTo(3.785411784, 9);
    expect(conv('time', 'h', 'min', 1.5)).toBe(90);
    expect(conv('time', 'd', 'h', 1)).toBe(24);
    expect(conv('speed', 'kmh', 'ms', 36)).toBe(10);
    expect(conv('speed', 'mph', 'kmh', 60)).toBeCloseTo(96.56064, 8);
  });

  it('acceleration, force, energy, power, pressure, density, frequency', () => {
    expect(conv('acceleration', 'g', 'ms2', 1)).toBeCloseTo(9.80665, 10);
    expect(conv('force', 'kgf', 'n', 1)).toBeCloseTo(9.80665, 10);
    expect(conv('energy', 'kwh', 'j', 1)).toBe(3.6e6);
    expect(conv('energy', 'kcal', 'kj', 1)).toBeCloseTo(4.184, 10);
    expect(conv('power', 'kw', 'w', 2)).toBe(2000);
    expect(conv('power', 'hp', 'w', 1)).toBeCloseTo(745.6998716, 6);
    expect(conv('pressure', 'atm', 'kpa', 1)).toBeCloseTo(101.325, 10);
    expect(conv('pressure', 'bar', 'pa', 1)).toBe(100000);
    expect(conv('pressure', 'mmhg', 'pa', 760)).toBeCloseTo(101325, 0);
    expect(conv('density', 'gcm3', 'kgm3', 2.7)).toBeCloseTo(2700, 9);
    expect(conv('frequency', 'khz', 'hz', 2.4)).toBe(2400);
    expect(conv('frequency', 'rpm', 'hz', 60)).toBe(1);
  });

  it('electrical units, inside each quantity', () => {
    expect(conv('electrical', 'ma', 'a', 250, 'current')).toBe(0.25);
    expect(conv('electrical', 'kv', 'v', 11, 'voltage')).toBe(11000);
    expect(conv('electrical', 'kohm', 'ohm', 4.7, 'resistance')).toBe(4700);
    expect(conv('electrical', 'uf', 'f', 100, 'capacitance')).toBeCloseTo(0.0001, 12);
    expect(conv('electrical', 'mah', 'c', 1000, 'charge')).toBeCloseTo(3600, 9);
  });

  it('refuses units that are not in the same quantity (no nonsense conversions)', () => {
    // metres is not a mass; volts is not a current.
    expect(convert(q('mass'), 'kg', 'm', 1).ok).toBe(false);
    expect(convert(q('electrical', 'voltage'), 'v', 'a', 1).ok).toBe(false);
    expect(convert(q('length'), 'km', 'nope', 1).ok).toBe(false);
  });

  it('parses what is typed', () => {
    expect(parseQuantity('12.5')).toEqual({ ok: true, value: 12.5 });
    expect(parseQuantity('1,5')).toEqual({ ok: true, value: 1.5 });
    expect(parseQuantity(' -3 ')).toEqual({ ok: true, value: -3 });
    expect(parseQuantity('1e3')).toEqual({ ok: true, value: 1000 });
    expect(parseQuantity('.5')).toEqual({ ok: true, value: 0.5 });
    for (const bad of ['', '-', 'abc', '1.2.3', '12 kg', '1e', 'Infinity', 'NaN', '1e999', '--1']) {
      expect(parseQuantity(bad).ok).toBe(false);
    }
  });

  it('shows the working', () => {
    expect(formulaLine(q('length'), 'km', 'm')).toBe('1 km = 1000 m');
    expect(formulaLine(q('temperature'), 'c', 'f')).toBe('°F = °C × 9/5 + 32');
    expect(formulaLine(q('temperature'), 'f', 'k')).toBe('K = (°F − 32) × 5/9 + 273.15');
    expect(formulaLine(q('length'), 'in', 'cm')).toBe('1 in = 2.54 cm');
  });

  it('has sound data: unique ids, positive factors, only known icons, every category non-empty', () => {
    const known = icons as Record<string, number>;
    for (const category of UNIT_CATEGORIES) {
      expect(known[category.icon]).toBeDefined();
      expect(category.quantities.length).toBeGreaterThan(0);
      for (const quantity of category.quantities) {
        const ids = quantity.units.map((u) => u.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(quantity.units.length).toBeGreaterThanOrEqual(2);
        for (const u of quantity.units) {
          if (!u.toBase) expect(u.factor).toBeGreaterThan(0);
          expect(u.symbol.length).toBeGreaterThan(0);
        }
      }
    }
    expect(UNIT_CATEGORIES.map((c) => c.id)).toEqual(['length', 'mass', 'temperature', 'area', 'volume', 'time', 'speed', 'acceleration', 'force', 'energy', 'power', 'pressure', 'density', 'frequency', 'electrical']);
  });

  it('round trips come back to the start', () => {
    for (const category of UNIT_CATEGORIES) for (const quantity of category.quantities) {
      const [a, b] = [quantity.units[0], quantity.units[quantity.units.length - 1]];
      const there = convert(quantity, a.id, b.id, 7.5);
      expect(there.ok).toBe(true);
      if (!there.ok) continue;
      const back = convert(quantity, b.id, a.id, there.value);
      expect(back.ok && back.value).toBeCloseTo(7.5, 6);
    }
  });
});
