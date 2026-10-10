import type { Grammar, LanguageId } from './languages';

/** Pure text-editing rules for the code editor: nothing here knows about React. */

export interface Selection {
  start: number;
  end: number;
}

export interface Edit {
  text: string;
  /** Where the caret goes afterwards. */
  cursor: number;
}

export const INDENT = '    ';

/**
 * Keeps the indent when the student presses Enter, and adds one level after a line that opens a block (`:` in Python, `{` in
 * the C family and JavaScript). `prev` and `next` are the field's text before and after the change; if the change was anything
 * but one newline typed in, this returns null and the text is left alone. `caret` is where the caret was before the change,
 * which settles the (rare) case where the same text could come from two places.
 */
export function autoIndent(prev: string, next: string, grammar: Grammar, caret?: number): Edit | null {
  if (next.length !== prev.length + 1) return null;
  let i = 0;
  while (i < prev.length && prev[i] === next[i]) i += 1;
  if (next[i] !== '\n' || next.slice(i + 1) !== prev.slice(i)) return null;

  // Typing a newline next to another one gives the same text from several places; the caret says which, else the first.
  if (caret !== undefined && caret >= 0 && caret <= prev.length && prev.slice(0, caret) + '\n' + prev.slice(caret) === next) i = caret;
  else while (i > 0 && prev[i - 1] === '\n') i -= 1;

  const lineStart = i === 0 ? 0 : next.lastIndexOf('\n', i - 1) + 1;
  const before = next.slice(lineStart, i);
  const indent = /^[ \t]*/.exec(before)?.[0] ?? '';
  const trimmed = before.replace(/\s+$/, '');
  const opens = grammar === 'python' ? trimmed.endsWith(':') : grammar === 'js' || grammar === 'clike' || grammar === 'css' ? trimmed.endsWith('{') : false;
  const add = indent + (opens ? INDENT : '');
  if (add === '') return null;
  return { text: next.slice(0, i + 1) + add + next.slice(i + 1), cursor: i + 1 + add.length };
}

/** Puts `insert` where the caret is (replacing a selection), with the caret `back` characters before the end of it. */
export function insertAt(text: string, selection: Selection, insert: string, back = 0): Edit {
  const start = Math.max(0, Math.min(selection.start, text.length));
  const end = Math.max(start, Math.min(selection.end, text.length));
  return { text: text.slice(0, start) + insert + text.slice(end), cursor: start + insert.length - back };
}

export interface SymbolKey {
  label: string;
  insert: string;
  /** Characters to step the caret back, so "()" leaves it between the brackets. */
  back?: number;
  /** A screen-reader name for the key. */
  name: string;
}

const common: SymbolKey[] = [
  { label: '( )', insert: '()', back: 1, name: 'Parentheses' },
  { label: '{ }', insert: '{}', back: 1, name: 'Curly braces' },
  { label: '[ ]', insert: '[]', back: 1, name: 'Square brackets' },
  { label: '"', insert: '""', back: 1, name: 'Double quote' },
  { label: "'", insert: "''", back: 1, name: 'Single quote' },
  { label: ':', insert: ':', name: 'Colon' },
  { label: '=', insert: ' = ', name: 'Equals' },
  { label: ';', insert: ';', name: 'Semicolon' },
  { label: '+', insert: ' + ', name: 'Plus' },
  { label: '-', insert: ' - ', name: 'Minus' },
  { label: '*', insert: ' * ', name: 'Times' },
  { label: '/', insert: ' / ', name: 'Divide' },
  { label: '<', insert: ' < ', name: 'Less than' },
  { label: '>', insert: ' > ', name: 'Greater than' },
  { label: '#', insert: '#', name: 'Hash' },
];

const tab: SymbolKey = { label: 'Tab', insert: INDENT, name: 'Indent' };

const web: SymbolKey[] = [
  { label: '<', insert: '<', name: 'Less than' },
  { label: '>', insert: '>', name: 'Greater than' },
  { label: '</>', insert: '</>', back: 1, name: 'Closing tag' },
  { label: 'class=""', insert: 'class=""', back: 1, name: 'class attribute' },
  { label: 'id=""', insert: 'id=""', back: 1, name: 'id attribute' },
  { label: '<div>', insert: '<div></div>', back: 6, name: 'div element' },
  { label: '<p>', insert: '<p></p>', back: 4, name: 'paragraph element' },
  { label: '{ }', insert: '{}', back: 1, name: 'Curly braces' },
  { label: '( )', insert: '()', back: 1, name: 'Parentheses' },
  { label: ';', insert: ';', name: 'Semicolon' },
  { label: ':', insert: ': ', name: 'Colon' },
  { label: '"', insert: '""', back: 1, name: 'Double quote' },
  { label: '=', insert: ' = ', name: 'Equals' },
];

/** The keys above the keyboard for a file, ordered the way that language needs them most. */
export function symbolKeys(language: LanguageId, grammar: Grammar): SymbolKey[] {
  if (grammar === 'html' || grammar === 'css' || (language === 'web' && grammar === 'js')) {
    const forFile = grammar === 'html' ? web : web.filter((k) => !/^</.test(k.label) && !/=""$/.test(k.label));
    return [tab, ...forFile];
  }
  if (grammar === 'python') return [tab, ...common.filter((k) => k.label !== ';')];
  if (grammar === 'bash') return [tab, ...common.filter((k) => k.label !== ':')];
  if (grammar === 'sql') return [tab, ...common.filter((k) => !['{ }', '#', ':'].includes(k.label)), { label: ',', insert: ', ', name: 'Comma' }];
  return [tab, ...common.filter((k) => k.label !== '#' && k.label !== ':'), { label: ',', insert: ', ', name: 'Comma' }];
}

/** Where `query` starts in `text`, every time (case-insensitive). */
export function findAll(text: string, query: string): number[] {
  if (query === '') return [];
  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  const found: number[] = [];
  let at = hay.indexOf(needle);
  while (at !== -1 && found.length < 500) {
    found.push(at);
    at = hay.indexOf(needle, at + Math.max(1, needle.length));
  }
  return found;
}

export const lineCount = (text: string): number => text.split('\n').length;

export const longestLine = (text: string): number => text.split('\n').reduce((n, l) => Math.max(n, l.replace(/\t/g, INDENT).length), 0);

/** A hard cap on a file, so a paste cannot fill the phone's storage. */
export const MAX_FILE_CHARS = 40000;

export const clampFile = (text: string): string => (text.length > MAX_FILE_CHARS ? text.slice(0, MAX_FILE_CHARS) : text);

/**
 * Phone keyboards turn "straight" quotes and dashes into curly ones ("smart punctuation"), which no language accepts.
 * Typed or pasted, they are put back as plain characters.
 */
export const normalizeTyped = (text: string): string =>
  text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/–/g, '-')
    .replace(/—/g, '--')
    .replace(/…/g, '...')
    .replace(/ /g, ' ');
