import type { Grammar } from './languages';

/**
 * A small syntax highlighter: text in, coloured pieces out. It reads the whole text at once (so a triple-quoted string or a
 * `/* ... *\/` comment can span lines) and never throws: anything it does not understand is plain text. The pieces always join
 * back into exactly the input, which is what lets the editor draw them over the text field without moving a character.
 */

export type TokenKind = 'plain' | 'keyword' | 'flow' | 'builtin' | 'string' | 'number' | 'comment' | 'operator' | 'tag' | 'attr' | 'variable';

export interface Token {
  text: string;
  kind: TokenKind;
}

interface Spec {
  lineComments: string[];
  blockComments: [string, string][];
  /** Quote openers, longest first. A triple quote or a backtick may run over lines; the others stop at the line end. */
  strings: string[];
  keywords: Set<string>;
  flow: Set<string>;
  constants: Set<string>;
  ignoreCase?: boolean;
  /** `#include`, `#define`: a hash at the start of a line begins a directive. */
  directives?: boolean;
  /** `$name` is a variable. */
  dollarVariables?: boolean;
  /** Words that name what follows them (`def area`, `class Cat`), drawn like a call. */
  namers: Set<string>;
}

const set = (words: string) => new Set(words.split(/\s+/).filter(Boolean));

const PYTHON: Spec = {
  lineComments: ['#'],
  blockComments: [],
  strings: ['"""', "'''", '"', "'"],
  keywords: set('def class return import from as lambda pass global nonlocal with try except finally raise assert del yield async await'),
  flow: set('if elif else for while break continue in not and or is match case'),
  constants: set('True False None'),
  namers: set('def class'),
};

const JS: Spec = {
  lineComments: ['//'],
  blockComments: [['/*', '*/']],
  strings: ['`', '"', "'"],
  keywords: set('const let var function return class extends new this import export from default async await try catch finally throw typeof instanceof void delete static super yield of get set'),
  flow: set('if else for while do switch case break continue'),
  constants: set('true false null undefined NaN Infinity'),
  namers: set('function class'),
};

const CLIKE: Spec = {
  lineComments: ['//'],
  blockComments: [['/*', '*/']],
  strings: ['"', "'", '`'],
  keywords: set(
    'int long short char float double bool boolean byte void string String auto const static struct class enum union public private protected internal namespace using include import package interface extends implements throws throw try catch finally return new delete template typename virtual override final abstract sealed readonly var val let mut pub impl trait use mod fn func defer chan go type extern unsigned signed size_t this self super where as is in out ref typeof sizeof operator nullptr foreach',
  ),
  flow: set('if else for while do switch case break continue goto default match loop select'),
  constants: set('true false null nil None'),
  directives: true,
  namers: set('class struct enum interface fn func namespace trait'),
};

const SQL: Spec = {
  lineComments: ['--'],
  blockComments: [['/*', '*/']],
  strings: ["'", '"'],
  keywords: set(
    'select from where group by order having insert into values update set delete create table drop alter add column primary key foreign references index view join inner left right outer full cross on as distinct union all limit offset and or not in is null like between exists case when then else end asc desc count sum avg min max default unique check constraint with',
  ),
  flow: set(''),
  constants: set('true false'),
  ignoreCase: true,
  namers: set(''),
};

const BASH: Spec = {
  lineComments: ['#'],
  blockComments: [],
  strings: ['"', "'"],
  keywords: set('echo cd ls cat grep sed awk mkdir rm cp mv chmod export read printf test source exit return local function declare unset'),
  flow: set('if then else elif fi for in do done while until case esac select'),
  constants: set('true false'),
  dollarVariables: true,
  namers: set(''),
};

const SPECS: Partial<Record<Grammar, Spec>> = { python: PYTHON, js: JS, clike: CLIKE, sql: SQL, bash: BASH };

const NUMBER = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;
const WORD = /^[A-Za-z_$][\w$]*/;
const OPERATORS = '+-*/%<>!&|^~';

/** Joins neighbours of the same kind, so a long run of plain text is one piece, not hundreds. */
function merge(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const t of tokens) {
    if (t.text === '') continue;
    const last = out[out.length - 1];
    if (last && last.kind === t.kind) last.text += t.text;
    else out.push({ ...t });
  }
  return out;
}

