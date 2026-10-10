import { describe, expect, it } from '@jest/globals';
import { execFileSync, spawnSync } from 'node:child_process';

import { CHALLENGES, getExercise, normalizeOutput, outputMatches } from '@/studytools/code/challenges';
import { autoIndent, findAll, insertAt, symbolKeys } from '@/studytools/code/edit';
import { tokenize } from '@/studytools/code/highlight';
import { canRun, filterLanguages, getLanguage, grammarFor, LANGUAGES } from '@/studytools/code/languages';
import { composeWebPage, describeError, hintFor, javascriptRunnerPage, parseMessage, parsePythonError, pythonRunnerPage } from '@/studytools/code/runner';
import { TEMPLATES, templatesFor } from '@/studytools/code/templates';

const join = (code: string, g: Parameters<typeof tokenize>[1]) => tokenize(code, g).map((t) => t.text).join('');
const kinds = (code: string, g: Parameters<typeof tokenize>[1]) => tokenize(code, g).filter((t) => t.kind !== 'plain').map((t) => `${t.kind}:${t.text}`);

describe('languages', () => {
  it('has unique ids and only python / javascript / web can run', () => {
    expect(new Set(LANGUAGES.map((l) => l.id)).size).toBe(LANGUAGES.length);
    expect(LANGUAGES.filter((l) => l.run).map((l) => l.id).sort()).toEqual(['javascript', 'python', 'web']);
    expect(canRun('cpp')).toBe(false);
    expect(canRun('python')).toBe(true);
  });

  it('searches by name, mark and tagline, and by filter chip', () => {
    expect(filterLanguages('py').map((l) => l.id)).toContain('python');
    expect(filterLanguages('', 'web').map((l) => l.id)).toEqual(expect.arrayContaining(['javascript', 'web']));
    expect(filterLanguages('zzz')).toEqual([]);
    expect(filterLanguages('c++ gcse')).toEqual([]);
  });

  it('picks the grammar per file in a web project', () => {
    expect(grammarFor('web', 'style.css')).toBe('css');
    expect(grammarFor('web', 'script.js')).toBe('js');
    expect(grammarFor('web', 'index.html')).toBe('html');
    expect(grammarFor('python', 'main.py')).toBe('python');
  });
});

describe('templates', () => {
  it('give every language at least one starter, with unique ids and a file for each', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const l of LANGUAGES) expect(templatesFor(l.id).length).toBeGreaterThan(0);
    for (const t of TEMPLATES) {
      expect(t.files.length).toBeGreaterThan(0);
      expect(getLanguage(t.language)).toBeDefined();
    }
  });
});

describe('highlighter', () => {
  it('always joins back into the exact text, for every grammar and every template', () => {
    for (const t of TEMPLATES) {
      for (const f of t.files) {
        for (const g of ['python', 'js', 'clike', 'html', 'css', 'sql', 'bash'] as const) expect(join(f.content, g)).toBe(f.content);
      }
    }
    expect(join('', 'python')).toBe('');
    expect(tokenize('', 'python')).toEqual([]);
  });

  it('colours python keywords, calls, strings, numbers and comments', () => {
    const k = kinds('def total(xs):  # sum\n    return sum(xs) + 10\nprint("hi")', 'python');
    expect(k).toEqual(expect.arrayContaining(['keyword:def', 'builtin:total', 'comment:# sum', 'keyword:return', 'builtin:sum', 'operator:+', 'number:10', 'builtin:print', 'string:"hi"']));
  });

  it('keeps a triple-quoted string and a block comment in one piece across lines', () => {
    expect(kinds('x = """a\nb"""', 'python')).toContain('string:"""a\nb"""');
    expect(kinds('/* a\nb */ int x;', 'clike')).toContain('comment:/* a\nb */');
  });

  it('does not treat # inside a python string as a comment, nor stop on an escaped quote', () => {
    expect(kinds('s = "a # b \\" c"', 'python')).toEqual(['string:"a # b \\" c"']);
  });

  it('reads c-like directives, html tags and attributes, and css properties', () => {
    expect(kinds('#include <iostream>\nint main() {}', 'clike')).toEqual(expect.arrayContaining(['keyword:#include', 'string:<iostream>', 'keyword:int', 'builtin:main']));
    expect(kinds('<div class="a">x</div>', 'html')).toEqual(['tag:<div', 'attr:class', 'string:"a"', 'tag:>', 'tag:</div>']);
    expect(kinds('.card { color: #fff; margin: 4px; }', 'css')).toEqual(expect.arrayContaining(['builtin:.card', 'keyword:color', 'number:#fff', 'keyword:margin', 'number:4px']));
  });

  it('never hangs or throws on odd input', () => {
    const odd = ['"unterminated', "'''open", '/* open', '<div', '<!-- open', 'a{', '}}}', '\u0000 ', '#', '$'];
    for (const o of odd) for (const g of ['python', 'js', 'clike', 'html', 'css', 'sql', 'bash'] as const) expect(join(o, g)).toBe(o);
  });
});

