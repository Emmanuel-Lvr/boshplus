/**
 * What the Code Playground can really run: everything listed here works. (Java, SQL and the rest are not here because there
 * is no way to run them on a phone.) C and C++ run in a small interpreter for the beginner subset, and say so.
 */

export type LanguageId = 'python' | 'javascript' | 'web' | 'c' | 'cpp' | 'sql';

/** The runtime a language uses: C and C++ share one interpreter. */
export type Engine = 'python' | 'javascript' | 'cpp' | 'sql' | 'web';

/** Which highlighter reads a file. */
export type Grammar = 'python' | 'js' | 'html' | 'css' | 'clike' | 'sql';

export interface LanguageInfo {
  id: LanguageId;
  name: string;
  /** One plain sentence on what it is for. */
  tagline: string;
  /** Short mark drawn in the language's tile. */
  mark: string;
  /** Accent: one of the Study Tools accent names. */
  accent: 'primary' | 'amber' | 'rose' | 'mint' | 'tertiary';
  engine: Engine;
  /** What to know before choosing it, in one plain sentence (shown on the language's screen). */
  limits?: string;
  /** The files a new program of this language starts with (the first is the one opened). */
  fileNames: string[];
}

export const LANGUAGES: readonly LanguageInfo[] = [
  { id: 'python', name: 'Python', tagline: 'Easy to read. A good first language, and the one used in exams.', mark: 'Py', accent: 'primary', engine: 'python', fileNames: ['main.py'] },
  { id: 'javascript', name: 'JavaScript', tagline: 'The language of the web. Runs instantly, even offline.', mark: 'JS', accent: 'amber', engine: 'javascript', fileNames: ['main.js'] },
  { id: 'web', name: 'Web page', tagline: 'HTML, CSS and JavaScript, with a live preview of your page.', mark: '</>', accent: 'rose', engine: 'web', fileNames: ['index.html', 'style.css', 'script.js'] },
  {
    id: 'c',
    name: 'C',
    tagline: 'Close to the machine. Variables, loops, functions and arrays with printf and scanf.',
    mark: 'C',
    accent: 'mint',
    engine: 'cpp',
    fileNames: ['main.c'],
    limits: 'Runs the basics. Structs, files and the rest of the standard library are not available.',
  },
  {
    id: 'cpp',
    name: 'C++',
    tagline: 'The exam favourite. Variables, loops, functions and arrays with cin and cout.',
    mark: 'C++',
    accent: 'tertiary',
    engine: 'cpp',
    fileNames: ['main.cpp'],
    limits: 'Runs the basics. Classes, structs, string and vector are not available yet.',
  },
  {
    id: 'sql',
    name: 'SQL',
    tagline: 'Create tables and ask questions of your data with SELECT.',
    mark: 'SQL',
    accent: 'amber',
    engine: 'sql',
    fileNames: ['query.sql'],
    limits: 'A fresh, empty SQLite database for every run: create your tables and add your rows in the same file.',
  },
];

export const getLanguage = (id: string): LanguageInfo | undefined => LANGUAGES.find((l) => l.id === id);

export const isLanguageId = (id: string | undefined): id is LanguageId => LANGUAGES.some((l) => l.id === id);

/** The highlighter for one file: a web page mixes three. */
export function grammarFor(language: LanguageId, fileName: string): Grammar {
  if (language === 'python') return 'python';
  if (language === 'javascript') return 'js';
  if (language === 'c' || language === 'cpp') return 'clike';
  if (language === 'sql') return 'sql';
  if (/\.css$/i.test(fileName)) return 'css';
  if (/\.js$/i.test(fileName)) return 'js';
  return 'html';
}

/** A short label for a web file: what a beginner calls it. */
export function fileLabel(fileName: string): string {
  if (/\.html?$/i.test(fileName)) return 'HTML';
  if (/\.css$/i.test(fileName)) return 'CSS';
  if (/\.js$/i.test(fileName)) return 'JavaScript';
  return fileName;
}

/** True when the code asks the user to type something (input() in Python, prompt() in JavaScript). */
export function asksForInput(language: LanguageId, code: string): boolean {
  if (language === 'python') return /(^|[^\w.])input\s*\(/.test(code);
  if (language === 'javascript') return /(^|[^\w.])prompt\s*\(/.test(code);
  if (language === 'c') return /\b(scanf|gets|fgets|getchar)\s*\(/.test(code);
  if (language === 'cpp') return /\bcin\s*>>|\bgetline\s*\(|\b(scanf|getchar)\s*\(/.test(code);
  return false;
}
