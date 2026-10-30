import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it } from '@jest/globals';

import { FORMULAS, getFormula } from '@/studytools/formulas/data';
import { parseMarkup, toPlainText } from '@/studytools/formulas/markup';
import { searchFormulas, topicsOf } from '@/studytools/formulas/search';
import { SUBJECT_ORDER } from '@/studytools/formulas/types';
import { evaluate } from '@/studytools/math/expression';
import { useStudyToolsStore } from '@/studytools/store';

describe('formula data', () => {
  it('has unique ids, every subject, and all the content a card needs', () => {
    const ids = FORMULAS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const subject of SUBJECT_ORDER) expect(FORMULAS.some((f) => f.subject === subject)).toBe(true);
    for (const f of FORMULAS) {
      expect(f.name.length).toBeGreaterThanOrEqual(2);
      expect(f.equation.length).toBeGreaterThan(2);
      expect(f.explanation.length).toBeGreaterThan(20);
      expect(f.variables.length).toBeGreaterThan(0);
      for (const v of f.variables) {
        expect(v.symbol.length).toBeGreaterThan(0);
        expect(v.meaning.length).toBeGreaterThan(2);
      }
    }
  });

  it('includes the formulas the syllabus asks for', () => {
    const names = FORMULAS.map((f) => f.name.toLowerCase()).join(' | ');
    for (const needle of ['quadratic', 'pythagoras', 'arithmetic progression', 'geometric progression', 'differentiation', 'integration', 'probability', 'equations of motion', "newton's second", 'momentum', 'work', 'power', 'pressure', 'density', 'wave', 'number of moles', 'molar mass', 'molar concentration', 'dilution', 'ideal gas', 'percentage composition', "ohm's law", 'electrical power', 'resistors in series', 'resistors in parallel']) {
      expect({ needle, found: names.includes(needle) }).toEqual({ needle, found: true });
    }
  });

  it('every worked example that has a numeric check is arithmetically right', () => {
    let checked = 0;
    for (const f of FORMULAS) {
      const check = f.example?.check;
      if (!check) continue;
      const r = evaluate(check.expression, { angle: 'rad' });
      expect({ id: f.id, ok: r.ok }).toEqual({ id: f.id, ok: true });
      if (r.ok) expect({ id: f.id, value: Math.abs(r.value - check.value) <= (check.tolerance ?? 1e-9 * Math.max(1, Math.abs(check.value))) }).toEqual({ id: f.id, value: true });
      checked += 1;
    }
    expect(checked).toBeGreaterThan(30);
  });

  it('is found by id', () => {
    expect(getFormula('quadratic-formula')?.name).toBe('Quadratic formula');
    expect(getFormula('nope')).toBeUndefined();
  });
});