describe('editing rules', () => {
  it('keeps the indent and adds a level after a colon or brace', () => {
    expect(autoIndent('def f():', 'def f():\n', 'python')).toEqual({ text: 'def f():\n    ', cursor: 13 });
    expect(autoIndent('    x = 1', '    x = 1\n', 'python')).toEqual({ text: '    x = 1\n    ', cursor: 14 });
    expect(autoIndent('if (a) {', 'if (a) {\n', 'js')).toEqual({ text: 'if (a) {\n    ', cursor: 13 });
    expect(autoIndent('x = 1', 'x = 1\n', 'python')).toBeNull();
  });

  it('indents only when one newline was typed in the middle of the text', () => {
    // The same text can come from the end of "  a" or the start of "b": the caret decides, and without it the first place wins.
    expect(autoIndent('  a\nb', '  a\n\nb', 'python')).toEqual({ text: '  a\n  \nb', cursor: 6 });
    expect(autoIndent('  a\nb', '  a\n\nb', 'python', 3)).toEqual({ text: '  a\n  \nb', cursor: 6 });
    expect(autoIndent('  a\nb', '  a\n\nb', 'python', 4)).toBeNull();
    expect(autoIndent('abc', 'abXc', 'python')).toBeNull();
    expect(autoIndent('abc', 'abcdef', 'python')).toBeNull();
  });

  it('inserts at the caret, replacing a selection, with the caret stepped back inside brackets', () => {
    expect(insertAt('print', { start: 5, end: 5 }, '()', 1)).toEqual({ text: 'print()', cursor: 6 });
    expect(insertAt('abcdef', { start: 1, end: 4 }, 'X')).toEqual({ text: 'aXef', cursor: 2 });
    expect(insertAt('ab', { start: 99, end: 99 }, 'Z')).toEqual({ text: 'abZ', cursor: 3 });
  });

  it('finds every match ignoring case, and offers keys per language', () => {
    expect(findAll('Print print PRINT', 'print')).toEqual([0, 6, 12]);
    expect(findAll('abc', '')).toEqual([]);
    expect(symbolKeys('python', 'python').some((k) => k.label === ';')).toBe(false);
    expect(symbolKeys('web', 'html').some((k) => k.label === '</>')).toBe(true);
  });
});

