import { describe, expect, it } from '@jest/globals';

import { UNIT_CATEGORIES } from '@/studytools/units/data';
import { contentStats, elementsData, formulasData, unitsData } from '@/website/data';

import content from '../../website/generated/app-content.json';
import elements from '../../website/generated/elements.json';
import formulas from '../../website/generated/formulas.json';
import units from '../../website/generated/units.json';

// JSON has no undefined: compare what a JSON round trip of the live data gives.
const asJson = (v: unknown) => JSON.parse(JSON.stringify(v));

describe("the website's copy of the app's data", () => {
  it('is up to date (run node scripts/website/export-app-data.mjs if not)', () => {
    expect(content).toEqual(asJson(contentStats()));
    expect(elements).toEqual(asJson(elementsData()));
    expect(units).toEqual(asJson(unitsData()));
    expect(formulas).toEqual(asJson(formulasData()));
  });

  it('counts every course once', () => {
    const s = contentStats();
    expect(s.courses).toBeGreaterThan(0);
    expect(s.lessons).toBeGreaterThanOrEqual(s.units);
    expect(s.subjects).toBeLessThanOrEqual(s.courses);
  });

  it('turns every unit, temperatures included, into the same conversion the app does', () => {
    for (const category of UNIT_CATEGORIES) {
      const exported = unitsData().find((c) => c.id === category.id)!;
      category.quantities.forEach((q, qi) =>
        q.units.forEach((u, ui) => {
          const e = exported.quantities[qi].units[ui];
          for (const v of [-40, 0, 1, 37.5, 1000]) {
            const app = u.toBase ? u.toBase(v) : v * u.factor;
            expect(v * e.factor + e.offset).toBeCloseTo(app, 9);
            if (u.fromBase) expect((app - e.offset) / e.factor).toBeCloseTo(u.fromBase(app), 9);
          }
        }),
      );
    }
  });

  it('places all 118 elements on the table, each in its own cell', () => {
    const cells = new Set(elementsData().map((e) => `${e.row}:${e.column}`));
    expect(cells.size).toBe(118);
  });
});
