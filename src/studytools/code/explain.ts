import type { Translate } from '@/i18n';
import type { Language } from '@/store/settings';

import type { LanguageId } from './languages';
import { hintFor, type RunError } from './runner';

/** Turns what a language says when it stops into one or two sentences a beginner can act on. */

type TextLanguage = Exclude<LanguageId, 'web'>;

/** Words every program knows without making them, so a slip in one of them can be spotted. */
const KNOWN: Record<TextLanguage, string[]> = {
  python: ['print', 'input', 'range', 'len', 'int', 'float', 'str', 'list', 'sum', 'max', 'min', 'round', 'sorted', 'True', 'False', 'None'],
  javascript: ['console', 'prompt', 'Math', 'Number', 'String', 'Array', 'parseInt', 'parseFloat', 'true', 'false', 'null'],
  c: ['printf', 'scanf', 'main', 'return'],
  cpp: ['cout', 'cin', 'endl', 'main', 'return'],
  sql: [],
};

/** How many letters must change to turn one word into the other (a swap of two neighbours counts as one). */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The name a language says it does not know, if that is what went wrong. */
export function unknownName(error: RunError): string | null {
  const m = /name '([^']+)' is not defined/.exec(error.message) ?? /^([A-Za-z_$][\w$]*) is not defined/.exec(error.message) ?? /(?:variable|function) ([A-Za-z_]\w*) does not exist/.exec(error.message);
  return m ? m[1] : null;
}

/** The word the student most likely meant: one from their own code or the language, a letter or two away. */
export function didYouMean(name: string, code: string, language: TextLanguage): string | null {
  const text = code.replace(/#.*|\/\/.*|"[^"\n]*"|'[^'\n]*'/g, ' ');
  const words = new Set([...(text.match(/[A-Za-z_]\w*/g) ?? []), ...KNOWN[language]]);
  words.delete(name);
  const limit = name.length <= 3 ? 1 : 2;
  let best: { word: string; far: number } | null = null;
  for (const word of words) {
    if (Math.abs(word.length - name.length) > limit || word.length < 2) continue;
    const far = distance(name.toLowerCase(), word.toLowerCase());
    if (far <= limit && (!best || far < best.far)) best = { word, far };
  }
  return best?.word ?? null;
}

export interface Explained {
  /** What to do about it, in plain words. */
  text: string;
  /** The word to change, when it is known: the editor selects it. */
  word?: string;
  /** What the language itself said, for a student who wants to learn to read it. */
  raw?: string;
}

export function explainError(error: RunError, language: TextLanguage, code: string, languageName: string, lang: Language, t: Translate): Explained {
  if (error.name === 'NotAvailable') return { text: error.message };
  const raw = error.name === 'Error' ? error.message : `${error.name}: ${error.message}`;
  const name = unknownName(error);
  if (name) {
    const meant = didYouMean(name, code, language);
    return { text: meant ? t('tl.code.meant', { language: languageName, word: name, meant }) : t('tl.code.unknown', { language: languageName, word: name }), word: name, raw };
  }
  const hint = hintFor(error, language, lang);
  return hint ? { text: hint, raw } : { text: raw };
}

/**
 * The name a loop waits on and never changes: `while n < 20` with nothing inside that gives `n` a new value. Null when the code
 * is not that simple, so nobody is told something untrue.
 */
export function stuckName(code: string, language: TextLanguage): string | null {
  const rows = code.split('\n');
  for (let i = 0; i < rows.length; i += 1) {
    const m = language === 'python' ? /^(\s*)while\s+(.+):/.exec(rows[i]) : /^(\s*)while\s*\((.+)\)\s*\{?/.exec(rows[i]);
    if (!m) continue;
    const names = [...new Set(m[2].replace(/"[^"]*"|'[^']*'/g, '').match(/[A-Za-z_]\w*(?!\w|\s*\()/g) ?? [])].filter((n) => !['and', 'or', 'not', 'in', 'True', 'False', 'true', 'false', 'len'].includes(n));
    const inside: string[] = [];
    for (let j = i + 1; j < rows.length; j += 1) {
      if (rows[j].trim() === '') continue;
      if ((/^\s*/.exec(rows[j])?.[0].length ?? 0) <= m[1].length) break;
      inside.push(rows[j]);
    }
    const body = inside.join('\n');
    if (/\b(break|return)\b/.test(body)) continue;
    const changed = (n: string) => new RegExp(`(^|[^\\w.])${n}\\s*([-+*/%]=|\\+\\+|--|=(?!=)|,)|(\\+\\+|--)${n}\\b|\\b${n}\\.|>>\\s*${n}\\b|&${n}\\b`).test(body);
    if (names.length > 0 && !names.some(changed)) return names[0];
  }
  return null;
}
