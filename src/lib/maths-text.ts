/**
 * The tutor is told to write maths as plain Unicode, but models slip into LaTeX now and then ($\frac{dy}{dx}$).
 * The app cannot render LaTeX, so this turns the common cases into readable Unicode instead of showing raw
 * backslashes. Only text between $...$ that really looks like LaTeX is touched, so prices such as "$5" are left alone.
 */

const SUPER: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', n: 'ⁿ', x: 'ˣ', i: 'ⁱ' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', n: 'ₙ', x: 'ₓ', i: 'ᵢ' };

const SYMBOLS: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', infty: '∞',
  to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftrightarrow: '⇔', implies: '⇒', in: '∈', subset: '⊂', cup: '∪', cap: '∩', emptyset: '∅',
  degree: '°', circ: '°', ldots: '…', dots: '…', cdots: '⋯', partial: '∂', nabla: '∇', sum: 'Σ', prod: 'Π', int: '∫', therefore: '∴', angle: '∠',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ',
  phi: 'φ', omega: 'ω', Omega: 'Ω', tau: 'τ',
};

/** Brackets a fraction part when leaving them out would be ambiguous: "a+b" or "2a" yes, "dy" or "3" no. */
const group = (x: string): string => (x.length > 1 && (/[+\-−×\s]/.test(x) || (/^\d/.test(x) && /[A-Za-z]/.test(x))) ? `(${x})` : x);

const script = (s: string, map: Record<string, string>, fallbackPrefix: string): string => {
  const out = [...s].map((c) => map[c]);
  return out.every(Boolean) ? out.join('') : `${fallbackPrefix}(${s})`;
};

/** Converts one piece of LaTeX (without the dollar signs) to Unicode text. */
export function latexToUnicode(input: string): string {
  let s = input;
  // Innermost-first braces: \frac{a}{b}, \sqrt{x}, \text{...}
  for (let guard = 0; guard < 6; guard++) {
    const before = s;
    s = s
      .replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => `${group(a.trim())}/${group(b.trim())}`)
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a: string) => (a.length > 1 ? `√(${a})` : `√${a}`))
      .replace(/\\(?:text|mathrm|mathbf|textbf|mathit|operatorname)\s*\{([^{}]*)\}/g, '$1')
      .replace(/\^\s*\{([^{}]*)\}/g, (_, a: string) => script(a, SUPER, '^'))
      .replace(/_\s*\{([^{}]*)\}/g, (_, a: string) => script(a, SUB, '_'));
    if (s === before) break;
  }
  s = s
    .replace(/\^\s*([0-9nxi+\-−])/g, (_, a: string) => SUPER[a] ?? `^${a}`)
    .replace(/_\s*([0-9nxi])/g, (_, a: string) => SUB[a] ?? `_${a}`)
    .replace(/\\(?:left|right|big|Big|bigg)\s*([()[\]|.])/g, (_, c: string) => (c === '.' ? '' : c))
    .replace(/\\(sin|cos|tan|sec|csc|cot|log|ln|lim|exp|max|min|det)\b/g, '$1')
    .replace(/\\([A-Za-z]+)/g, (m: string, name: string) => SYMBOLS[name] ?? m)
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/**
 * Looks for $...$ and $$...$$ pieces that are maths and rewrites them as Unicode; everything else stays as written.
 * Between single dollar signs the text counts as maths when it contains a LaTeX marker (a backslash, ^, _ or a brace),
 * or when it follows the LaTeX convention for simple formulas (no space next to the dollars, and it does not start
 * with a digit). Together these keep "costs $5 and then $10" intact.
 */
export function plainMaths(text: string): string {
  return text.replace(
    /\$\$([^$]+)\$\$|\$([^$\n]*[\\^_{][^$\n]*)\$|\$([^\s$\d][^$\n]*[^\s$]|[A-Za-z])\$/g,
    (_, block: string | undefined, marked: string | undefined, simple: string | undefined) => latexToUnicode(block ?? marked ?? simple ?? ''),
  );
}
