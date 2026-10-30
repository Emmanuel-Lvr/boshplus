import { describe, expect, it } from '@jest/globals';

import { balanceEquation, type BalanceSuccess } from '@/studytools/chemistry/balance';
import { FormulaError, molarMass, parseFormula, safeMolarMass } from '@/studytools/chemistry/formula';
import { AVOGADRO, solveMole } from '@/studytools/chemistry/moles';

const mass = (f: string) => molarMass(f).total;

describe('molar mass', () => {
  it('water, carbon dioxide and calcium hydroxide', () => {
    expect(mass('H2O')).toBeCloseTo(18.015, 3);
    expect(mass('CO2')).toBeCloseTo(44.009, 3);
    expect(mass('Ca(OH)2')).toBeCloseTo(74.092, 3);
    expect(mass('NaCl')).toBeCloseTo(58.44, 2);
  });

  it('counts atoms, with brackets, nesting and hydrates', () => {
    expect(parseFormula('H2O')).toEqual({ H: 2, O: 1 });
    expect(parseFormula('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula('Al2(SO4)3')).toEqual({ Al: 2, S: 3, O: 12 });
    expect(parseFormula('Mg3(PO4)2')).toEqual({ Mg: 3, P: 2, O: 8 });
    expect(parseFormula('K4[Fe(CN)6]')).toEqual({ K: 4, Fe: 1, C: 6, N: 6 });
    expect(parseFormula('CuSO4·5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    expect(parseFormula('CuSO4.5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    expect(parseFormula('C6H12O6')).toEqual({ C: 6, H: 12, O: 6 });
    expect(parseFormula('H₂SO₄')).toEqual({ H: 2, S: 1, O: 4 });
    expect(parseFormula('(NH4)2SO4')).toEqual({ N: 2, H: 8, S: 1, O: 4 });
    expect(parseFormula('((CH3)2)3')).toEqual({ C: 6, H: 18 });
  });

  it('tells Co (cobalt) from CO (carbon monoxide)', () => {
    expect(parseFormula('Co')).toEqual({ Co: 1 });
    expect(parseFormula('CO')).toEqual({ C: 1, O: 1 });
    expect(parseFormula('NaOH')).toEqual({ Na: 1, O: 1, H: 1 });
  });

  it('shows what each element contributes, and that sums to the total', () => {
    const m = molarMass('Ca(OH)2');
    expect(m.lines.map((l) => [l.symbol, l.count])).toEqual([['Ca', 1], ['H', 2], ['O', 2]]);
    expect(m.lines.reduce((s, l) => s + l.subtotal, 0)).toBeCloseTo(m.total, 10);
    expect(m.lines.find((l) => l.symbol === 'O')!.subtotal).toBeCloseTo(2 * 15.999, 10);
    expect(m.approximate).toBe(false);
    // Hill order: carbon first, then hydrogen, then the rest alphabetically.
    expect(molarMass('C2H5OH').lines.map((l) => l.symbol)).toEqual(['C', 'H', 'O']);
  });

  it('flags a mass that rests on a mass number rather than a standard atomic weight', () => {
    expect(molarMass('UO2').approximate).toBe(false);
    expect(molarMass('TcO4').approximate).toBe(true);
  });

  it('explains what is wrong with an invalid formula', () => {
    const bad: [string, RegExp][] = [
      ['', /Enter a chemical formula/],
      ['Xx2', /not an element symbol|capital/],
      ['NA', /not an element symbol/],
      ['h2o', /capital letter/],
      ['Ca(OH', /not closed/],
      ['CaOH)2', /without a matching/],
      ['H2O)', /without a matching/],
      ['Ca(OH]2', /does not match/],
      ['H2O+', /Charges/],
      ['Na^+', /Charges/],
      ['2H2O', /cannot start with a number/],
      ['H0', /1 or more/],
      ['H2O!', /not allowed/],
      ['H99999999', /larger than/],
      ['(OH)0', /1 or more/],
    ];
    for (const [input, message] of bad) {
      expect(() => parseFormula(input)).toThrow(FormulaError);
      expect(safeMolarMass(input)).toEqual({ ok: false, error: expect.stringMatching(message) });
    }
  });
});

describe('equation balancer', () => {
  const ok = (input: string): BalanceSuccess => {
    const r = balanceEquation(input);
    if (!r.ok) throw new Error(`${input}: ${r.error}`);
    return r;
  };

  it('balances water', () => {
    const r = ok('H2 + O2 -> H2O');
    expect(r.coefficients).toEqual([2, 1, 2]);
    expect(r.balanced).toBe('2H2 + O2 → 2H2O');
  });

  it('balances common reactions with the smallest whole numbers', () => {
    expect(ok('N2 + H2 -> NH3').balanced).toBe('N2 + 3H2 → 2NH3');
    expect(ok('CH4 + O2 -> CO2 + H2O').balanced).toBe('CH4 + 2O2 → CO2 + 2H2O');
    expect(ok('C3H8 + O2 -> CO2 + H2O').balanced).toBe('C3H8 + 5O2 → 3CO2 + 4H2O');
    expect(ok('Fe + O2 -> Fe2O3').balanced).toBe('4Fe + 3O2 → 2Fe2O3');
    expect(ok('Al + HCl -> AlCl3 + H2').balanced).toBe('2Al + 6HCl → 2AlCl3 + 3H2');
    expect(ok('C6H12O6 + O2 -> CO2 + H2O').balanced).toBe('C6H12O6 + 6O2 → 6CO2 + 6H2O');
    expect(ok('KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2').balanced).toBe('2KMnO4 + 16HCl → 2KCl + 2MnCl2 + 8H2O + 5Cl2');
    expect(ok('Ca(OH)2 + H3PO4 -> Ca3(PO4)2 + H2O').balanced).toBe('3Ca(OH)2 + 2H3PO4 → Ca3(PO4)2 + 6H2O');
    expect(ok('NaOH + H2SO4 -> Na2SO4 + H2O').balanced).toBe('2NaOH + H2SO4 → Na2SO4 + 2H2O');
    expect(ok('Cu + HNO3 -> Cu(NO3)2 + NO + H2O').balanced).toBe('3Cu + 8HNO3 → 3Cu(NO3)2 + 2NO + 4H2O');
  });

  it('conserves every atom: the check always agrees on both sides', () => {
    for (const eq of ['H2 + O2 -> H2O', 'C2H6 + O2 -> CO2 + H2O', 'Al2(SO4)3 + NaOH -> Al(OH)3 + Na2SO4', 'CuSO4.5H2O -> CuSO4 + H2O']) {
      const r = ok(eq);
      expect(r.checks.length).toBeGreaterThan(1);
      for (const c of r.checks) expect(c.left).toBe(c.right);
      // Recount independently from the coefficients and species.
      const left: Record<string, number> = {};
      const right: Record<string, number> = {};
      r.reactants.forEach((s, i) => Object.entries(s.atoms).forEach(([el, n]) => (left[el] = (left[el] ?? 0) + n * r.coefficients[i])));
      r.products.forEach((s, i) => Object.entries(s.atoms).forEach(([el, n]) => (right[el] = (right[el] ?? 0) + n * r.coefficients[r.reactants.length + i])));
      expect(left).toEqual(right);
      // Smallest whole numbers: no common factor.
      const g = r.coefficients.reduce((a, b) => { let x = a, y = b; while (y) [x, y] = [y, x % y]; return x; }, 0);
      expect(g).toBe(1);
      expect(r.coefficients.every((c) => Number.isInteger(c) && c > 0)).toBe(true);
    }
  });

  it('accepts other arrows, spacing and coefficients that were already typed (it works them out again)', () => {
    expect(ok('H2+O2→H2O').balanced).toBe('2H2 + O2 → 2H2O');
    expect(ok('H2 + O2 = H2O').balanced).toBe('2H2 + O2 → 2H2O');
    expect(ok('  H2  +  O2   =>  H2O ').coefficients).toEqual([2, 1, 2]);
    const withTyped = ok('2H2 + 1O2 -> 5H2O');
    expect(withTyped.coefficients).toEqual([2, 1, 2]);
    expect(withTyped.steps[0]).toMatch(/ignored/);
  });

  it('shows how it was done', () => {
    const r = ok('H2 + O2 -> H2O');
    expect(r.steps.join(' ')).toMatch(/H: 2a = 2c/);
    expect(r.steps.join(' ')).toMatch(/O: 2b = c/);
    expect(r.steps.join(' ')).toMatch(/Check: H 4 = 4, O 2 = 2/);
  });

  it('refuses equations it cannot balance, with a reason, and never guesses', () => {
    const cases: [string, RegExp][] = [
      ['', /Enter an equation/],
      ['H2 + O2', /arrow/],
      ['H2 -> H2O -> O2', /only one arrow/],
      ['-> H2O', /Both sides/],
      ['H2 + -> H2O', /"\+"/],
      ['H2 -> O2', /only on the (left|right)/],
      ['H2O -> H2O2 + C', /only on the right/],
      ['H2 + O2 -> H2O + Xx', /not an element/],
      ['H2 + O2 -> H2O + NaCl', /only on the right/],
    ];
    for (const [input, message] of cases) {
      const r = balanceEquation(input);
      expect({ input, ok: r.ok }).toEqual({ input, ok: false });
      if (!r.ok) expect(r.error).toMatch(message);
    }
  });

  it('says when there is more than one independent answer', () => {
    const r = balanceEquation('H2 + O2 + C -> H2O + CO2');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/more than one independent way|separate reactions/);
  });

  it('says when no balance exists, even though every element is on both sides', () => {
    // Carbon needs a = 2b and hydrogen needs 4a = 6b, which only works for a = b = 0.
    const r = balanceEquation('CH4 -> C2H6');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/cannot be balanced/);
  });
});

describe('mole calculator', () => {
  const run = (relation: Parameters<typeof solveMole>[0], target: Parameters<typeof solveMole>[1], inputs: Parameters<typeof solveMole>[2], unit?: string) => {
    const r = solveMole(relation, target, inputs, unit);
    if (!r.ok) throw new Error(r.error);
    return r;
  };

  it('uses the exact Avogadro constant', () => {
    expect(AVOGADRO).toBe(6.02214076e23);
  });

  it('moles from mass and molar mass', () => {
    const r = run('mass', 'n', { m: { value: 36, unit: 'g' }, M: { value: 18, unit: 'g/mol' } });
    expect(r.value).toBe(2);
    expect(r.unit).toBe('mol');
    expect(r.formula).toBe('n = m ÷ M');
    expect(r.text).toBe('n = 2 mol');
  });

  it('mass from moles, and molar mass from mass and moles', () => {
    expect(run('mass', 'm', { n: { value: 0.5, unit: 'mol' }, M: { value: 44, unit: 'g/mol' } }).value).toBe(22);
    expect(run('mass', 'M', { m: { value: 10, unit: 'g' }, n: { value: 0.25, unit: 'mol' } }).value).toBe(40);
  });

  it('converts units on the way in and out', () => {
    expect(run('mass', 'n', { m: { value: 1.8, unit: 'kg' }, M: { value: 18, unit: 'g/mol' } }).value).toBeCloseTo(100, 9);
    expect(run('mass', 'n', { m: { value: 1.8, unit: 'kg' }, M: { value: 18, unit: 'g/mol' } }, 'mmol').value).toBeCloseTo(100000, 6);
    expect(run('mass', 'm', { n: { value: 2, unit: 'mol' }, M: { value: 18, unit: 'g/mol' } }, 'kg').value).toBeCloseTo(0.036, 12);
  });

  it('particles and moles', () => {
    expect(run('particles', 'N', { n: { value: 2, unit: 'mol' } }).value).toBeCloseTo(1.204428152e24, -13);
    expect(run('particles', 'n', { N: { value: 3.011e23, unit: 'particles' } }).value).toBeCloseTo(0.5, 3);
  });

  it('concentration, moles and volume', () => {
    expect(run('concentration', 'c', { n: { value: 0.2, unit: 'mol' }, V: { value: 500, unit: 'mL' } }).value).toBeCloseTo(0.4, 12);
    expect(run('concentration', 'n', { c: { value: 0.1, unit: 'mol/L' }, V: { value: 250, unit: 'mL' } }).value).toBeCloseTo(0.025, 12);
    expect(run('concentration', 'V', { n: { value: 0.5, unit: 'mol' }, c: { value: 2, unit: 'mol/L' } }, 'mL').value).toBeCloseTo(250, 9);
  });

  it('shows the formula and the numbers put in', () => {
    const r = run('concentration', 'c', { n: { value: 0.2, unit: 'mol' }, V: { value: 500, unit: 'mL' } });
    expect(r.formula).toBe('c = n ÷ V');
    expect(r.substitution).toBe('n = 0.2 mol, V = 500 mL (cm³)');
  });

  it('refuses missing, impossible and mismatched inputs', () => {
    const bad = (relation: Parameters<typeof solveMole>[0], target: Parameters<typeof solveMole>[1], inputs: Parameters<typeof solveMole>[2]) => solveMole(relation, target, inputs);
    expect(bad('mass', 'n', { m: { value: 5, unit: 'g' } }).ok).toBe(false);
    expect(bad('mass', 'n', { m: { value: 5, unit: 'g' }, M: { value: 0, unit: 'g/mol' } }).ok).toBe(false);
    expect(bad('mass', 'n', { m: { value: -5, unit: 'g' }, M: { value: 18, unit: 'g/mol' } }).ok).toBe(false);
    expect(bad('mass', 'n', { m: { value: 5, unit: 'mol' }, M: { value: 18, unit: 'g/mol' } }).ok).toBe(false);
    expect(bad('mass', 'n', { m: { value: Number.NaN, unit: 'g' }, M: { value: 18, unit: 'g/mol' } }).ok).toBe(false);
    expect(bad('mass', 'N', { m: { value: 5, unit: 'g' } }).ok).toBe(false);
    expect(bad('concentration', 'V', { n: { value: 1, unit: 'mol' }, c: { value: 0, unit: 'mol/L' } }).ok).toBe(false);
    expect(bad('mass', 'M', { m: { value: 1, unit: 'g' }, n: { value: 0, unit: 'mol' } }).ok).toBe(false);
  });
});
