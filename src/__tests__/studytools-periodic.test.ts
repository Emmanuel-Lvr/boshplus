import { describe, expect, it } from '@jest/globals';

import { CATEGORY_ORDER, ELEMENTS, getElement, getElementBySymbol, LATIN_NAME, tablePosition } from '@/studytools/chemistry/elements';
import { filterByCategory, oxidationText, prettyConfiguration, searchElements } from '@/studytools/chemistry/search';
import { shellOccupancy, shellsFor } from '@/studytools/chemistry/shells';

const NOBLE_CORE: Record<string, number> = { He: 2, Ne: 10, Ar: 18, Kr: 36, Xe: 54, Rn: 86 };
const electronsIn = (config: string): number => {
  let total = 0;
  for (const part of config.split(' ')) {
    const core = /^\[(\w+)\]$/.exec(part);
    if (core) total += NOBLE_CORE[core[1]];
    else {
      const m = /^(\d)([spdf])(\d+)$/.exec(part);
      if (!m) throw new Error(`Bad orbital ${part}`);
      total += Number(m[3]);
    }
  }
  return total;
};
const CAPACITY: Record<string, number> = { s: 2, p: 6, d: 10, f: 14 };

describe('the periodic table data', () => {
  it('has exactly the 118 elements, numbered 1 to 118 with no gaps or repeats', () => {
    expect(ELEMENTS).toHaveLength(118);
    expect(ELEMENTS.map((e) => e.number)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
    expect(new Set(ELEMENTS.map((e) => e.symbol)).size).toBe(118);
    expect(new Set(ELEMENTS.map((e) => e.name)).size).toBe(118);
  });

  it('every electron configuration adds up to the atomic number', () => {
    for (const e of ELEMENTS) {
      expect({ symbol: e.symbol, electrons: electronsIn(e.electronConfiguration) }).toEqual({ symbol: e.symbol, electrons: e.number });
    }
  });

  it('no orbital holds more electrons than it can', () => {
    for (const e of ELEMENTS) {
      for (const part of e.electronConfiguration.split(' ')) {
        const m = /^\d([spdf])(\d+)$/.exec(part);
        if (m) expect({ symbol: e.symbol, part, ok: Number(m[2]) <= CAPACITY[m[1]] }).toEqual({ symbol: e.symbol, part, ok: true });
      }
    }
  });

  it('every element has a place of its own in the table', () => {
    const seen = new Map<string, string>();
    for (const e of ELEMENTS) {
      const { row, column } = tablePosition(e);
      const key = `${row}:${column}`;
      expect({ key, clash: seen.get(key) }).toEqual({ key, clash: undefined });
      seen.set(key, e.symbol);
      expect(column).toBeGreaterThanOrEqual(1);
      expect(column).toBeLessThanOrEqual(18);
    }
    expect(tablePosition(getElement(1)!)).toEqual({ row: 1, column: 1 });
    expect(tablePosition(getElement(2)!)).toEqual({ row: 1, column: 18 });
    expect(tablePosition(getElement(26)!)).toEqual({ row: 4, column: 8 });
    expect(tablePosition(getElement(57)!)).toEqual({ row: 8, column: 3 });
    expect(tablePosition(getElement(71)!)).toEqual({ row: 8, column: 17 });
    expect(tablePosition(getElement(103)!)).toEqual({ row: 9, column: 17 });
    expect(tablePosition(getElement(118)!)).toEqual({ row: 7, column: 18 });
  });

  it('atomic masses rise with atomic number, apart from the known reversals', () => {
    // Ar-K, Co-Ni and Te-I are the textbook inversions. Th-Pa, U-Np and Pu-Am come from comparing a standard atomic weight with the
    // mass number of a longest-lived isotope (Np and Am have no standard weight).
    const allowed = new Set(['Ar>K', 'Co>Ni', 'Te>I', 'Th>Pa', 'U>Np', 'Pu>Am']);
    for (let i = 1; i < ELEMENTS.length; i += 1) {
      const a = ELEMENTS[i - 1];
      const b = ELEMENTS[i];
      if (b.mass < a.mass) expect({ pair: `${a.symbol}>${b.symbol}`, allowed: allowed.has(`${a.symbol}>${b.symbol}`) }).toEqual({ pair: `${a.symbol}>${b.symbol}`, allowed: true });
    }
    // Ar-K, Co-Ni and Te-I are the textbook inversions.
    expect(getElementBySymbol('Ar')!.mass).toBeGreaterThan(getElementBySymbol('K')!.mass);
    expect(getElementBySymbol('Co')!.mass).toBeGreaterThan(getElementBySymbol('Ni')!.mass);
    expect(getElementBySymbol('Te')!.mass).toBeGreaterThan(getElementBySymbol('I')!.mass);
  });

  it('periods and blocks follow the table', () => {
    for (const e of ELEMENTS) {
      expect([1, 2, 3, 4, 5, 6, 7]).toContain(e.period);
      if (e.group === null) expect(e.block).toBe('f');
      if (e.group !== null && e.group <= 2) expect(e.block).toBe('s');
      if (e.group !== null && e.group >= 13 && e.number !== 2) expect(e.block).toBe('p');
      if (e.group !== null && e.group >= 3 && e.group <= 12) expect(e.block).toBe('d');
    }
    expect(ELEMENTS.filter((e) => e.period === 1)).toHaveLength(2);
    expect(ELEMENTS.filter((e) => e.period === 2)).toHaveLength(8);
    expect(ELEMENTS.filter((e) => e.period === 3)).toHaveLength(8);
    expect(ELEMENTS.filter((e) => e.period === 4)).toHaveLength(18);
    expect(ELEMENTS.filter((e) => e.period === 5)).toHaveLength(18);
    expect(ELEMENTS.filter((e) => e.period === 6)).toHaveLength(32);
    expect(ELEMENTS.filter((e) => e.period === 7)).toHaveLength(32);
  });

  it('categories are consistent with groups', () => {
    for (const e of ELEMENTS) {
      if (e.group === 18) expect(e.category).toBe('noble-gas');
      if (e.group === 17) expect(e.category).toBe('halogen');
      if (e.group === 2) expect(e.category).toBe('alkaline-earth-metal');
      if (e.group === 1 && e.number !== 1) expect(e.category).toBe('alkali-metal');
      if (e.number >= 57 && e.number <= 71) expect(e.category).toBe('lanthanide');
      if (e.number >= 89 && e.number <= 103) expect(e.category).toBe('actinide');
    }
    expect(filterByCategory('lanthanide')).toHaveLength(15);
    expect(filterByCategory('actinide')).toHaveLength(15);
    expect(filterByCategory('noble-gas')).toHaveLength(7);
    expect(filterByCategory('halogen').map((e) => e.symbol)).toEqual(['F', 'Cl', 'Br', 'I', 'At', 'Ts']);
    expect(filterByCategory('alkali-metal')).toHaveLength(6);
    expect(filterByCategory('all')).toHaveLength(118);
    expect(new Set(ELEMENTS.map((e) => e.category))).toEqual(new Set(CATEGORY_ORDER));
  });

  it('physical properties are plausible and flagged when estimated', () => {
    for (const e of ELEMENTS) {
      if (e.meltingPoint !== null && e.boilingPoint !== null) expect(e.boilingPoint).toBeGreaterThan(e.meltingPoint);
      if (e.density !== null) expect(e.density).toBeGreaterThan(0);
      if (e.state === 'gas') expect(e.densityUnit).toBe('g/L');
    }
    expect(ELEMENTS.filter((e) => e.state === 'gas').map((e) => e.symbol)).toEqual(['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn']);
    expect(ELEMENTS.filter((e) => e.state === 'liquid').map((e) => e.symbol)).toEqual(['Br', 'Hg']);
    // Elements above 103 are predicted: they say so.
    for (const e of ELEMENTS.filter((x) => x.number >= 104)) expect(e.estimated).toContain('electronConfiguration');
    expect(getElementBySymbol('Og')!.density).toBeNull();
    expect(getElementBySymbol('Tc')!.massKind).toBe('mass-number');
    expect(getElementBySymbol('Fe')!.massKind).toBe('standard');
  });

  it('shows details for a known element correctly', () => {
    const fe = getElement(26)!;
    expect(fe).toMatchObject({ symbol: 'Fe', name: 'Iron', mass: 55.845, group: 8, period: 4, block: 'd', category: 'transition-metal', state: 'solid', meltingPoint: 1538, boilingPoint: 2861 });
    expect(fe.electronConfiguration).toBe('[Ar] 3d6 4s2');
    expect(fe.oxidationStates).toEqual([2, 3]);
    const o = getElementBySymbol('o')!;
    expect(o).toMatchObject({ number: 8, name: 'Oxygen', group: 16, period: 2, block: 'p', state: 'gas' });
    expect(getElement(0)).toBeUndefined();
    expect(getElement(119)).toBeUndefined();
  });

  it('every element has a description and a symbol of one or two letters', () => {
    for (const e of ELEMENTS) {
      expect(e.description.length).toBeGreaterThan(20);
      expect(e.symbol).toMatch(/^[A-Z][a-z]?$/);
    }
  });
});

describe('searching the table', () => {
  it('by symbol, case-insensitively', () => {
    expect(searchElements('Fe').map((e) => e.name)[0]).toBe('Iron');
    expect(searchElements('fe')[0].symbol).toBe('Fe');
    expect(searchElements('Na')[0].name).toBe('Sodium');
    expect(searchElements('o')[0].name).toBe('Oxygen');
  });

  it('by name, including part of a name', () => {
    expect(searchElements('gold').map((e) => e.symbol)).toEqual(['Au']);
    expect(searchElements('chlor').map((e) => e.symbol)).toContain('Cl');
    expect(searchElements('HELIUM')[0].number).toBe(2);
    expect(searchElements('ium').length).toBeGreaterThan(10);
  });

  it('by atomic number', () => {
    expect(searchElements('26')[0].symbol).toBe('Fe');
    expect(searchElements('1')[0].symbol).toBe('H');
    expect(searchElements('118')[0].symbol).toBe('Og');
    expect(searchElements('119')).toEqual([]);
  });

  it('understands other names for an element, and an empty search returns everything', () => {
    expect(searchElements('sulphur')[0].symbol).toBe('S');
    expect(searchElements('aluminum')[0].symbol).toBe('Al');
    expect(searchElements('')).toHaveLength(118);
    expect(searchElements('zzzz')).toEqual([]);
  });

  it('formats configurations and oxidation states for reading', () => {
    expect(prettyConfiguration('[Ar] 3d6 4s2')).toBe('[Ar] 3d⁶ 4s²');
    expect(prettyConfiguration('[Xe] 4f14 5d10 6s1')).toBe('[Xe] 4f¹⁴ 5d¹⁰ 6s¹');
    expect(oxidationText([-2, 4, 6])).toBe('−2, +4, +6');
    expect(oxidationText([])).toBe('none common');
  });
});


describe('electron shells', () => {
  it('gives the textbook shells for well-known elements', () => {
    expect(shellsFor(1)).toEqual([1]);
    expect(shellsFor(11)).toEqual([2, 8, 1]);
    expect(shellsFor(17)).toEqual([2, 8, 7]);
    expect(shellsFor(26)).toEqual([2, 8, 14, 2]);
    expect(shellsFor(29)).toEqual([2, 8, 18, 1]);
    expect(shellsFor(79)).toEqual([2, 8, 18, 32, 18, 1]);
  });

  it('adds up to the atomic number for every element', () => {
    ELEMENTS.forEach((e) => {
      const total = shellsFor(e.number).reduce((a, b) => a + b, 0);
      expect(total).toBe(e.number);
    });
  });

  it('reads configurations written with a core or with plain digits', () => {
    expect(shellOccupancy('[Ne] 3s2 3p4')).toEqual([2, 8, 6]);
    expect(shellOccupancy('nonsense')).toEqual([]);
  });

  it('names only elements that exist, with their classic Latin names', () => {
    Object.keys(LATIN_NAME).forEach((n) => expect(ELEMENTS.some((e) => e.number === Number(n))).toBe(true));
    expect(LATIN_NAME[26]).toBe('Ferrum');
    expect(LATIN_NAME[79]).toBe('Aurum');
  });
});
