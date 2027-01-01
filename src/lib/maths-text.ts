/**
 * The tutor is told to write maths as plain Unicode, but models slip into LaTeX now and then ($\frac{dy}{dx}$).
 * The app cannot render LaTeX, so this turns the common cases into readable Unicode instead of showing raw
 * backslashes. Only text between $...$ that really looks like LaTeX is touched, so prices such as "$5" are left alone.
 */

const SUPER: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  // Unicode has a superscript for every letter but q, which is enough for exponents such as a^m, x^n or e^(kt).
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
};
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', n: 'ₙ', x: 'ₓ', i: 'ᵢ' };

const SYMBOLS: Record<string, string> = {
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', infty: '∞',
  to: '→', rightarrow: '→', Rightarrow: '⇒', leftarrow: '←', Leftrightarrow: '⇔', implies: '⇒', in: '∈', subset: '⊂', cup: '∪', cap: '∩', emptyset: '∅',
  degree: '°', circ: '°', ldots: '…', dots: '…', cdots: '⋯', partial: '∂', nabla: '∇', sum: 'Σ', prod: 'Π', int: '∫', therefore: '∴', angle: '∠',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ',
  phi: 'φ', omega: 'ω', Omega: 'Ω', tau: 'τ',
  varepsilon: 'ε', varphi: 'φ', vartheta: 'θ', Phi: 'Φ', Theta: 'Θ', Gamma: 'Γ', Lambda: 'Λ', Pi: 'Π', Psi: 'Ψ', psi: 'ψ',
  eta: 'η', zeta: 'ζ', kappa: 'κ', nu: 'ν', xi: 'ξ', chi: 'χ', propto: '∝', hbar: 'ħ',
};

/** Brackets a fraction part when leaving them out would be ambiguous: "a+b" or "2a" yes, "dy" or "3" no. */
const group = (x: string): string => (x.length > 1 && (/[+\-−×\s]/.test(x) || (/^\d/.test(x) && /[A-Za-z]/.test(x))) ? `(${x})` : x);

const script = (s: string, map: Record<string, string>, fallbackPrefix: string): string => {
  const out = [...s].map((c) => map[c]);
  return out.every(Boolean) ? out.join('') : `${fallbackPrefix}(${s})`;
};

/** Converts one piece of LaTeX (without the dollar signs) to Unicode text. */
export function latexToUnicode(input: string): string {
  // Braces the author wrote as part of the maths (a set: \{1, 2\}) are kept; the others only group, and go.
  let s = input.replace(/\\(?:left|right)?\\?([{}])/g, (_, b: string) => (b === '{' ? '\uE000' : '\uE001'));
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
    .replace(/\^\s*([0-9a-z+\-−])/g, (_, a: string) => SUPER[a] ?? `^${a}`)
    .replace(/_\s*([0-9nxi])/g, (_, a: string) => SUB[a] ?? `_${a}`)
    .replace(/\\(?:left|right|big|Big|bigg)\s*([()[\]|.])/g, (_, c: string) => (c === '.' ? '' : c))
    .replace(/\\(sin|cos|tan|sec|csc|cot|log|ln|lim|exp|max|min|det)\b/g, '$1')
    .replace(/\\([A-Za-z]+)/g, (m: string, name: string) => SYMBOLS[name] ?? m)
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\uE000/g, '{')
    .replace(/\uE001/g, '}')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/** Rewrites `^` exponents that are written in plain text (outside dollar signs): a^m, x^-1, (x+1)^2, e^(kt), a^(m+n). */
function loosePowers(text: string): string {
  return text.replace(/([A-Za-z0-9)\]])\^(\([^()\n]{1,14}\)|[-−+]?[0-9A-Za-z]{1,4})(?![A-Za-z0-9])/g, (whole, base: string, power: string) => {
    const inner = power.startsWith('(') ? power.slice(1, -1) : power;
    const out = [...inner].map((c) => SUPER[c]);
    return out.every(Boolean) ? `${base}${out.join('')}` : whole;
  });
}

/** `sqrt(x)` and the comparison signs people type in plain text. */
function plainSymbols(text: string): string {
  return text
    .replace(/\bsqrt\(([^()\n]+)\)/g, (_, a: string) => (a.trim().length > 1 ? `√(${a.trim()})` : `√${a.trim()}`))
    .replace(/(\S)\s<=\s(\S)/g, '$1 ≤ $2')
    .replace(/(\S)\s>=\s(\S)/g, '$1 ≥ $2')
    .replace(/(\S)\s!=\s(\S)/g, '$1 ≠ $2');
}

const DOLLAR_MATHS =
  /\$\$([^$]+)\$\$|\$([^$\n]*[\\^_{][^$\n]*)\$|\$([^\s$\d][^$\n]*[^\s$]|[A-Za-z])\$|\$(?=\d[^$\n]*[A-Za-z])(\d(?:[^$\n]*[^\s$])?)\$(?!\d)/g;

/**
 * Looks for $...$ and $$...$$ pieces that are maths and rewrites them as Unicode; everything else stays as written.
 * Between single dollar signs the text counts as maths when it contains a LaTeX marker (a backslash, ^, _ or a brace),
 * or when it follows the LaTeX convention for simple formulas (no space next to the dollars). One that starts with a
 * digit must also contain a letter ("$1/x$", "$2x+3$"), so "costs $5 and then $10" stays intact. Exponents written
 * in plain text (a^m) are tidied too. Code (fenced or inline) is never touched.
 */
export function plainMaths(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) => {
      if (i % 2 === 1) return part;
      const converted = part.replace(DOLLAR_MATHS, (_, block?: string, marked?: string, simple?: string, digit?: string) => latexToUnicode(block ?? marked ?? simple ?? digit ?? ''));
      return plainSymbols(loosePowers(converted));
    })
    .join('');
}

/** Words that are part of an equation, not of a sentence. */
const MATHS_WORDS = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'det', 'sqrt', 'dx', 'dy', 'dz', 'dt', 'du', 'dv', 'dw', 'ds']);

/**
 * True for a short line that is an equation rather than a sentence ("dy/dx = udv/dx + vdu/dx", "(x − 3)(x − 4) = 0"),
 * so it can be set on a line of its own. It needs a relation sign, no ending punctuation, and no real words.
 */
export function looksLikeFormula(line: string): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 70) return false;
  if (!/[=≤≥≠≈<>]/.test(t)) return false;
  if (/[.:;?!,]$/.test(t) || /\*\*|`/.test(t)) return false;
  const words = t.match(/[A-Za-z]{4,}/g) ?? [];
  return words.every((w) => MATHS_WORDS.has(w.toLowerCase()));
}