describe('runner messages and pages', () => {
  it('accepts well-formed messages and rejects the rest', () => {
    expect(parseMessage('{"type":"out","id":3,"text":"hi"}')).toEqual({ type: 'out', id: 3, text: 'hi' });
    expect(parseMessage('{"type":"done","id":1,"ms":12,"error":{"name":"E","message":"m"}}')).toEqual({ type: 'done', id: 1, ms: 12, error: { name: 'E', message: 'm' } });
    expect(parseMessage('{"type":"checks","results":[true,false,"yes"]}')).toEqual({ type: 'checks', results: [true, false, false] });
    expect(parseMessage('{"type":"out","id":"x","text":"hi"}')).toBeNull();
    expect(parseMessage('{"type":"nope"}')).toBeNull();
    expect(parseMessage('not json')).toBeNull();
    expect(parseMessage('[1]')).toBeNull();
  });

  it('reads the student part of a Pyodide traceback', () => {
    const raw = `Traceback (most recent call last):
  File "/lib/python311.zip/_pyodide/_base.py", line 573, in eval_code_async
    await CodeRunner(
  File "<exec>", line 4, in <module>
  File "<exec>", line 2, in average
ZeroDivisionError: division by zero`;
    expect(parsePythonError(raw)).toEqual({ name: 'ZeroDivisionError', message: 'division by zero', line: 2 });
    expect(describeError(parsePythonError(raw))).toBe('ZeroDivisionError: division by zero (line 2)');
    expect(parsePythonError('  File "<exec>", line 1\n    print("a\n          ^\nSyntaxError: unterminated string literal (detected at line 1)').line).toBe(1);
  });

  it('has a hint for common errors and none for unknown ones', () => {
    expect(hintFor({ name: 'NameError', message: "name 'x' is not defined" }, 'python')).toMatch(/spelling/);
    expect(hintFor({ name: 'ReferenceError', message: 'x is not defined' }, 'javascript')).toMatch(/let or const/);
    expect(hintFor({ name: 'WeirdError', message: '' }, 'python')).toBeNull();
    expect(hintFor(undefined, 'python')).toBeNull();
  });

  it('builds runner pages that are valid text and point at the pinned Pyodide', () => {
    expect(javascriptRunnerPage()).toContain('window.__run');
    const py = pythonRunnerPage();
    expect(py).toContain('cdn.jsdelivr.net/pyodide/v0.25.1/full/pyodide.js');
    expect(py).toContain("g.set('__name__', '__main__')");
  });

  it('writes linked css and js into the page, adds the bootstrap once, and reports missing links', () => {
    const files = [
      { name: 'index.html', content: '<html><head><link rel="stylesheet" href="style.css"></head><body><script src="script.js"></script><script src="gone.js"></script></body></html>' },
      { name: 'style.css', content: 'h1{color:red}' },
      { name: 'script.js', content: 'console.log("</script>")' },
    ];
    const { html, warnings } = composeWebPage(files, ['1 === 1']);
    expect(html).toContain('<style>\nh1{color:red}\n</style>');
    expect(html).toContain('console.log("<\\/script>")');
    expect(html).toContain('"1 === 1"');
    expect(html.match(/ReactNativeWebView/g)?.length).toBeGreaterThan(0);
    expect(warnings).toEqual(['gone.js is linked but there is no file with that name.']);
    expect(composeWebPage([]).warnings).toHaveLength(1);
  });

  it('puts a viewport tag in only when the page has none', () => {
    const a = composeWebPage([{ name: 'index.html', content: '<html><head></head></html>' }]).html;
    const b = composeWebPage([{ name: 'index.html', content: '<html><head><meta name="viewport" content="x"></head></html>' }]).html;
    expect(a.match(/name="viewport"/g)).toHaveLength(1);
    expect(b.match(/name="viewport"/g)).toHaveLength(1);
  });
});

describe('challenges', () => {
  it('have unique ids, tests on every exercise, and a solution file for each starter file', () => {
    const ids = CHALLENGES.flatMap((c) => c.exercises.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CHALLENGES) {
      for (const e of c.exercises) {
        expect((e.tests?.length ?? 0) + (e.checks?.length ?? 0)).toBeGreaterThan(0);
        expect(e.solution.map((f) => f.name)).toEqual(e.starter.map((f) => f.name));
        expect(getExercise(e.id)?.challenge.id).toBe(c.id);
      }
    }
  });

  it('compares output ignoring trailing spaces and final blank lines only', () => {
    expect(outputMatches('1 \n2\n\n', '1\n2')).toBe(true);
    expect(outputMatches('1\n 2', '1\n2')).toBe(false);
    expect(normalizeOutput('a\r\nb  \r\n')).toBe('a\nb');
  });

  const python = spawnSync('python3', ['--version']).status === 0;
  (python ? it : it.skip)('every python solution passes its own tests when run in real Python', () => {
    for (const c of CHALLENGES.filter((x) => x.language === 'python')) {
      for (const e of c.exercises) {
        for (const t of e.tests ?? []) {
          const out = execFileSync('python3', ['-I', '-c', e.solution[0].content], { input: `${t.stdin ?? ''}\n`, encoding: 'utf8' });
          expect({ id: e.id, test: t.name, ok: outputMatches(out, t.expect) }).toEqual({ id: e.id, test: t.name, ok: true });
        }
      }
    }
  });

  (python ? it : it.skip)('every starter fails at least one of its own tests (so a student cannot pass by doing nothing)', () => {
    for (const c of CHALLENGES.filter((x) => x.language === 'python')) {
      for (const e of c.exercises) {
        const passes = (e.tests ?? []).map((t) => {
          const r = spawnSync('python3', ['-I', '-c', e.starter[0].content], { input: `${t.stdin ?? ''}\n`, encoding: 'utf8' });
          return r.status === 0 && outputMatches(r.stdout, t.expect);
        });
        expect({ id: e.id, allPass: passes.every(Boolean) }).toEqual({ id: e.id, allPass: false });
      }
    }
  });
});