describe('formula markup', () => {
  it('builds a stacked fraction instead of showing raw LaTeX', () => {
    const nodes = parseMarkup('x = {−b ± √(b² − 4ac)}/{2a}');
    expect(nodes.map((n) => n.type)).toEqual(['text', 'frac']);
    const frac = nodes[1] as Extract<(typeof nodes)[number], { type: 'frac' }>;
    expect(toPlainText('{−b ± √(b² − 4ac)}/{2a}')).toBe('(−b ± √(b² − 4ac))/(2a)');
    expect(frac.denominator).toEqual([{ type: 'text', value: '2a' }]);
  });

  it('handles superscripts, subscripts and limits', () => {
    expect(toPlainText('x^{2} + y_{1}')).toBe('x² + y₁');
    expect(toPlainText('E_{k} = {1}/{2}mv²')).toBe('E_k = 1/2mv²');
    expect(toPlainText('∫_{a}^{b} f(x) dx')).toBe('∫_(a)^(b) f(x) dx');
    expect(parseMarkup('∫_{0}^{π}').map((n) => n.type)).toEqual(['text', 'limits']);
    expect(toPlainText('x^{n+1}')).toBe('xⁿ⁺¹');
    expect(toPlainText('x^{a}')).toBe('x^(a)');
  });

  it('copes with broken markup without throwing', () => {
    for (const bad of ['{unclosed', '^', '_{', '{a}/{', '}{', '{{{', '']) {
      expect(() => parseMarkup(bad)).not.toThrow();
      expect(() => toPlainText(bad)).not.toThrow();
    }
  });

  it('no formula in the library contains LaTeX that would show up broken', () => {
    for (const f of FORMULAS) {
      const text = [f.equation, ...f.variables.map((v) => v.symbol), ...(f.variables.map((v) => v.unit ?? ''))].join(' ');
      expect({ id: f.id, latex: /\\[a-zA-Z]+|\$|\\\(/.test(text) }).toEqual({ id: f.id, latex: false });
      // Braces are markup only: after parsing, none are left over.
      expect({ id: f.id, braces: /[{}]/.test(toPlainText(f.equation)) }).toEqual({ id: f.id, braces: false });
    }
  });
});

describe('searching formulas', () => {
  it('finds by name, by symbol and by keyword', () => {
    expect(searchFormulas({ query: 'quadratic' })[0].id).toBe('quadratic-formula');
    expect(searchFormulas({ query: 'ohm' }).map((f) => f.id)).toEqual(expect.arrayContaining(['ohms-law', 'phys-ohm']));
    expect(searchFormulas({ query: 'suvat' }).map((f) => f.id)).toContain('equations-of-motion');
    expect(searchFormulas({ query: 'molarity' }).map((f) => f.id)).toContain('molar-concentration');
    expect(searchFormulas({ query: 'newton' }).length).toBeGreaterThan(1);
    expect(searchFormulas({ query: 'zzzzzz' })).toEqual([]);
  });

  it('needs every word to match', () => {
    const a = searchFormulas({ query: 'resistors' });
    const b = searchFormulas({ query: 'resistors parallel' });
    expect(b.length).toBeLessThan(a.length);
    expect(b.map((f) => f.id)).toEqual(['resistors-parallel']);
  });

  it('filters by subject, topic and level', () => {
    const physics = searchFormulas({ subject: 'physics' });
    expect(physics.length).toBeGreaterThan(5);
    expect(physics.every((f) => f.subject === 'physics')).toBe(true);
    expect(searchFormulas({ subject: 'all' })).toHaveLength(FORMULAS.length);
    const calculus = searchFormulas({ subject: 'mathematics', topic: 'Calculus' });
    expect(calculus.length).toBeGreaterThan(3);
    expect(calculus.every((f) => f.topic === 'Calculus')).toBe(true);
    expect(topicsOf('chemistry')).toEqual(expect.arrayContaining(['The mole', 'Solutions', 'Gases']));
    // A formula meant for A Level and above is not offered to an O Level student, but general ones are.
    const ol = searchFormulas({ level: 'GCE_OL' });
    expect(ol.some((f) => f.id === 'differentiation-power')).toBe(false);
    expect(ol.some((f) => f.id === 'quadratic-formula')).toBe(true);
  });

  it('shows only favourites when asked', () => {
    expect(searchFormulas({ only: ['pythagoras', 'ohms-law'] }).map((f) => f.id).sort()).toEqual(['ohms-law', 'pythagoras']);
    expect(searchFormulas({ only: [] })).toEqual([]);
  });
});

describe('favourites and recents persist', () => {
  beforeEach(() => useStudyToolsStore.getState().reset());

  it('toggles a favourite on and off', () => {
    const s = useStudyToolsStore.getState();
    s.toggleFavoriteFormula('pythagoras');
    expect(useStudyToolsStore.getState().favoriteFormulas).toEqual(['pythagoras']);
    useStudyToolsStore.getState().toggleFavoriteFormula('pythagoras');
    expect(useStudyToolsStore.getState().favoriteFormulas).toEqual([]);
  });

  it('keeps most recently viewed first, without repeats, up to a limit', () => {
    for (const id of ['a', 'b', 'c', 'a']) useStudyToolsStore.getState().markFormulaViewed(id);
    expect(useStudyToolsStore.getState().recentFormulas).toEqual(['a', 'c', 'b']);
    for (let i = 0; i < 20; i += 1) useStudyToolsStore.getState().markFormulaViewed(`f${i}`);
    expect(useStudyToolsStore.getState().recentFormulas).toHaveLength(8);
  });

  it('is written to storage under its own key and read back', async () => {
    useStudyToolsStore.getState().toggleFavoriteFormula('ohms-law');
    await new Promise((r) => setTimeout(r, 0));
    const raw = await AsyncStorage.getItem('boshplus-study-tools');
    expect(JSON.parse(raw as string).state.favoriteFormulas).toEqual(['ohms-law']);
  });
});
