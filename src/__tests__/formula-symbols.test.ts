import { describe, expect, it } from '@jest/globals';

import { FORMULAS, getFormula } from '@/studytools/formulas/data';
import { parseMarkup } from '@/studytools/formulas/markup';
import { mathPieces, numbersIn, symbolKey, symbolsOf } from '@/studytools/formulas/symbols';
import { formulaIn } from '@/studytools/words';

const letters = (markup: string, keys: string[]) => mathPieces(parseMarkup(markup), keys).flatMap((x) => (x.key ? [x.key] : []));

describe('the letters of a formula', () => {
  it('finds letters set side by side, with subscripts, and leaves words alone', () => {
    expect(letters('F = ma', ['F', 'm', 'a'])).toEqual(['F', 'm', 'a']);
    expect(letters('E_{p} = mgh', ['E_p', 'm', 'g', 'h'])).toEqual(['E_p', 'm', 'g', 'h']);
    expect(letters('P₁V₁ = P₂V₂', ['P', 'V'])).toEqual(['P', 'V', 'P', 'V']);
    expect(letters('efficiency = sin i', ['i', 'n'])).toEqual(['i']);
    expect(symbolKey('V_{out}')).toBe('V_out');
    expect(symbolsOf('a, b, c')).toEqual(['a', 'b', 'c']);
  });

  it('puts the numbers of an example in the place of the right letters', () => {
    const values = (id: string) => Object.fromEntries(numbersIn(getFormula(id)!)?.values.map((v) => [v.key, v.value]) ?? []);
    expect(values('ohms-law')).toEqual({ V: '230', R: '46' });
    expect(values('newton-second')).toEqual({ m: '12', a: '2.5' });
    expect(values('density')).toEqual({ m: '540', V: '200' });
    expect(values('pressure')).toEqual({ ρ: '1000', g: '10', h: '5' });
  });

  it('shows the step as written when letters and numbers do not line up', () => {
    for (const id of ['quadratic-formula', 'pythagoras', 'capacitance', 'geometric-nth-term']) expect(numbersIn(getFormula(id)!)).toBeNull();
  });

  it('lines up the same cards in French', () => {
    for (const f of FORMULAS) expect(numbersIn(formulaIn(f, 'fr'))?.values.length).toBe(numbersIn(f)?.values.length);
  });
});
