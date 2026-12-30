/**
 * Splits a line of text into plain words, **bold** words and maths. The app font has only some superscripts (², ³), so a
 * line such as "aᵐ × aⁿ" came out in two sizes; the maths parts are drawn in the phone's own font, which has them all.
 */

export interface TextRun {
  text: string;
  bold: boolean;
  maths: boolean;
}

/** Signs that only maths uses: a root, a power written with ^, and the superscripts the app font does not have. */
const STRONG = /[√^⁰⁴-⁹⁺⁻⁼⁽⁾ⁿᵃ-ᵛˣʸᶻ]|(?:^|[^A-Za-zÀ-ÖØ-öø-ÿ])[A-Za-z)][¹²³]|\d[²³](?![A-Za-z])/;
const OPERATOR = /^[=+−×÷/<>≤≥≠±≈-]$/;
/** Something that can stand inside a sum: no word in it, at most one letter in a row. (× and ÷ sit among the accented letters.) */
const LINK = /^(?:[^A-Za-zÀ-ÖØ-öø-ÿ]|[A-Za-z](?![A-Za-zÀ-ÖØ-öø-ÿ]))+$/;

const fits = (word: string) => STRONG.test(word) || LINK.test(word);

export function mathsRuns(text: string): TextRun[] {
  const out: TextRun[] = [];
  const push = (t: string, bold: boolean, maths: boolean) => {
    const last = out[out.length - 1];
    if (last && last.bold === bold && last.maths === maths) last.text += t;
    else if (t) out.push({ text: t, bold, maths });
  };
  text.split('**').forEach((part, b) => {
    const bold = b % 2 === 1;
    const words = part.split(/(\s+)/).filter((w) => w !== '');
    const isSpace = (w: string) => /^\s+$/.test(w);
    for (let i = 0; i < words.length; ) {
      if (isSpace(words[i]) || !fits(words[i])) {
        push(words[i], bold, false);
        i += 1;
        continue;
      }
      let end = i;
      for (let j = i; j < words.length && (isSpace(words[j]) || fits(words[j])); j += 1) {
        if (!isSpace(words[j])) end = j;
        // "Multiply by x: 4x × x": the colon ends one thing and starts another.
        if (words[j].endsWith(':')) break;
      }
      // "a √2": the article is a word, not the start of the sum.
      if (/^a$/i.test(words[i]) && end > i && !OPERATOR.test(words[i + 2] ?? '')) {
        push(words[i], bold, false);
        i += 1;
        continue;
      }
      const run = words.slice(i, end + 1);
      const maths = run.some((w) => STRONG.test(w)) || (run.length > 2 && run.some((w) => /^[=×÷]$/.test(w)));
      push(run.join(''), bold, maths);
      i = end + 1;
    }
  });
  return out;
}

/** The whole line is a sum or a formula, not a sentence with one in it. */
export const isAllMaths = (text: string): boolean => {
  const runs = mathsRuns(text).filter((r) => r.text.trim());
  return runs.length > 0 && runs.every((r) => r.maths);
};
