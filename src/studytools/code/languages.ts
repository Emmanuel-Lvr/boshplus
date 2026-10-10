/**
 * The Code Playground's languages, as data. What each one can really do is stated here once: only `run` languages execute
 * code on the phone, every other one is an editor with highlighting (the design's "Syntax Only" badge, for more languages).
 */

export type LanguageId = 'python' | 'javascript' | 'cpp' | 'java' | 'web' | 'sql' | 'csharp' | 'rust-go' | 'bash';

/** How a language runs: in the Pyodide runtime, in the phone's JavaScript engine, as a web page, or not at all. */
export type RunMode = 'python' | 'javascript' | 'web' | null;

/** Which highlighter reads the text. */
export type Grammar = 'python' | 'js' | 'clike' | 'html' | 'css' | 'sql' | 'bash';

export type LanguageFilter = 'all' | 'popular' | 'general' | 'web';

export interface LanguageInfo {
  id: LanguageId;
  name: string;
  tagline: string;
  /** The version badge on the card. */
  badge: string;
  blurb: string;
  /** Runtime line at the foot of the card. */
  runtime: string;
  /** Short mark drawn in the card's tile. */
  mark: string;
  grammar: Grammar;
  /** File name a new blank project starts with. */
  fileName: string;
  run: RunMode;
  /** Used by the filter chips. */
  filters: Exclude<LanguageFilter, 'all'>[];
  /** Part of the Cameroon GCE / Cambridge syllabus lists (shown as a tag). */
  gce: boolean;
  /** Accent: one of the Study Tools accent names. */
  accent: 'primary' | 'secondary' | 'tertiary' | 'mint' | 'rose' | 'amber';
}

export const LANGUAGES: readonly LanguageInfo[] = [
  {
    id: 'python',
    name: 'Python 3.11',
    tagline: 'General purpose & A-Level CS paper 2',
    badge: 'Ready',
    blurb: 'Fast, readable syntax ideal for exam algorithms, pseudo-code translation, and automated checks.',
    runtime: 'CPython 3.11 (in-app)',
    mark: 'Py',
    grammar: 'python',
    fileName: 'main.py',
    run: 'python',
    filters: ['popular', 'general'],
    gce: true,
    accent: 'primary',
  },
  {
    id: 'javascript',
    name: 'JavaScript (ES2023)',
    tagline: 'Web frontend & scripts',
    badge: 'Runs offline',
    blurb: 'Interactive logic with a real console: loops, functions, arrays and string work run instantly on your phone.',
    runtime: 'Phone JavaScript engine',
    mark: 'JS',
    grammar: 'js',
    fileName: 'main.js',
    run: 'javascript',
    filters: ['popular', 'web', 'general'],
    gce: false,
    accent: 'amber',
  },
  {
    id: 'web',
    name: 'HTML5 & CSS3',
    tagline: 'Visual webpage structure and styling',
    badge: 'Live preview',
    blurb: 'Write HTML, CSS and JavaScript together and see the page render right next to your editor.',
    runtime: 'In-app web preview',
    mark: '</>',
    grammar: 'html',
    fileName: 'index.html',
    run: 'web',
    filters: ['popular', 'web'],
    gce: true,
    accent: 'rose',
  },
  {
    id: 'cpp',
    name: 'C++ 20',
    tagline: 'Standard GCE & Cambridge curriculum',
    badge: 'Editor only',
    blurb: 'Write and practise C++ with highlighting and templates. Running C++ needs a compiler service, which is not built yet.',
    runtime: 'Highlighting only',
    mark: 'C++',
    grammar: 'clike',
    fileName: 'main.cpp',
    run: null,
    filters: ['popular', 'general'],
    gce: true,
    accent: 'secondary',
  },
  {
    id: 'java',
    name: 'Java 21',
    tagline: 'OOP concepts, classes & AP exams',
    badge: 'Editor only',
    blurb: 'Object-oriented practice with highlighting and templates. Running Java needs a compiler service, which is not built yet.',
    runtime: 'Highlighting only',
    mark: 'Java',
    grammar: 'clike',
    fileName: 'Main.java',
    run: null,
    filters: ['general'],
    gce: false,
    accent: 'rose',
  },
  {
    id: 'sql',
    name: 'SQL (SQLite)',
    tagline: 'Relational queries & tables',
    badge: 'Editor only',
    blurb: 'SELECT, JOIN and schema practice with highlighting. Running queries is not built yet.',
    runtime: 'Highlighting only',
    mark: 'SQL',
    grammar: 'sql',
    fileName: 'query.sql',
    run: null,
    filters: ['general'],
    gce: true,
    accent: 'tertiary',
  },
  {
    id: 'csharp',
    name: 'C# (.NET 8)',
    tagline: 'Modern typed object-oriented development',
    badge: 'Editor only',
    blurb: 'Classes, LINQ and typed code with highlighting. Running C# is not built yet.',
    runtime: 'Highlighting only',
    mark: 'C#',
    grammar: 'clike',
    fileName: 'Program.cs',
    run: null,
    filters: ['general'],
    gce: false,
    accent: 'tertiary',
  },
  {
    id: 'rust-go',
    name: 'Rust & Go',
    tagline: 'Modern systems programming',
    badge: 'Editor only',
    blurb: 'Memory safety and concurrency practice with highlighting. Running them is not built yet.',
    runtime: 'Highlighting only',
    mark: 'Rs',
    grammar: 'clike',
    fileName: 'main.rs',
    run: null,
    filters: ['general'],
    gce: false,
    accent: 'amber',
  },
  {
    id: 'bash',
    name: 'Bash / Shell',
    tagline: 'Command line & scripts',
    badge: 'Editor only',
    blurb: 'Terminal scripting practice with highlighting. Running shell scripts is not possible on a phone.',
    runtime: 'Highlighting only',
    mark: '$_',
    grammar: 'bash',
    fileName: 'script.sh',
    run: null,
    filters: ['general'],
    gce: false,
    accent: 'mint',
  },
];

export const LANGUAGE_FILTERS: { id: LanguageFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'general', label: 'General Purpose' },
  { id: 'web', label: 'Web' },
];

export const getLanguage = (id: string): LanguageInfo | undefined => LANGUAGES.find((l) => l.id === id);

export const isLanguageId = (id: string | undefined): id is LanguageId => LANGUAGES.some((l) => l.id === id);

/** Languages matching a search (name, tagline, mark, id) and a filter chip. */
export function filterLanguages(query: string, filter: LanguageFilter = 'all'): LanguageInfo[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return LANGUAGES.filter((l) => {
    if (filter !== 'all' && !l.filters.includes(filter)) return false;
    if (terms.length === 0) return true;
    const text = [l.name, l.tagline, l.mark, l.id, l.fileName].join(' ').toLowerCase();
    return terms.every((t) => text.includes(t));
  });
}

/** What can be said of a language's ability to run, for the screens that offer a Run button. */
export const canRun = (language: LanguageId): boolean => (getLanguage(language)?.run ?? null) !== null;

/** The grammar for one file of a project: a web project mixes three. */
export function grammarFor(language: LanguageId, fileName: string): Grammar {
  if (language === 'web') {
    if (/\.css$/i.test(fileName)) return 'css';
    if (/\.js$/i.test(fileName)) return 'js';
    return 'html';
  }
  return getLanguage(language)?.grammar ?? 'bash';
}
