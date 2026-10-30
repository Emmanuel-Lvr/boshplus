const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';

/** "Ca(OH)2" → "Ca(OH)₂" for reading. */
export const prettyFormula = (formula: string): string =>
  formula.replace(/([A-Za-z)\]])(\d+)/g, (_m, a: string, d: string) => a + [...d].map((c) => SUBSCRIPT[Number(c)]).join(''));

/** "2 H2 + O2 → 2 H2O" with subscripts, leaving coefficients and signs alone. */
export const prettyEquation = (equation: string): string =>
  equation
    .split(' ')
    .map((part) => (/^\d*[A-Z(\[]/.test(part) ? prettyFormula(part) : part))
    .join(' ');