/** Index just after a quoted string that starts at `start` with opener `q`. */
function stringEnd(code: string, start: number, q: string): number {
  const multiline = q.length === 3 || q === '`';
  let i = start + q.length;
  while (i < code.length) {
    const c = code[i];
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (code.startsWith(q, i)) return i + q.length;
    if (c === '\n' && !multiline) return i;
    i += 1;
  }
  return code.length;
}

function tokenizeGeneric(code: string, spec: Spec): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let lineStart = true;
  let previousWord = '';
  const push = (text: string, kind: TokenKind) => tokens.push({ text, kind });

  while (i < code.length) {
    const rest = code.slice(i);
    const c = code[i];

    if (c === '\n') {
      push(c, 'plain');
      i += 1;
      lineStart = true;
      continue;
    }

    const block = spec.blockComments.find(([open]) => rest.startsWith(open));
    if (block) {
      const close = code.indexOf(block[1], i + block[0].length);
      const end = close === -1 ? code.length : close + block[1].length;
      push(code.slice(i, end), 'comment');
      i = end;
      lineStart = false;
      continue;
    }

    if (spec.lineComments.some((lc) => rest.startsWith(lc))) {
      // A bash `$#` or `${#x}` is not a comment.
      if (!(spec.dollarVariables && i > 0 && (code[i - 1] === '$' || code[i - 1] === '{'))) {
        const nl = code.indexOf('\n', i);
        const end = nl === -1 ? code.length : nl;
        push(code.slice(i, end), 'comment');
        i = end;
        continue;
      }
    }

    if (spec.directives && lineStart && c === '#') {
      const m = /^#\s*[A-Za-z_]+/.exec(rest);
      if (m) {
        push(m[0], 'keyword');
        i += m[0].length;
        const angle = /^(\s*)(<[^>\n]*>)/.exec(code.slice(i));
        if (angle) {
          push(angle[1], 'plain');
          push(angle[2], 'string');
          i += angle[0].length;
        }
        lineStart = false;
        continue;
      }
    }

    const quote = spec.strings.find((q) => rest.startsWith(q));
    if (quote) {
      const end = stringEnd(code, i, quote);
      push(code.slice(i, end), 'string');
      i = end;
      lineStart = false;
      continue;
    }

    if (/\s/.test(c)) {
      push(c, 'plain');
      i += 1;
      continue;
    }
    lineStart = false;

    if (spec.dollarVariables && c === '$') {
      const m = /^\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9#?@*$!])/.exec(rest);
      if (m) {
        push(m[0], 'variable');
        i += m[0].length;
        continue;
      }
    }

    const prevChar = i > 0 ? code[i - 1] : '';
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(code[i + 1] ?? '') && !/[\w)\]]/.test(prevChar))) {
      const m = NUMBER.exec(rest);
      if (m && !/[\w$]/.test(prevChar)) {
        push(m[0], 'number');
        i += m[0].length;
        continue;
      }
    }

    const word = WORD.exec(rest);
    if (word) {
      const w = word[0];
      const key = spec.ignoreCase ? w.toLowerCase() : w;
      const after = code.slice(i + w.length);
      let kind: TokenKind = 'plain';
      if (spec.keywords.has(key)) kind = 'keyword';
      else if (spec.flow.has(key)) kind = 'flow';
      else if (spec.constants.has(key)) kind = 'number';
      else if (spec.namers.has(previousWord)) kind = 'builtin';
      else if (/^\s*\(/.test(after) && !spec.ignoreCase) kind = 'builtin';
      push(w, kind);
      previousWord = w;
      i += w.length;
      continue;
    }

    previousWord = '';
    if (OPERATORS.includes(c)) {
      push(c, 'operator');
      i += 1;
      continue;
    }
    push(c, 'plain');
    i += 1;
  }
  return tokens;
}

