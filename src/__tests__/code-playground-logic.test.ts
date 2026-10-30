import { describe, expect, it } from '@jest/globals';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as join_ } from 'node:path';

import { findUnsupported, prepareCpp, stripLiterals } from '@/studytools/code/cppCheck';
import { autoIndent, autoPair, autoUnpair, insertAt, normalizeTyped, symbolKeys } from '@/studytools/code/edit';
import { EXAMPLES, examplesFor, starterFor } from '@/studytools/code/examples';
import { tokenize } from '@/studytools/code/highlight';
import { asksForInput, fileLabel, getLanguage, grammarFor, isLanguageId, LANGUAGES } from '@/studytools/code/languages';
import { composeWebPage, cppRunnerPage, describeError, hintFor, javascriptRunnerPage, JSCPP_COMMIT, parseCppError, parseMessage, parsePythonError, parseSqlError, pythonRunnerPage, sqlRunnerPage, SQLJS_VERSION } from '@/studytools/code/runner';

const join = (code: string, g: Parameters<typeof tokenize>[1]) => tokenize(code, g).map((t) => t.text).join('');
const kinds = (code: string, g: Parameters<typeof tokenize>[1]) => tokenize(code, g).filter((t) => t.kind !== 'plain').map((t) => `${t.kind}:${t.text}`);

describe('typing assist', () => {
  // The text before, and after one character was typed at `at`.
  const type = (prev: string, at: number, ch: string) => ({ prev, next: prev.slice(0, at) + ch + prev.slice(at), at });

  it('brings the closer of a bracket, with the caret between', () => {
    const t = type('print', 5, '(');
    expect(autoPair(t.prev, t.next, 'python', t.at)).toEqual({ text: 'print()', cursor: 6 });
    const u = type('x = ', 4, '[');
    expect(autoPair(u.prev, u.next, 'python', u.at)).toEqual({ text: 'x = []', cursor: 5 });
    const v = type('if (a)', 6, '{');
    expect(autoPair(v.prev, v.next, 'clike', v.at)).toEqual({ text: 'if (a){}', cursor: 7 });
  });

  it('does not bring a closer in front of a word', () => {
    const t = type('foo', 0, '(');
    expect(autoPair(t.prev, t.next, 'js', t.at)).toBeNull();
    // Before a closer or a space it does.
    const u = type('f()', 2, '(');
    expect(autoPair(u.prev, u.next, 'js', u.at)).toEqual({ text: 'f(())', cursor: 3 });
  });

  it('steps over a closer that is already there instead of adding another', () => {
    const t = type('print()', 6, ')');
    expect(autoPair(t.prev, t.next, 'python', t.at)).toEqual({ text: 'print()', cursor: 7 });
    const q = type('s = ""', 5, '"');
    expect(autoPair(q.prev, q.next, 'python', q.at)).toEqual({ text: 's = ""', cursor: 6 });
  });

  it('closes a string, but treats a quote inside a word as an apostrophe', () => {
    const t = type('print(', 6, '"');
    expect(autoPair(t.prev, t.next, 'python', t.at)).toEqual({ text: 'print(""', cursor: 7 });
    const word = type("# don", 5, "'");
    expect(autoPair(word.prev, word.next, 'python', word.at)).toBeNull();
    // A Python string prefix still starts a string.
    const f = type('x = f', 5, '"');
    expect(autoPair(f.prev, f.next, 'python', f.at)).toEqual({ text: 'x = f""', cursor: 6 });
    // A third quote in a row is a triple quote, not a new pair.
    const triple = type('x = ""', 6, '"');
    expect(autoPair(triple.prev, triple.next, 'python', triple.at)).toBeNull();
    // SQL strings use single quotes; a backtick pairs only in JavaScript.
    const sql = type("WHERE name = ", 13, "'");
    expect(autoPair(sql.prev, sql.next, 'sql', sql.at)).toEqual({ text: "WHERE name = ''", cursor: 14 });
    const tick = type('const a = ', 10, '`');
    expect(autoPair(tick.prev, tick.next, 'js', tick.at)?.text).toBe('const a = ``');
    expect(autoPair(tick.prev, tick.next, 'python', tick.at)).toBeNull();
  });

  it('puts a closing brace typed on an indented empty line one level back', () => {
    const t = type('int main() {\n    return 0;\n    ', 31, '}');
    expect(autoPair(t.prev, t.next, 'clike', t.at)).toEqual({ text: 'int main() {\n    return 0;\n}', cursor: 28 });
    // Not in the middle of a line.
    const u = type('    x = ', 8, '}');
    expect(autoPair(u.prev, u.next, 'js', u.at)).toBeNull();
  });

  it('does nothing for plain typing, pastes and deletions', () => {
    expect(autoPair('ab', 'abc', 'python', 2)).toBeNull();
    expect(autoPair('ab', 'a(b)', 'python', 1)).toBeNull();
    expect(autoPair('abc', 'ab', 'python', 3)).toBeNull();
    expect(autoPair('a', 'a\n', 'js', 1)).toBeNull();
  });

  it('removes both halves when backspace hits an empty pair', () => {
    expect(autoUnpair('print()', 'print)', 'python', 6)).toEqual({ text: 'print', cursor: 5 });
    expect(autoUnpair('s = ""', 's = "', 'python', 5)).toEqual({ text: 's = ', cursor: 4 });
    // Only an empty pair: a bracket with something inside, or no caret, is left alone.
    expect(autoUnpair('f(x)', 'fx)', 'js', 2)).toBeNull();
    expect(autoUnpair('print()', 'print)', 'python')).toBeNull();
  });

  it('opens a block with Enter between braces, and puts the closer under the opener', () => {
    expect(autoIndent('int main() {}', 'int main() {\n}', 'clike', 12)).toEqual({ text: 'int main() {\n    \n}', cursor: 17 });
    expect(autoIndent('  if (a) {}', '  if (a) {\n}', 'js', 10)).toEqual({ text: '  if (a) {\n      \n  }', cursor: 17 });
    expect(autoIndent('x = []', 'x = [\n]', 'python', 5)).toEqual({ text: 'x = [\n    \n]', cursor: 10 });
  });
});

