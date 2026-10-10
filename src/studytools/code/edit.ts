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
 * JavaScript and CSS). `prev` and `next` are the field's text before and after the change; if the change was anything but one
 * newline typed in, this returns null and the text is left alone. `caret` is where the caret was before the change, which
 * settles the (rare) case where the same text could come from two places.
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
  const opens = grammar === 'python' ? trimmed.endsWith(':') : grammar === 'js' || grammar === 'css' || grammar === 'clike' ? trimmed.endsWith('{') : false;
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

const key = (label: string, insert: string, name: string, back = 0): SymbolKey => ({ label, insert, name, back });

const TAB = key('Tab', INDENT, 'Indent');
const BRACKETS = [key('( )', '()', 'Parentheses', 1), key('[ ]', '[]', 'Square brackets', 1), key('{ }', '{}', 'Curly braces', 1), key('" "', '""', 'Double quotes', 1), key("' '", "''", 'Single quotes', 1)];

/** The few keys above the keyboard for a file: the ones that are slow to find on a phone. */
export function symbolKeys(language: LanguageId, grammar: Grammar): SymbolKey[] {
  if (grammar === 'html') return [TAB, key('<', '<', 'Less than'), key('>', '>', 'Greater than'), key('</>', '</>', 'Closing tag', 1), key('=', '=', 'Equals'), ...BRACKETS.slice(3)];
  if (grammar === 'css') return [TAB, key('{ }', '{}', 'Curly braces', 1), key(':', ': ', 'Colon'), key(';', ';', 'Semicolon'), key('#', '#', 'Hash'), key('.', '.', 'Dot'), ...BRACKETS.slice(0, 1)];
  if (language === 'python') return [TAB, ...BRACKETS, key(':', ':', 'Colon'), key('=', ' = ', 'Equals'), key('#', '# ', 'Comment')];
  if (grammar === 'sql') return [TAB, key('( )', '()', 'Parentheses', 1), key("' '", "''", 'Single quotes', 1), key(',', ', ', 'Comma'), key(';', ';', 'Semicolon'), key('*', '*', 'Star'), key('=', ' = ', 'Equals'), key('%', '%', 'Percent'), key('--', '-- ', 'Comment')];
  if (grammar === 'clike') {
    const io = language === 'cpp' ? [key('<<', ' << ', 'Output arrows'), key('>>', ' >> ', 'Input arrows')] : [key('&', '&', 'Address of'), key('%', '%', 'Percent')];
    return [TAB, ...BRACKETS, key(';', ';', 'Semicolon'), key('=', ' = ', 'Equals'), ...io, key('#', '#', 'Hash')];
  }
  return [TAB, ...BRACKETS, key(';', ';', 'Semicolon'), key('=', ' = ', 'Equals'), key('//', '// ', 'Comment')];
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
