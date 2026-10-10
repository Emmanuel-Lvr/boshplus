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
    message:
      'This use of new cannot be run here. new int[n]; and new int(5); written as a whole statement are understood; new inside another expression is not. Declare an array instead, for example int arr[5];',
  },
  {
    feature: 'delete',
    test: /\bdelete\b/,
    message: 'This use of delete cannot be run here. delete name; and delete[] name; written as a whole statement are understood.',
  },
  {
    feature: 'nullptr',
    test: /\bnullptr\b/,
    message:
      'Null pointers cannot be compared or tested here. nullptr is understood in p = nullptr; and int* p = nullptr; but not in a test such as if (p == nullptr).',
  },
  {
    feature: 'NULL',
    test: /\bNULL\b/,
    message:
      'Null pointers cannot be compared or tested here. NULL is understood in p = NULL; and int* p = NULL; but not in a test such as if (p == NULL).',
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

/** Like `stripLiterals`, but every character keeps its place (comments and strings become spaces), so positions still match. */
function mask(code: string): string {
  let out = '';
  let i = 0;
  const blank = (c: string) => (c === '\n' ? '\n' : ' ');
  while (i < code.length) {
    const c = code[i];
    const n = code[i + 1];
    if (c === '/' && n === '/') {
      while (i < code.length && code[i] !== '\n') {
        out += ' ';
        i += 1;
      }
    } else if (c === '/' && n === '*') {
      out += '  ';
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        out += blank(code[i]);
        i += 1;
      }
      if (i < code.length) out += '  ';
      i += 2;
    } else if (c === '"' || c === "'") {
      out += ' ';
      i += 1;
      while (i < code.length && code[i] !== c && code[i] !== '\n') {
        if (code[i] === '\\' && i + 1 < code.length) {
          out += '  ';
          i += 2;
        } else {
          out += ' ';
          i += 1;
        }
      }
      if (i < code.length && code[i] === c) {
        out += ' ';
        i += 1;
      }
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

const TYPE = String.raw`(?:(?:const|unsigned|signed|long|short|struct)\s+)*[A-Za-z_]\w*`;
const NAME = String.raw`[A-Za-z_]\w*`;

interface Edit {
  start: number;
  end: number;
  text: string;
}

/** Applies each edit (in place, last first) so positions of the earlier ones stay valid. */
function applyEdits(code: string, edits: Edit[]): string {
  return [...edits].sort((a, b) => b.start - a.start).reduce((acc, e) => acc.slice(0, e.start) + e.text + acc.slice(e.end), code);
}

export interface Prepared {
  /** The program to hand to the interpreter. */
  code: string;
  /** What was translated, in plain words (shown under the output). */
  notes: string[];
  /** Something left that the interpreter cannot run. */
  problem: Unsupported | null;
}

/**
 * The interpreter has no `new`, `delete` or null pointers, but it has arrays whose size is a variable, and pointers to them. So a
 * whole-statement `new` becomes such an array and a pointer to it, `delete` (which only frees memory) is dropped, and
 * `p = nullptr;` is dropped too. Every replacement stays on its own line, so error line numbers still match what the student
 * typed. Anything the translation does not cover is reported by `findUnsupported` on the result.
 */
export function prepareCpp(original: string): Prepared {
  let code = original;
  const notes = new Set<string>();
  let counter = 0;
  const storage = (name: string) => `${name}__heap${(counter += 1)}`;

  // int* p = new int[n];   and   int* p = new int[n]();
  const arrayDecl = new RegExp(String.raw`(^|[;{}\n)])(\s*)(${TYPE})\s*\*\s*(${NAME})\s*=\s*new\s+(${TYPE})\s*\[([^\]\n;]+)\]\s*(\(\s*\)|\{\s*\})?\s*;`, 'g');
  // p = new int[n];
  const arrayAssign = new RegExp(String.raw`(^|[;{}\n)])(\s*)(${NAME})\s*=\s*new\s+(${TYPE})\s*\[([^\]\n;]+)\]\s*(\(\s*\)|\{\s*\})?\s*;`, 'g');
  // int* p = new int(5);  /  int* p = new int;
  const scalarDecl = new RegExp(String.raw`(^|[;{}\n)])(\s*)(${TYPE})\s*\*\s*(${NAME})\s*=\s*new\s+(${TYPE})\s*(?:\(([^()\n;]*)\))?\s*;`, 'g');
  const scalarAssign = new RegExp(String.raw`(^|[;{}\n)])(\s*)(${NAME})\s*=\s*new\s+(${TYPE})\s*(?:\(([^()\n;]*)\))?\s*;`, 'g');
  const dropDelete = new RegExp(String.raw`(^|[;{}\n)])(\s*)delete\s*(?:\[\s*\])?\s*${NAME}\s*;`, 'g');
  const nullDecl = new RegExp(String.raw`(^|[;{}\n)])(\s*)(${TYPE})\s*\*\s*(${NAME})\s*=\s*(?:nullptr|NULL)\s*;`, 'g');
  const nullAssign = new RegExp(String.raw`(^|[;{}\n)])(\s*)${NAME}\s*=\s*(?:nullptr|NULL)\s*;`, 'g');

  const pass = (re: RegExp, build: (m: RegExpExecArray) => string, note: string) => {
    const masked = mask(code);
    const edits: Edit[] = [];
    re.lastIndex = 0;
    for (let m = re.exec(masked); m; m = re.exec(masked)) {
      const keep = m[1].length + m[2].length;
      // Same line count in and out: the text of the match is replaced by one line (plus its own line breaks, kept).
      const breaks = (m[0].slice(keep).match(/\n/g) ?? []).length;
      edits.push({ start: m.index + keep, end: m.index + m[0].length, text: build(m) + '\n'.repeat(breaks) });
      notes.add(note);
      if (m[0].length === 0) re.lastIndex += 1;
    }
    code = applyEdits(code, edits);
  };

  const heapNote = 'new and delete are simulated here with a fixed-size array. Memory is never really freed, so a mistake such as using a pointer after delete is not caught.';
  const nullNote = 'Lines that set a pointer to null, such as p = nullptr, are skipped here, and a pointer is never tested against null.';
  const fill = (arr: string, expr: string, zero: boolean) => (zero ? ` for (int ${arr}__i = 0; ${arr}__i < (${expr}); ${arr}__i++) { ${arr}[${arr}__i] = 0; }` : '');

  pass(
    arrayDecl,
    (m) => {
      const [, , , ptrType, name, elem, expr, init] = m;
      const arr = storage(name);
      return `${elem} ${arr}[${expr}];${fill(arr, expr, !!init)} ${ptrType}* ${name} = ${arr};`;
    },
    heapNote,
  );
  pass(
    arrayAssign,
    (m) => {
      const [, , , name, elem, expr, init] = m;
      const arr = storage(name);
      return `${elem} ${arr}[${expr}];${fill(arr, expr, !!init)} ${name} = ${arr};`;
    },
    heapNote,
  );
  pass(
    scalarDecl,
    (m) => {
      const [, , , ptrType, name, elem, value] = m;
      const cell = storage(name);
      return `${elem} ${cell}${value && value.trim() !== '' ? ` = ${value}` : ''}; ${ptrType}* ${name} = &${cell};`;
    },
    heapNote,
  );
  pass(
    scalarAssign,
    (m) => {
      const [, , , name, elem, value] = m;
      const cell = storage(name);
      return `${elem} ${cell}${value && value.trim() !== '' ? ` = ${value}` : ''}; ${name} = &${cell};`;
    },
    heapNote,
  );
  pass(dropDelete, () => ';', heapNote);
  pass(nullDecl, (m) => `${m[3]}* ${m[4]};`, nullNote);
  pass(nullAssign, () => ';', nullNote);

  return { code, notes: [...notes], problem: findUnsupported(code) };
}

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