describe('page sessions', () => {
  it('stamps every page with the session of the screen it was built for, and only letters and digits', () => {
    const pages = [pythonRunnerPage('ab12'), javascriptRunnerPage('ab12'), cppRunnerPage('ab12'), sqlRunnerPage('ab12'), composeWebPage([{ name: 'index.html', content: '<h1>Hi</h1>' }], 'ab12').html];
    for (const html of pages) {
      expect(html).toContain("m.s = 'ab12'");
      expect(html).not.toContain('__BOSH_SESSION__');
    }
    expect(javascriptRunnerPage("x';alert(1);//")).toContain("m.s = 'xalert1'");
  });
});

describe('languages and examples', () => {
  it('offers exactly the things that run, each with files and an example', () => {
    expect(LANGUAGES.map((l) => l.id)).toEqual(['python', 'javascript', 'web', 'c', 'cpp', 'sql']);
    expect(getLanguage('web')?.fileNames).toEqual(['index.html', 'style.css', 'script.js']);
    expect(getLanguage('c')?.fileNames).toEqual(['main.c']);
    expect(getLanguage('cpp')?.engine).toBe('cpp');
    expect(getLanguage('sql')?.engine).toBe('sql');
    expect(getLanguage('sql')?.fileNames).toEqual(['query.sql']);
    expect(getLanguage('c')?.limits).toMatch(/basics/i);
    expect(isLanguageId('java')).toBe(false);
    for (const l of LANGUAGES) {
      expect(examplesFor(l.id).length).toBeGreaterThan(0);
      expect(starterFor(l.id).files.map((f) => f.name)).toEqual(l.fileNames);
    }
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
  });

  it('picks the right highlighter and label for each file', () => {
    expect(grammarFor('python', 'main.py')).toBe('python');
    expect(grammarFor('javascript', 'main.js')).toBe('js');
    expect(grammarFor('web', 'style.css')).toBe('css');
    expect(grammarFor('web', 'script.js')).toBe('js');
    expect(grammarFor('web', 'index.html')).toBe('html');
    expect(grammarFor('c', 'main.c')).toBe('clike');
    expect(grammarFor('cpp', 'main.cpp')).toBe('clike');
    expect(grammarFor('sql', 'query.sql')).toBe('sql');
    expect([fileLabel('index.html'), fileLabel('style.css'), fileLabel('script.js')]).toEqual(['HTML', 'CSS', 'JavaScript']);
  });

  it('knows when a program asks the user a question', () => {
    expect(asksForInput('python', 'name = input("Name? ")')).toBe(true);
    expect(asksForInput('python', 'print("no questions")')).toBe(false);
    expect(asksForInput('python', 'x = my_input(3)')).toBe(false);
    expect(asksForInput('javascript', 'const a = prompt("Name?")')).toBe(true);
    expect(asksForInput('c', 'scanf("%d", &n);')).toBe(true);
    expect(asksForInput('c', 'printf("hi");')).toBe(false);
    expect(asksForInput('cpp', 'cin >> a >> b;')).toBe(true);
    expect(asksForInput('cpp', 'cout << "hi";')).toBe(false);
    expect(asksForInput('sql', 'SELECT 1;')).toBe(false);
    expect(asksForInput('web', 'input()')).toBe(false);
  });

  const python = spawnSync('python3', ['--version']).status === 0;
  (python ? it : it.skip)('every python example runs without an error in real Python, with its own input', () => {
    for (const e of examplesFor('python')) {
      const out = execFileSync('python3', ['-I', '-c', e.files[0].content], { input: `${e.input ?? ''}\n`, encoding: 'utf8' });
      expect({ id: e.id, printed: out.trim().length > 0 }).toEqual({ id: e.id, printed: true });
    }
  });

  const compiler = (bin: string) => spawnSync(bin, ['--version']).status === 0;
  (compiler('gcc') ? it : it.skip)('every C example compiles without warnings and runs in a real C compiler', () => {
    const dir = mkdtempSync(join_(tmpdir(), 'bosh-c-'));
    for (const e of examplesFor('c')) {
      const src = join_(dir, `${e.id}.c`);
      writeFileSync(src, e.files[0].content);
      const build = spawnSync('gcc', ['-Wall', '-Wextra', '-o', join_(dir, e.id), src], { encoding: 'utf8' });
      expect({ id: e.id, status: build.status, stderr: build.stderr }).toEqual({ id: e.id, status: 0, stderr: '' });
      const out = execFileSync(join_(dir, e.id), { input: `${e.input ?? ''}\n`, encoding: 'utf8' });
      expect(out.trim().length).toBeGreaterThan(0);
    }
  });

  (compiler('g++') ? it : it.skip)('every C++ example compiles without warnings and runs in a real C++ compiler', () => {
    const dir = mkdtempSync(join_(tmpdir(), 'bosh-cpp-'));
    for (const e of examplesFor('cpp')) {
      const src = join_(dir, `${e.id}.cpp`);
      writeFileSync(src, e.files[0].content);
      const build = spawnSync('g++', ['-Wall', '-Wextra', '-o', join_(dir, e.id), src], { encoding: 'utf8' });
      expect({ id: e.id, status: build.status, stderr: build.stderr }).toEqual({ id: e.id, status: 0, stderr: '' });
      const out = execFileSync(join_(dir, e.id), { input: `${e.input ?? ''}\n`, encoding: 'utf8' });
      expect(out.trim().length).toBeGreaterThan(0);
    }
  });

  const node = spawnSync('node', ['--version']).status === 0;
  (node ? it : it.skip)('every javascript example runs without an error and prints something', () => {
    for (const e of examplesFor('javascript')) {
      const out = execFileSync('node', ['-e', e.files[0].content], { encoding: 'utf8' });
      expect({ id: e.id, printed: out.trim().length > 0 }).toEqual({ id: e.id, printed: true });
    }
  });
});

