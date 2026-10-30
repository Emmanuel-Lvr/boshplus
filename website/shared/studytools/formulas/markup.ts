// Copied from src/studytools/formulas/markup.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
/**
 * A tiny math markup so formulas are drawn as maths (stacked fractions, raised and lowered text) instead of showing raw
 * LaTeX. Formulas are plain strings in the data, so more can be added without touching the screens.
 *
 *   {numerator}/{denominator}   a stacked fraction:  {−b ± √(b² − 4ac)}/{2a}
 *   ^{...}  or  ^x               raised text:        x^{n+1}
 *   _{...}  or  _x               lowered text:       v_{0}
 *   _{a}^{b}                     limits, stacked:    ∫_{0}^{π} sin x dx
 *   {...}                        grouping only
 *
 * Everything else is shown as it is (Unicode symbols such as √ π ² ± ≠ are used directly).
 */

export type MathNode =
  | { type: 'text'; value: string }
  | { type: 'sup'; children: MathNode[] }
  | { type: 'sub'; children: MathNode[] }
  | { type: 'limits'; sub: MathNode[]; sup: MathNode[] }
  | { type: 'frac'; numerator: MathNode[]; denominator: MathNode[] }
  | { type: 'group'; children: MathNode[] };

interface Cursor {
  s: string;
  i: number;
}

/** Reads a `{...}` group starting at the cursor ("{" is the next character) and returns what is inside. */
function readBraced(c: Cursor): string {
  let depth = 0;
  const start = c.i + 1;
  for (let k = c.i; k < c.s.length; k += 1) {
    if (c.s[k] === '{') depth += 1;
    else if (c.s[k] === '}') {
      depth -= 1;
      if (depth === 0) {
        c.i = k + 1;
        return c.s.slice(start, k);
      }
    }
  }
  // An unclosed brace: take the rest rather than failing, so a typo in data still shows something readable.
  const rest = c.s.slice(start);
  c.i = c.s.length;
  return rest;
}

/** The argument of ^ or _: a braced group, or the single character after it. */
function readScriptArgument(c: Cursor): string {
  if (c.s[c.i] === '{') return readBraced(c);
  const ch = c.s[c.i] ?? '';
  c.i += ch.length;
  return ch;
}

export function parseMarkup(source: string): MathNode[] {
  const nodes: MathNode[] = [];
  const c: Cursor = { s: source, i: 0 };
  let text = '';
  const flush = () => {
    if (text) nodes.push({ type: 'text', value: text });
    text = '';
  };
  while (c.i < c.s.length) {
    const ch = c.s[c.i];
    if (ch === '{') {
      flush();
      const inner = readBraced(c);
      if (c.s[c.i] === '/' && c.s[c.i + 1] === '{') {
        c.i += 1;
        const den = readBraced(c);
        nodes.push({ type: 'frac', numerator: parseMarkup(inner), denominator: parseMarkup(den) });
      } else {
        nodes.push({ type: 'group', children: parseMarkup(inner) });
      }
    } else if (ch === '^' || ch === '_') {
      flush();
      c.i += 1;
      const first = readScriptArgument(c);
      const next = c.s[c.i];
      const other = ch === '_' ? '^' : '_';
      if (next === other) {
        c.i += 1;
        const second = readScriptArgument(c);
        const [sub, sup] = ch === '_' ? [first, second] : [second, first];
        nodes.push({ type: 'limits', sub: parseMarkup(sub), sup: parseMarkup(sup) });
      } else {
        nodes.push({ type: ch === '^' ? 'sup' : 'sub', children: parseMarkup(first) });
      }
    } else {
      text += ch;
      c.i += 1;
    }
  }
  flush();
  return nodes;
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '−': '⁻', '-': '⁻', n: 'ⁿ', '(': '⁽', ')': '⁾' };
const SUB: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '−': '₋', '-': '₋', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ' };

const render = (nodes: MathNode[]): string => nodes.map(toText).join('');

function toText(node: MathNode): string {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'group':
      return render(node.children);
    case 'sup': {
      const inner = render(node.children);
      return [...inner].every((ch) => ch in SUP) ? [...inner].map((ch) => SUP[ch]).join('') : `^(${inner})`;
    }
    case 'sub': {
      const inner = render(node.children);
      return [...inner].every((ch) => ch in SUB) ? [...inner].map((ch) => SUB[ch]).join('') : `_${inner.length > 1 ? `(${inner})` : inner}`;
    }
    case 'limits':
      return `_(${render(node.sub)})^(${render(node.sup)})`;
    case 'frac': {
      // Only a lone number or a lone letter reads unambiguously without brackets: "1/2" and "x/y", but "x/(2a)".
      const wrap = (s: string) => (/^(\d+(\.\d+)?|\p{L})$/u.test(s) ? s : `(${s})`);
      return `${wrap(render(node.numerator))}/${wrap(render(node.denominator))}`;
    }
  }
}

/** The formula as plain text for copying and sharing: "x = (−b ± √(b² − 4ac))/(2a)". */
export function toPlainText(source: string): string {
  return render(parseMarkup(source)).replace(/\s+/g, ' ').trim();
}
