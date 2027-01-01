import { parseMarkup, type MathNode } from './markup';
import type { Formula } from './types';

/**
 * Finds a formula's letters inside its maths, so a card can colour each one, and lines a worked example's numbers up with the
 * letters they stand for.
 */

/** A symbol as one string: "E_{k}" and "E_k" are both "E_k". */
const keyOf = (nodes: MathNode[]): string =>
  nodes
    .map((n) => {
      if (n.type === 'text') return n.value;
      if (n.type === 'sub') return `_${keyOf(n.children)}`;
      if (n.type === 'sup') return `^${keyOf(n.children)}`;
      if (n.type === 'group') return keyOf(n.children);
      return '';
    })
    .join('');
export const symbolKey = (markup: string): string => keyOf(parseMarkup(markup)).trim();

/** "a, b, c" is three letters; "(x₁, y₁), (x₂, y₂)" stays as it is. */
export const symbolsOf = (symbol: string): string[] => (symbol.includes('(') ? [symbol] : symbol.split(/,\s*/).filter((s) => s !== '' && s !== '…'));

/** The equations of a card: some hold two or three, set apart by wide gaps. */
export const equationLines = (equation: string): string[] => equation.split(/\s{4,}/).filter(Boolean);

export type MathPiece = { node: MathNode; key?: undefined } | { key: string; text: string; sub?: MathNode[] };

const RUN = /^[\p{L}\p{M}₀-₉′]+/u;

/** One row of maths as pieces: plain bits, and the letters the card explains. */
export function mathPieces(nodes: MathNode[], keys: readonly string[]): MathPiece[] {
  const known = [...keys].sort((a, b) => b.length - a.length);
  /** Keys that are more than letters: "[H⁺]", "n(A)", "cos φ". */
  const phrases = known.filter((k) => !/^[\p{L}\p{M}₀-₉′_^{}\d]+$/u.test(k));
  const out: MathPiece[] = [];
  let plain = '';
  const flush = () => {
    if (plain) out.push({ node: { type: 'text', value: plain } });
    plain = '';
  };
  const symbol = (key: string, text: string, sub?: MathNode[]) => {
    flush();
    out.push({ key, text, sub });
  };
  /** Letters in a row: "mgh" is m, g and h; "efficiency" is a word. */
  const letters = (run: string) => {
    const parts: { text: string; key?: string }[] = [];
    let i = 0;
    let all = true;
    while (i < run.length) {
      const key = known.find((k) => run.startsWith(k, i));
      if (!key) {
        all = false;
        parts.push({ text: run[i] });
        i += 1;
        continue;
      }
      // V₁ is still the V the card explains.
      const tail = /^[₀-₉′]*/.exec(run.slice(i + key.length))![0];
      parts.push({ text: key + tail, key });
      i += key.length + tail.length;
    }
    if (!all && run.length >= 3) plain += run;
    else parts.forEach((x) => (x.key ? symbol(x.key, x.text) : (plain += x.text)));
  };
  for (let n = 0; n < nodes.length; n += 1) {
    const node = nodes[n];
    if (node.type !== 'text') {
      flush();
      out.push({ node });
      continue;
    }
    const after = nodes[n + 1];
    const sub = after?.type === 'sub' ? after : undefined;
    let text = node.value;
    let last: string | undefined;
    if (sub) {
      const m = /[\p{L}]\p{M}*$/u.exec(text);
      const key = m ? `${m[0]}_${keyOf(sub.children)}` : '';
      if (m && known.includes(key)) {
        last = m[0];
        text = text.slice(0, -last.length);
      }
    }
    let i = 0;
    while (i < text.length) {
      const phrase = phrases.find((k) => text.startsWith(k, i));
      if (phrase) {
        symbol(phrase, phrase);
        i += phrase.length;
        continue;
      }
      const run = RUN.exec(text.slice(i))?.[0];
      if (!run) {
        plain += text[i];
        i += 1;
        continue;
      }
      letters(run);
      i += run.length;
    }
    if (last && sub) {
      symbol(`${last}_${keyOf(sub.children)}`, last, sub.children);
      n += 1;
    }
  }
  flush();
  return out;
}

/** The letters of an expression, in reading order. */
function order(nodes: MathNode[], keys: readonly string[]): string[] {
  return mathPieces(nodes, keys).flatMap((x) => {
    if (x.key !== undefined) return [x.key];
    const n = x.node;
    if (n.type === 'frac') return [...order(n.numerator, keys), ...order(n.denominator, keys)];
    if (n.type === 'group') return order(n.children, keys);
    return [];
  });
}

export const NUMBER = /\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;

export interface NumbersIn {
  /** "I =" */
  left: string;
  /** The right side, with letters where the numbers will go. */
  right: string;
  values: { key: string; value: string }[];
}

const same = (a: string) => a.replace(/[\s_{}()]/g, '');

/**
 * The last step of an example as letters waiting for numbers: "I = V / R = 230 / 46" gives V → 230 and R → 46.
 * Nothing when the letters and the numbers do not line up one to one; the step is then shown as it is written.
 */
export function numbersIn(formula: Formula): NumbersIn | null {
  const step = formula.example?.steps.at(-1);
  if (!step) return null;
  const parts = step.split(' = ');
  const keys = formula.variables.flatMap((v) => symbolsOf(v.symbol)).map(symbolKey);
  let options: string[];
  let numbers = parts[1];
  if (parts.length >= 3 && /\p{L}/u.test(parts[1]) && !/\p{L}/u.test(parts[2])) {
    const frac = /^([^/]+?)\s*\/\s*([^/]+)$/.exec(parts[1]);
    options = [frac ? `{${frac[1]}}/{${frac[2]}}` : parts[1]];
    numbers = parts[2];
  } else {
    options = equationLines(formula.equation)
      .map((l) => l.split(' = '))
      .filter((l) => l.length === 2 && same(symbolKey(l[0])) === same(parts[0]))
      .map((l) => l[1]);
  }
  // Powers of ten and roots would need more than a number in a letter's place.
  if (!numbers || /10[⁻⁰¹²³⁴-⁹]|√|\p{L}{2,}/u.test(numbers.replace(/π/g, ''))) return null;
  for (const right of options) {
    const letters = order(parseMarkup(right), keys);
    const constants: string[] = right.replace(/\^\{[^}]*\}|_\{[^}]*\}/g, '').match(NUMBER) ?? [];
    const found = (numbers.match(NUMBER) ?? []).filter((n) => {
      const at = constants.indexOf(n);
      if (at >= 0) constants.splice(at, 1);
      return at < 0;
    });
    if (letters.length > 0 && letters.length === found.length && new Set(letters).size === letters.length) return { left: parts[0], right, values: letters.map((key, i) => ({ key, value: found[i] })) };
  }
  return null;
}