describe('highlighter', () => {
  it('always joins back into the exact text, for every grammar and every example', () => {
    for (const e of EXAMPLES) for (const f of e.files) for (const g of ['python', 'js', 'html', 'css', 'clike', 'sql'] as const) expect(join(f.content, g)).toBe(f.content);
    expect(tokenize('', 'python')).toEqual([]);
  });

  it('colours python keywords, calls, strings, numbers and comments', () => {
    const k = kinds('def total(xs):  # sum\n    return sum(xs) + 10\nprint("hi")', 'python');
    expect(k).toEqual(expect.arrayContaining(['keyword:def', 'builtin:total', 'comment:# sum', 'keyword:return', 'builtin:sum', 'operator:+', 'number:10', 'builtin:print', 'string:"hi"']));
  });

  it('keeps a triple-quoted string in one piece and does not end a string at an escaped quote', () => {
    expect(kinds('x = """a\nb"""', 'python')).toContain('string:"""a\nb"""');
    expect(kinds('s = "a # b \\" c"', 'python')).toEqual(['string:"a # b \\" c"']);
  });

  it('reads C and C++: directives, keywords, types, strings and calls', () => {
    const k = kinds('#include <stdio.h>\nint main() {\n    printf("hi %d", 3);\n    return 0;\n}', 'clike');
    expect(k).toEqual(expect.arrayContaining(['keyword:#include', 'string:<stdio.h>', 'keyword:int', 'builtin:main', 'builtin:printf', 'string:"hi %d"', 'number:3', 'keyword:return', 'number:0']));
    expect(kinds('// note\nfor (;;) {}', 'clike')).toEqual(expect.arrayContaining(['comment:// note', 'flow:for']));
  });

  it('reads SQL keywords in any case, strings, numbers and comments', () => {
    const k = kinds("select name, COUNT(*) from t where mark >= 50 -- passed\nOrder By name; 'it''s'", 'sql');
    expect(k).toEqual(expect.arrayContaining(['keyword:select', 'keyword:COUNT', 'keyword:from', 'keyword:where', 'number:50', 'comment:-- passed', 'keyword:Order', 'keyword:By']));
    expect(kinds("INSERT INTO t VALUES ('a')", 'sql')).toEqual(expect.arrayContaining(['keyword:INSERT', 'keyword:INTO', 'keyword:VALUES', "string:'a'"]));
  });

  it('reads html tags and attributes, and css properties', () => {
    expect(kinds('<div class="a">x</div>', 'html')).toEqual(['tag:<div', 'attr:class', 'string:"a"', 'tag:>', 'tag:</div>']);
    expect(kinds('.card { color: #fff; margin: 4px; }', 'css')).toEqual(expect.arrayContaining(['builtin:.card', 'keyword:color', 'number:#fff', 'keyword:margin', 'number:4px']));
  });

  it('never throws on unfinished input', () => {
    for (const o of ['"unterminated', "'''open", '/* open', '<div', '<!-- open', 'a{', '}}}', '#', '$']) for (const g of ['python', 'js', 'html', 'css', 'clike', 'sql'] as const) expect(join(o, g)).toBe(o);
  });
});

