/**
 * Beginner C and C++ run in a small interpreter that does not know every feature. When a program uses one it cannot read,
 * the interpreter only says "parsing failure", which sounds like a typo. This looks for the common ones first, so the student is
 * told what is really wrong and what to use instead.
 */

export interface Unsupported {
  line: number;
  feature: string;
  message: string;
}

/** The code with comments and string / character literals blanked out (line breaks kept), so words inside them do not count. */
export function stripLiterals(code: string): string {
  let out = '';
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    const next = code[i + 1];
    if (c === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') i += 1;
    } else if (c === '/' && next === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
    } else if (c === '"' || c === "'") {
      i += 1;
      while (i < code.length && code[i] !== c && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1;
      i += 1;
      out += ' ';
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

const RULES: { feature: string; test: RegExp; message: string }[] = [
  {
    feature: 'new',
    test: /\bnew\b/,
    message: 'new (dynamic memory) is not available in this playground yet. Use a fixed-size array instead, for example int arr[5];',
  },
  {
    feature: 'delete',
    test: /\bdelete\b/,
    message: 'delete is not available here because new is not. With a fixed-size array such as int arr[5]; there is nothing to delete.',
  },
  {
    feature: 'nullptr',
    test: /\bnullptr\b/,
    message: 'nullptr is not available here. Use NULL, or leave the line out.',
  },
  {
    feature: 'class',
    test: /\bclass\b/,
    message: 'Classes are not available in this playground yet. Try the same idea with plain variables, arrays and functions.',
  },
  {
    feature: 'template',
    test: /\btemplate\b/,
    message: 'Templates are not available in this playground yet.',
  },
  {
    feature: 'std::',
    test: /\bstd\s*::/,
    message: 'Write cout and cin directly after using namespace std; (the std:: prefix is not read here).',
  },
  {
    feature: 'auto',
    test: /\bauto\b/,
    message: 'auto is not available here. Write the type out, for example int or double.',
  },
];

/** The first thing in `code` that the interpreter cannot run, or null. Comments and strings are ignored. */
export function findUnsupported(code: string): Unsupported | null {
  const lines = stripLiterals(code).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    for (const rule of RULES) {
      if (rule.test.test(lines[i])) return { line: i + 1, feature: rule.feature, message: rule.message };
    }
  }
  return null;
}