function tokenizeHtml(code: string): Token[] {
  const tokens: Token[] = [];
  const push = (text: string, kind: TokenKind) => tokens.push({ text, kind });
  let i = 0;
  while (i < code.length) {
    if (code.startsWith('<!--', i)) {
      const close = code.indexOf('-->', i + 4);
      const end = close === -1 ? code.length : close + 3;
      push(code.slice(i, end), 'comment');
      i = end;
      continue;
    }
    const doctype = /^<!DOCTYPE[^>]*>/i.exec(code.slice(i));
    if (doctype) {
      push(doctype[0], 'keyword');
      i += doctype[0].length;
      continue;
    }
    const open = /^<\/?[A-Za-z][\w:-]*/.exec(code.slice(i));
    if (open) {
      push(open[0], 'tag');
      i += open[0].length;
      // Inside the tag: attributes, their values, and the closing bracket.
      while (i < code.length && code[i] !== '>') {
        const ch = code[i];
        if (ch === '"' || ch === "'") {
          const close = code.indexOf(ch, i + 1);
          const end = close === -1 ? code.length : close + 1;
          push(code.slice(i, end), 'string');
          i = end;
          continue;
        }
        const attr = /^[A-Za-z_:@][\w:.-]*/.exec(code.slice(i));
        if (attr) {
          push(attr[0], 'attr');
          i += attr[0].length;
          continue;
        }
        push(ch, 'plain');
        i += 1;
      }
      if (i < code.length) {
        push(code[i], 'tag');
        i += 1;
      }
      continue;
    }
    push(code[i], 'plain');
    i += 1;
  }
  return tokens;
}

function tokenizeCss(code: string): Token[] {
  const tokens: Token[] = [];
  const push = (text: string, kind: TokenKind) => tokens.push({ text, kind });
  let i = 0;
  let depth = 0;
  while (i < code.length) {
    const rest = code.slice(i);
    const c = code[i];
    if (rest.startsWith('/*')) {
      const close = code.indexOf('*/', i + 2);
      const end = close === -1 ? code.length : close + 2;
      push(code.slice(i, end), 'comment');
      i = end;
      continue;
    }
    if (c === '"' || c === "'") {
      const close = code.indexOf(c, i + 1);
      const end = close === -1 ? code.length : close + 1;
      push(code.slice(i, end), 'string');
      i = end;
      continue;
    }
    if (c === '{') depth += 1;
    if (c === '}') depth = Math.max(0, depth - 1);
    if (c === '{' || c === '}' || c === ';' || c === ':' || c === ',') {
      push(c, 'plain');
      i += 1;
      continue;
    }
    const hex = /^#[0-9a-fA-F]{3,8}\b/.exec(rest);
    if (hex && depth > 0) {
      push(hex[0], 'number');
      i += hex[0].length;
      continue;
    }
    const num = /^-?(?:\d+\.?\d*|\.\d+)(?:%|[a-zA-Z]+)?/.exec(rest);
    if (num && depth > 0 && !/[\w-]/.test(i > 0 ? code[i - 1] : '')) {
      push(num[0], 'number');
      i += num[0].length;
      continue;
    }
    const atRule = /^@[\w-]+/.exec(rest);
    if (atRule) {
      push(atRule[0], 'keyword');
      i += atRule[0].length;
      continue;
    }
    const word = /^[A-Za-z_-][\w-]*/.exec(rest);
    if (word) {
      const after = code.slice(i + word[0].length);
      if (depth > 0) {
        // A name followed by a colon is a property; a name followed by "(" is a function such as rgb().
        if (/^\s*:/.test(after)) push(word[0], 'keyword');
        else if (/^\(/.test(after)) push(word[0], 'builtin');
        else push(word[0], 'plain');
      } else {
        push(word[0], 'tag');
      }
      i += word[0].length;
      continue;
    }
    if ((c === '.' || c === '#') && depth === 0) {
      const sel = /^[.#][\w-]+/.exec(rest);
      if (sel) {
        push(sel[0], 'builtin');
        i += sel[0].length;
        continue;
      }
    }
    push(c, 'plain');
    i += 1;
  }
  return tokens;
}

/** The coloured pieces of `code`. Joining their `text` gives back `code` exactly. */
export function tokenize(code: string, grammar: Grammar): Token[] {
  if (code === '') return [];
  if (grammar === 'html') return merge(tokenizeHtml(code));
  if (grammar === 'css') return merge(tokenizeCss(code));
  const spec = SPECS[grammar];
  return merge(spec ? tokenizeGeneric(code, spec) : [{ text: code, kind: 'plain' }]);
}