describe('what the C and C++ interpreter cannot read', () => {
  const heap = '#include <iostream>\nusing namespace std;\nint main() {\n    int n = 5;\n    int* arr = new int[n];\n    delete[] arr;\n    arr = nullptr;\n    return 0;\n}\n';

  it('names new, delete and nullptr, with the line and what to use instead', () => {
    expect(findUnsupported(heap)).toMatchObject({ line: 5, feature: 'new' });
    expect(findUnsupported(heap)?.message).toMatch(/Declare an array instead/);
    expect(findUnsupported('int main() {\n  int a[3];\n  delete[] a;\n}')).toMatchObject({ line: 3, feature: 'delete' });
    expect(findUnsupported('int* p = nullptr;')).toMatchObject({ feature: 'nullptr' });
    expect(findUnsupported('class A {};')).toMatchObject({ feature: 'class' });
    expect(findUnsupported('std::cout << 1;')).toMatchObject({ feature: 'std::' });
  });

  it('does not trip over those words inside comments, strings or longer names', () => {
    expect(findUnsupported('// make a new array\nint main() { return 0; }')).toBeNull();
    expect(findUnsupported('/* delete this */ int renew = 1; int newest = 2;')).toBeNull();
    expect(findUnsupported('cout << "new and nullptr";')).toBeNull();
    expect(findUnsupported("char c = 'n';\nprintf(\"class\\n\");")).toBeNull();
    expect(stripLiterals('a /* x\ny */ b // c\n"d"')).toBe('a \n b \n ');
  });

  const PROGRAMS: Record<string, { src: string; input?: string }> = {
    user: { src: '#include <iostream>\nusing namespace std;\nint main() {\n    int n = 5;\n    // Allocate\n    int* arr = new int[n];\n    for (int i = 0; i < n; i++) { arr[i] = (i + 1) * 10; }\n    for (int i = 0; i < n; i++) { cout << arr[i] << " "; }\n    cout << endl;\n    delete[] arr;\n    arr = nullptr;\n    return 0;\n}\n' },
    scalar: { src: '#include <iostream>\nusing namespace std;\nint main() {\n    int* p = new int(42);\n    *p = *p + 8;\n    cout << *p << endl;\n    delete p;\n    p = NULL;\n    return 0;\n}\n' },
    cin: { src: '#include <iostream>\nusing namespace std;\nint main() {\n    int n;\n    cin >> n;\n    double* v = new double[n];\n    double s = 0;\n    for (int i = 0; i < n; i++) { cin >> v[i]; s += v[i]; }\n    cout << s / n << endl;\n    delete[] v;\n    return 0;\n}\n', input: '3\n1.5 2.5 3.5\n' },
    reassign: { src: '#include <iostream>\nusing namespace std;\nint main() {\n    int* d = new int[3];\n    for (int i = 0; i < 3; i++) d[i] = i;\n    delete[] d;\n    d = new int[4]();\n    int t = 0;\n    for (int i = 0; i < 4; i++) t += d[i];\n    cout << t << endl;\n    delete[] d;\n    return 0;\n}\n' },
    nullDecl: { src: '#include <iostream>\nusing namespace std;\nint main() {\n    int* p = nullptr;\n    int n = 3;\n    p = new int[n];\n    p[0] = 7; p[1] = 8; p[2] = 9;\n    cout << p[0] + p[1] + p[2] << endl;\n    delete[] p;\n    return 0;\n}\n' },
  };

  it('translates new, delete and nullptr statements, keeping every line where it was', () => {
    const user = prepareCpp(PROGRAMS.user.src);
    expect(user.problem).toBeNull();
    expect(user.code).toContain('int arr__heap1[n]; int* arr = arr__heap1;');
    expect(user.code).not.toMatch(/\bnew\b|\bdelete\b|nullptr/);
    expect(user.code.split('\n').length).toBe(PROGRAMS.user.src.split('\n').length);
    expect(user.notes.join(' ')).toMatch(/simulated/);
    expect(user.notes.join(' ')).toMatch(/set a pointer to null/);
    expect(prepareCpp(PROGRAMS.scalar.src).code).toContain('int p__heap1 = 42; int* p = &p__heap1;');
    expect(prepareCpp(PROGRAMS.reassign.src).code).toContain('int d__heap2[4]; for (int d__heap2__i = 0; d__heap2__i < (4); d__heap2__i++) { d__heap2[d__heap2__i] = 0; } d = d__heap2;');
    expect(prepareCpp(PROGRAMS.nullDecl.src).code).toContain('int* p;');
  });

  it('leaves comments, strings and programs without new alone', () => {
    const plain = '// new int[3]; delete[] x;\nint main() {\n  printf("new int[3]; p = nullptr;");\n  return 0;\n}\n';
    expect(prepareCpp(plain)).toEqual({ code: plain, notes: [], problem: null });
  });

  it('still reports what it cannot translate, with the line', () => {
    const inExpression = 'int main() {\n  int* a;\n  foo(new int[3]);\n  return 0;\n}\n';
    expect(prepareCpp(inExpression).problem).toMatchObject({ line: 3, feature: 'new' });
    const compare = 'int main() {\n  int* p;\n  p = nullptr;\n  if (p == nullptr) { return 1; }\n  return 0;\n}\n';
    expect(prepareCpp(compare).problem).toMatchObject({ line: 4, feature: 'nullptr' });
    expect(prepareCpp('class A {};').problem).toMatchObject({ feature: 'class' });
  });

  const hasGpp = spawnSync('g++', ['--version']).status === 0;
  (hasGpp ? it : it.skip)('a translated program means the same as the original: both build with real g++ and print the same', () => {
    const dir = mkdtempSync(join_(tmpdir(), 'bosh-heap-'));
    for (const [name, p] of Object.entries(PROGRAMS)) {
      const run = (label: string, src: string) => {
        const file = join_(dir, `${name}-${label}.cpp`);
        writeFileSync(file, src);
        const build = spawnSync('g++', ['-std=c++17', '-o', join_(dir, `${name}-${label}`), file], { encoding: 'utf8' });
        // Compilers warn about variable-length arrays (a clang extension); only a failed build matters here.
        expect({ name, label, status: build.status }).toEqual({ name, label, status: 0 });
        return execFileSync(join_(dir, `${name}-${label}`), { input: p.input ?? '', encoding: 'utf8' });
      };
      const original = run('original', p.src);
      const translated = run('translated', prepareCpp(p.src).code);
      expect({ name, out: translated }).toEqual({ name, out: original });
    }
  });

  it('lets every shipped C and C++ example through', () => {
    for (const e of EXAMPLES.filter((x) => x.language === 'c' || x.language === 'cpp')) expect({ id: e.id, problem: findUnsupported(e.files[0].content) }).toEqual({ id: e.id, problem: null });
  });
});

