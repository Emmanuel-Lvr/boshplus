import type { CodeFile, Example } from './examples';
import type { LanguageId } from './languages';
import { sortedPrograms, useCodeStore } from './store';

/** What an empty page holds: nothing, or the few lines a language cannot do without. */
const EMPTY: Record<LanguageId, CodeFile[]> = {
  python: [{ name: 'main.py', content: '' }],
  javascript: [{ name: 'main.js', content: '' }],
  web: [
    { name: 'index.html', content: '<!DOCTYPE html>\n<html>\n<head>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n\n  <script src="script.js"></script>\n</body>\n</html>\n' },
    { name: 'style.css', content: '' },
    { name: 'script.js', content: '' },
  ],
  c: [{ name: 'main.c', content: '#include <stdio.h>\n\nint main() {\n    \n    return 0;\n}\n' }],
  cpp: [{ name: 'main.cpp', content: '#include <iostream>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n' }],
  sql: [{ name: 'query.sql', content: '' }],
};

/** What a language's (first) file is called. */
export const mainFile = (language: LanguageId): string => EMPTY[language][0].name;

export const emptyPage = (language: LanguageId, name: string): Pick<Example, 'language' | 'title' | 'files' | 'input'> => ({ language, title: name, files: EMPTY[language], input: '' });

/**
 * The program for a fresh start. The same page opened again and never edited is the same program, so it is carried on with
 * instead of adding a copy. Null when the phone already holds as many programs as it can.
 */
export function programFrom(page: Pick<Example, 'language' | 'title' | 'files' | 'input'>): string | null {
  const store = useCodeStore.getState();
  const untouched = sortedPrograms(store.programs).find(
    (p) => p.language === page.language && p.name.startsWith(page.title) && p.input === (page.input ?? '') && p.files.length === page.files.length && p.files.every((f, i) => f.name === page.files[i].name && f.content === page.files[i].content),
  );
  return untouched?.id ?? store.create({ language: page.language, name: page.title, files: page.files, input: page.input });
}