describe('editing rules', () => {
  it('keeps the indent, and adds a level after a colon or a brace', () => {
    expect(autoIndent('def f():', 'def f():\n', 'python')).toEqual({ text: 'def f():\n    ', cursor: 13 });
    expect(autoIndent('    x = 1', '    x = 1\n', 'python')).toEqual({ text: '    x = 1\n    ', cursor: 14 });
    expect(autoIndent('if (a) {', 'if (a) {\n', 'js')).toEqual({ text: 'if (a) {\n    ', cursor: 13 });
    expect(autoIndent('int main() {', 'int main() {\n', 'clike')).toEqual({ text: 'int main() {\n    ', cursor: 17 });
    expect(autoIndent('x = 1', 'x = 1\n', 'python')).toBeNull();
    expect(autoIndent('abc', 'abXc', 'python')).toBeNull();
  });

  it('uses the caret when the same text could come from two places', () => {
    expect(autoIndent('  a\nb', '  a\n\nb', 'python')).toEqual({ text: '  a\n  \nb', cursor: 6 });
    expect(autoIndent('  a\nb', '  a\n\nb', 'python', 4)).toBeNull();
  });

  it('inserts at the caret, replacing a selection', () => {
    expect(insertAt('print', { start: 5, end: 5 }, '()', 1)).toEqual({ text: 'print()', cursor: 6 });
    expect(insertAt('abcdef', { start: 1, end: 4 }, 'X')).toEqual({ text: 'aXef', cursor: 2 });
  });

  it('puts plain quotes and dashes back', () => {
    expect(normalizeTyped('print(“Hi”) ‘a’ – —')).toBe("print(\"Hi\") 'a' - --");
  });

  it('offers a short row of keys that fits the file', () => {
    expect(symbolKeys('python', 'python').map((k) => k.label)).toEqual(expect.arrayContaining(['Tab', '( )', ':', '#']));
    expect(symbolKeys('web', 'html').map((k) => k.label)).toEqual(expect.arrayContaining(['<', '>', '</>']));
    expect(symbolKeys('javascript', 'js').map((k) => k.label)).toEqual(expect.arrayContaining([';', '{ }']));
    expect(symbolKeys('cpp', 'clike').map((k) => k.label)).toEqual(expect.arrayContaining(['<<', '>>', ';', '#']));
    expect(symbolKeys('c', 'clike').map((k) => k.label)).toEqual(expect.arrayContaining(['&', '%', ';']));
    expect(symbolKeys('sql', 'sql').map((k) => k.label)).toEqual(expect.arrayContaining(['( )', "' '", ',', ';', '*']));
  });
});

describe('runner messages and pages', () => {
  it('accepts well-formed messages and rejects the rest', () => {
    expect(parseMessage('{"type":"out","id":3,"text":"hi"}')).toEqual({ type: 'out', id: 3, text: 'hi' });
    expect(parseMessage('{"type":"done","id":1,"ms":12,"error":{"name":"E","message":"m"}}')).toEqual({ type: 'done', id: 1, ms: 12, error: { name: 'E', message: 'm' } });
    expect(parseMessage('{"type":"console","level":"warn","text":"x"}')).toEqual({ type: 'console', level: 'warn', text: 'x' });
    expect(parseMessage('{"type":"out","id":"x","text":"hi"}')).toBeNull();
    expect(parseMessage('{"type":"nope"}')).toBeNull();
    expect(parseMessage('{"type":"out","id":3,"text":"hi","s":"abc9"}')).toEqual({ type: 'out', id: 3, text: 'hi', session: 'abc9' });
    expect(parseMessage('not json')).toBeNull();
  });

  it('reads the student part of a Pyodide traceback', () => {
    const raw = `Traceback (most recent call last):
  File "/lib/python311.zip/_pyodide/_base.py", line 573, in eval_code_async
  File "<exec>", line 4, in <module>
  File "<exec>", line 2, in average
ZeroDivisionError: division by zero`;
    expect(parsePythonError(raw)).toEqual({ name: 'ZeroDivisionError', message: 'division by zero', line: 2 });
    expect(describeError(parsePythonError(raw))).toBe('ZeroDivisionError: division by zero (line 2)');
  });

  it('reads the interpreter\'s C and C++ errors into a line and a plain message', () => {
    expect(parseCppError('3:22 variable y does not exist')).toEqual({ name: 'Error', message: 'variable y does not exist', line: 3 });
    expect(parseCppError('ERROR: Parsing Failure:\nline 3 (column 26): ain() { cout << "x" return 0; }')).toEqual({
      name: 'SyntaxError',
      message: expect.stringMatching(/semicolon/),
      line: 3,
    });
    expect(parseCppError('2:1 cannot find library: string').line).toBe(2);
    expect(parseCppError('').message).toBe('The program stopped.');
  });

  it('reads the table messages of the SQL runner, and keeps only plain cells', () => {
    expect(parseMessage('{"type":"table","id":1,"columns":["a","b"],"rows":[[1,"x"],[null,2.5]],"truncated":false,"total":2}')).toEqual({
      type: 'table',
      id: 1,
      columns: ['a', 'b'],
      rows: [[1, 'x'], [null, 2.5]],
      truncated: false,
      total: 2,
    });
    expect(parseMessage('{"type":"table","id":"x","columns":[],"rows":[]}')).toBeNull();
    expect(parseMessage('{"type":"table","id":1,"columns":["a"],"rows":[[{"o":1}]]}')).toMatchObject({ rows: [['[object Object]']] });
  });

  it('reads SQL errors and has tips for the ones a beginner will hit', () => {
    expect(parseSqlError('Error: near "SELEC": syntax error')).toEqual({ name: 'SQLError', message: 'near "SELEC": syntax error' });
    expect(parseSqlError('')).toEqual({ name: 'SQLError', message: 'The query could not run.' });
    expect(hintFor({ name: 'SQLError', message: 'no such table: students' }, 'sql')).toMatch(/starts with an empty database/);
    expect(hintFor({ name: 'SQLError', message: 'near "FORM": syntax error' }, 'sql')).toMatch(/misspelt/);
    expect(hintFor({ name: 'SQLError', message: 'table t already exists' }, 'sql')).toMatch(/IF NOT EXISTS/);
    expect(hintFor({ name: 'SQLError', message: 'weird' }, 'sql')).toBeNull();
  });

  it('builds the SQL page from one pinned sql.js and runs one statement at a time', () => {
    const page = sqlRunnerPage();
    expect(page).toContain(`sql.js@${SQLJS_VERSION}/dist/sql-wasm.js`);
    expect(page).toContain('iterateStatements');
    expect(page).toContain('window.parent.postMessage');
    expect(page).toContain('sessionStorage');
    expect(SQLJS_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('gives tips for the C and C++ limits a beginner will hit', () => {
    expect(hintFor({ name: 'Error', message: 'cannot find library: vector', line: 2 }, 'cpp')).toMatch(/not available/);
    expect(hintFor({ name: 'Error', message: 'type struct P is not defined' }, 'c')).toMatch(/Structs and classes/);
    expect(hintFor({ name: 'Error', message: 'variable total does not exist' }, 'cpp')).toMatch(/declared/);
    expect(hintFor({ name: 'SyntaxError', message: 'x' }, 'cpp')).toMatch(/semicolon/);
  });

  it('has plain-words tips for common errors and none for unknown ones', () => {
    expect(hintFor({ name: 'NameError', message: "name 'x' is not defined" }, 'python')).toMatch(/spelling/);
    expect(hintFor({ name: 'ReferenceError', message: 'x is not defined' }, 'javascript')).toMatch(/let or const/);
    expect(hintFor({ name: 'WeirdError', message: '' }, 'python')).toBeNull();
    expect(hintFor(undefined, 'python')).toBeNull();
  });

  it('builds sandbox pages that talk to their parent, with storage stand-ins, and pin Pyodide', () => {
    for (const page of [javascriptRunnerPage(), pythonRunnerPage()]) {
      expect(page).toContain('window.parent.postMessage');
      expect(page).toContain('sessionStorage');
    }
    expect(pythonRunnerPage()).toContain('cdn.jsdelivr.net/pyodide/v0.25.1/full/pyodide.js');
    expect(pythonRunnerPage()).toContain("g.set('__name__', '__main__')");
  });

  it('builds the C and C++ page from one interpreter pinned to a commit', () => {
    const page = cppRunnerPage();
    expect(page).toContain(`JSCPP@${JSCPP_COMMIT}/dist/JSCPP.es5.min.js`);
    expect(page).not.toContain('integrity=');
    expect(page).toContain('window.parent.postMessage');
    expect(page).toContain('JSCPP.run(');
    // A fixed commit, not a branch that can change under the app.
    expect(JSCPP_COMMIT).toMatch(/^[0-9a-f]{40}$/);
  });

  it('writes linked css and js into the page, and reports a missing link', () => {
    const files = [
      { name: 'index.html', content: '<html><head><link rel="stylesheet" href="style.css"></head><body><script src="script.js"></script><script src="gone.js"></script></body></html>' },
      { name: 'style.css', content: 'h1{color:red}' },
      { name: 'script.js', content: 'console.log("</script>")' },
    ];
    const { html, warnings } = composeWebPage(files);
    expect(html).toContain('<style>\nh1{color:red}\n</style>');
    expect(html).toContain('console.log("<\\/script>")');
    expect(warnings).toEqual(['gone.js is linked but there is no file with that name.']);
    expect(composeWebPage([]).warnings).toHaveLength(1);
  });

  it('adds one viewport tag only when the page has none', () => {
    const a = composeWebPage([{ name: 'index.html', content: '<html><head></head></html>' }]).html;
    const b = composeWebPage([{ name: 'index.html', content: '<html><head><meta name="viewport" content="x"></head></html>' }]).html;
    expect(a.match(/name="viewport"/g)).toHaveLength(1);
    expect(b.match(/name="viewport"/g)).toHaveLength(1);
  });
});
