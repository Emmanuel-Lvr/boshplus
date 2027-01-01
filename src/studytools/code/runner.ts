import type { Language } from '@/store/settings';

import type { CodeFile } from './examples';

/**
 * How code runs on the phone. A program runs inside a sandboxed frame in a hidden web view (no access to the app): JavaScript runs in
 * the phone's own engine, Python in Pyodide (CPython compiled to WebAssembly). The pages below are plain strings so the
 * message protocol and the page builder can be tested without a phone.
 */

/** The Pyodide release used. CPython 3.11, and every file it needs is cached for a year by the CDN. */
export const PYODIDE_VERSION = '0.25.1';
export const PYODIDE_BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
/** What the first Python run downloads, in megabytes (measured from the release's files). */
export const PYTHON_DOWNLOAD_MB = 12;

/**
 * The C / C++ interpreter (JSCPP, MIT licence, about 600 KB), pinned to one commit of its repository (a commit's files never
 * change). It is not checked with a subresource-integrity hash: that attribute is left off on purpose (see the C++ page).
 */
export const JSCPP_COMMIT = '76e3534f04abf9c2547aa73ddca275e8935bed38';
export const JSCPP_URL = `https://cdn.jsdelivr.net/gh/felixhao28/JSCPP@${JSCPP_COMMIT}/dist/JSCPP.es5.min.js`;

/**
 * SQLite compiled to WebAssembly (sql.js, MIT licence): about 50 KB of script and 650 KB of engine, from a pinned version, kept
 * by the browser's cache after the first download.
 */
export const SQLJS_VERSION = '1.10.3';
export const SQLJS_BASE = `https://cdn.jsdelivr.net/npm/sql.js@${SQLJS_VERSION}/dist/`;

/**
 * The files each runtime is made of. The app keeps its own copy of them on the phone (see runtimeCache.ts) and hands them to
 * the page, so a student who has run a language once can run it again with no network at all.
 */
export const PACK_FILES = {
  python: ['pyodide.asm.js', 'pyodide.js', 'pyodide-lock.json', 'python_stdlib.zip', 'pyodide.asm.wasm'],
  cpp: ['JSCPP.es5.min.js'],
  sql: ['sql-wasm.js', 'sql-wasm.wasm'],
} as const;

export type PackEngine = keyof typeof PACK_FILES;
export const SQL_TIMEOUT_MS = 8000;
/** Rows shown for one result table. */
export const MAX_TABLE_ROWS = 100;

export const JS_TIMEOUT_MS = 8000;
export const CPP_TIMEOUT_MS = 8000;
export const PYTHON_TIMEOUT_MS = 15000;
export const WEB_LOAD_TIMEOUT_MS = 8000;
export const MAX_OUTPUT_LINES = 500;

export interface RunError {
  name: string;
  message: string;
  /** Line in the student's code, when the error says so (Python). */
  line?: number;
}

export interface OutputLine {
  stream: 'out' | 'err';
  text: string;
}

/** One table of rows a SQL statement returned. */
export interface TableResult {
  columns: string[];
  rows: (string | number | null)[][];
  /** The statement returned more rows than are kept. */
  truncated: boolean;
  total: number;
}

export interface RunResult {
  ok: boolean;
  lines: OutputLine[];
  tables?: TableResult[];
  error?: RunError;
  ms: number;
  timedOut?: boolean;
  /** Output was cut at `MAX_OUTPUT_LINES`. */
  truncated?: boolean;
}

/** Every message a runner page can send to the app. */
export type RunnerMessage =
  | { type: 'ready'; version?: string }
  | { type: 'status'; text: string }
  | { type: 'fatal'; message: string }
  | { type: 'out'; id: number; text: string }
  | { type: 'err'; id: number; text: string }
  | { type: 'done'; id: number; ms: number; error?: { name: string; message: string } }
  | { type: 'table'; id: number; columns: string[]; rows: (string | number | null)[][]; truncated: boolean; total: number }
  | { type: 'console'; level: 'log' | 'info' | 'warn' | 'error'; text: string }
  | { type: 'loaded'; ms: number }
  | { type: 'pageerror'; message: string; line?: number };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

/** A message with the session of the screen whose page sent it (`''` when the page was not stamped). */
export type ParsedMessage = RunnerMessage & { session?: string };

/** Reads one message from a page, or null when it is not one of ours (a page can send anything). */
export function parseMessage(raw: string): ParsedMessage | null {
  const message = parseBody(raw);
  if (!message) return null;
  let session: string | undefined;
  try {
    const o = JSON.parse(raw) as { s?: unknown };
    if (typeof o.s === 'string') session = o.s;
  } catch {
    session = undefined;
  }
  return session === undefined ? message : { ...message, session };
}

function parseBody(raw: string): RunnerMessage | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const o = m as Record<string, unknown>;
  switch (o.type) {
    case 'ready':
      return { type: 'ready', version: isStr(o.version) ? o.version : undefined };
    case 'status':
      return isStr(o.text) ? { type: 'status', text: o.text } : null;
    case 'fatal':
      return { type: 'fatal', message: isStr(o.message) ? o.message : 'The runtime could not start.' };
    case 'out':
    case 'err':
      return isNum(o.id) && isStr(o.text) ? { type: o.type, id: o.id, text: o.text } : null;
    case 'done': {
      if (!isNum(o.id)) return null;
      const e = o.error as Record<string, unknown> | undefined;
      const error = e && isStr(e.message) ? { name: isStr(e.name) ? e.name : 'Error', message: e.message } : undefined;
      return { type: 'done', id: o.id, ms: isNum(o.ms) ? o.ms : 0, error };
    }
    case 'table': {
      if (!isNum(o.id) || !Array.isArray(o.columns) || !Array.isArray(o.rows)) return null;
      const cell = (v: unknown): string | number | null => (v === null || v === undefined ? null : typeof v === 'number' ? v : String(v));
      return {
        type: 'table',
        id: o.id,
        columns: o.columns.map((c) => String(c)),
        rows: o.rows.map((r) => (Array.isArray(r) ? r.map(cell) : [])),
        truncated: o.truncated === true,
        total: isNum(o.total) ? o.total : o.rows.length,
      };
    }
    case 'console':
      return isStr(o.text) && (o.level === 'log' || o.level === 'info' || o.level === 'warn' || o.level === 'error') ? { type: 'console', level: o.level, text: o.text } : null;
    case 'loaded':
      return { type: 'loaded', ms: isNum(o.ms) ? o.ms : 0 };
    case 'pageerror':
      return isStr(o.message) ? { type: 'pageerror', message: o.message, line: isNum(o.line) ? o.line : undefined } : null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ Python errors */

/**
 * Pyodide's error text is a whole traceback including its own frames. Keeps what the student wrote (from `File "<exec>"`) and
 * reads the error type, message and line from it.
 */
export function parsePythonError(raw: string): RunError {
  const text = raw.replace(/\r\n/g, '\n').trim();
  const at = text.indexOf('File "<exec>"');
  const trace = at === -1 ? text : text.slice(at);
  const lines = trace.split('\n').filter((l) => l.trim() !== '');
  const last = lines[lines.length - 1] ?? text;
  const m = /^([A-Za-z_][\w.]*(?:Error|Exception|Exit|Interrupt|Warning)?):\s*(.*)$/.exec(last);
  const lineMatches = [...trace.matchAll(/File "<exec>", line (\d+)/g)];
  const line = lineMatches.length > 0 ? Number(lineMatches[lineMatches.length - 1][1]) : undefined;
  return { name: m ? m[1] : 'Error', message: m ? m[2] : last, line };
}

/**
 * The interpreter's messages look like "3:22 variable y does not exist" or "ERROR: Parsing Failure: line 3 (column 26): ...".
 * Reads the line out and gives the rest as the message.
 */
export function parseCppError(raw: string): RunError {
  const text = raw.replace(/\r\n/g, '\n').trim();
  const parsing = /Parsing Failure[\s\S]*?line (\d+)(?: \(column (\d+)\))?/i.exec(text);
  if (parsing) return { name: 'SyntaxError', message: 'The code could not be read. Look for a missing semicolon, bracket or quote.', line: Number(parsing[1]) };
  const located = /^(\d+):(\d+)\s+([\s\S]*)$/.exec(text.split('\n')[0]);
  if (located) return { name: 'Error', message: located[3].trim(), line: Number(located[1]) };
  return { name: 'Error', message: text.split('\n')[0] || 'The program stopped.' };
}

/** sql.js reports "near \"SELEC\": syntax error" or "no such table: students" with no line; the message is kept as it is. */
export function parseSqlError(raw: string): RunError {
  const text = raw.replace(/^Error:\s*/i, '').split('\n')[0].trim();
  return { name: 'SQLError', message: text || 'The query could not run.' };
}

/** What a runner reports as an error, in the student's terms. */
export function describeError(error: RunError): string {
  return `${error.name}: ${error.message}${error.line ? ` (line ${error.line})` : ''}`;
}

/**
 * A hint for a common mistake, written once here and shown without any network call. It is a lookup, not a tutor: the
 * message says what the error means in plain words, and the Ask Ollie button hands the full text to the real tutor.
 */
export function hintFor(error: RunError | undefined, language: 'python' | 'javascript' | 'c' | 'cpp' | 'sql', lang: Language = 'en'): string | null {
  const say = (en: string, fr: string): string => (lang === 'fr' ? fr : en);
  if (!error) return null;
  if (language === 'sql') {
    const m = error.message;
    if (/syntax error/i.test(m)) return say('SQLite could not read that. Look at the word it names: a keyword may be misspelt, or a comma, bracket or quote is missing near it.', 'SQLite n’a pas pu lire cela. Regarde le mot qu’il cite : un mot-clé est peut-être mal écrit, ou il manque une virgule, une parenthèse ou une apostrophe tout près.');
    if (/no such table/i.test(m)) return say('That table does not exist yet in this run. Each run starts with an empty database, so CREATE TABLE and INSERT your rows above the SELECT.', 'Cette table n’existe pas encore dans cet essai. Chaque essai commence avec une base vide : mets CREATE TABLE et tes INSERT au-dessus du SELECT.');
    if (/no such column/i.test(m)) return say('That column is not in the table. Check its spelling against the CREATE TABLE.', 'Cette colonne n’est pas dans la table. Compare son nom avec celui du CREATE TABLE.');
    if (/already exists/i.test(m)) return say('That table is created twice. Remove one CREATE TABLE, or use CREATE TABLE IF NOT EXISTS.', 'Cette table est créée deux fois. Enlève un CREATE TABLE, ou écris CREATE TABLE IF NOT EXISTS.');
    if (/UNIQUE constraint|PRIMARY KEY/i.test(m)) return say('Two rows have the same value in a column that must be unique, such as the id.', 'Deux lignes ont la même valeur dans une colonne qui doit être unique, comme id.');
    if (/NOT NULL constraint/i.test(m)) return say('A column that must have a value was left empty in an INSERT.', 'Une colonne obligatoire est restée vide dans un INSERT.');
    if (/values for \d+ columns|has \d+ columns/i.test(m)) return say('The number of values in the INSERT does not match the number of columns.', 'Le nombre de valeurs de l’INSERT ne correspond pas au nombre de colonnes.');
    return null;
  }
  if (language === 'c' || language === 'cpp') {
    const m = error.message;
    if (error.name === 'SyntaxError') return say('The code could not be read. Look at the line shown and the one above it for a missing semicolon ; or a bracket or quote that is not closed.', 'Le code n’a pas pu être lu. Regarde la ligne indiquée et celle du dessus : il manque peut-être un point-virgule ; ou une parenthèse ou un guillemet n’est pas fermé.');
    if (/cannot find library/i.test(m)) return say('That header is not available here. You can use stdio.h, stdlib.h, string.h, math.h, ctype.h, time.h, and iostream, cmath and cstdio for C++.', 'Cet en-tête n’est pas disponible ici. Tu peux utiliser stdio.h, stdlib.h, string.h, math.h, ctype.h, time.h, et iostream, cmath et cstdio pour C++.');
    if (/struct .* is not defined|type .* is not defined/i.test(m)) return say('Structs and classes are not available yet in this playground. Try the same idea with plain variables and arrays.', 'Les structs et les classes ne sont pas encore disponibles ici. Essaie la même idée avec des variables et des tableaux.');
    if (/variable .* does not exist/i.test(m)) return say('You used a name that has not been declared. Check the spelling, and declare it before using it, for example: int total = 0;', 'Tu as utilisé un nom qui n’a pas été déclaré. Vérifie son orthographe, et déclare-le avant de l’utiliser, par exemple : int total = 0;');
    if (/function .* does not exist|no .* function|not defined/i.test(m)) return say('That function was not found. Check its spelling, and that it is written above main() or declared before it.', 'Cette fonction est introuvable. Vérifie son orthographe, et qu’elle est écrite au-dessus de main() ou déclarée avant.');
    return null;
  }
  const n = error.name;
  const m = error.message;
  if (language === 'python') {
    if (n === 'SyntaxError') return say('Python could not read this line. Check for a missing colon, bracket or quote on the line shown and the one above it.', 'Python n’a pas pu lire cette ligne. Cherche un deux-points, une parenthèse ou un guillemet oublié sur cette ligne et sur celle du dessus.');
    if (n === 'IndentationError' || n === 'TabError') return say('Indentation matters in Python. Lines inside an if, for or def must be indented by the same amount.', 'Le décalage compte en Python. Les lignes à l’intérieur d’un if, d’un for ou d’un def doivent être décalées du même nombre d’espaces.');
    if (n === 'NameError') return say('You used a name Python has not seen. Check the spelling, and that you created the variable before using it.', 'Tu as utilisé un nom que Python ne connaît pas. Vérifie son orthographe, et que tu as créé la variable avant de l’utiliser.');
    if (n === 'ZeroDivisionError') return say('You divided by zero. Check the value of the divisor first, for example with an if.', 'Tu as divisé par zéro. Vérifie d’abord la valeur du diviseur, par exemple avec un if.');
    if (n === 'TypeError') return say('Two values of different types were mixed. input() gives text, so wrap it in int() or float() before doing sums.', 'Deux valeurs de types différents ont été mélangées. input() donne du texte : mets-le dans int() ou float() avant de calculer.');
    if (n === 'ValueError') return say('A value was the right type but not acceptable, for example int("abc"). Check what was typed in.', 'La valeur est du bon type mais ne convient pas, par exemple int("abc"). Vérifie ce qui a été tapé.');
    if (n === 'IndexError') return say('You asked for a position past the end of the list. Remember the first item is index 0 and the last is len(list) - 1.', 'Tu as demandé une position après la fin de la liste. Le premier élément est à la position 0 et le dernier à len(liste) - 1.');
    if (n === 'KeyError') return say('That key is not in the dictionary. Check the spelling of the key.', 'Cette clé n’est pas dans le dictionnaire. Vérifie son orthographe.');
    if (n === 'EOFError') return say('The program asked a question and found no answer. Add one answer on each line under your code.', 'Le programme a posé une question sans réponse. Ajoute une réponse par ligne sous le code.');
    if (n === 'AttributeError') return say('That object does not have what you asked for. Check the spelling and the type of the thing before the dot.', 'Cet objet n’a pas ce que tu demandes. Vérifie l’orthographe, et le type de ce qui est avant le point.');
    if (n === 'AssertionError') return say('An assert failed: the value was not what the check expected.', 'Un assert a échoué : la valeur n’est pas celle attendue.');
    return null;
  }
  if (n === 'SyntaxError') return say('JavaScript could not read the code. Look for a missing bracket, brace or quote.', 'JavaScript n’a pas pu lire le code. Cherche une parenthèse, une accolade ou un guillemet oublié.');
  if (n === 'ReferenceError') return /not defined/.test(m) ? say('You used a name that does not exist yet. Check the spelling, and declare it with let or const first.', 'Tu as utilisé un nom qui n’existe pas encore. Vérifie son orthographe, et déclare-le d’abord avec let ou const.') : null;
  if (n === 'TypeError') return say('A value was not the type the code expected, often undefined or null. Check what the variable holds before using it.', 'Une valeur n’est pas du type attendu, souvent undefined ou null. Vérifie ce que contient la variable avant de l’utiliser.');
  if (n === 'RangeError') return say('A value was out of range, for example a function calling itself forever.', 'Une valeur est hors limites, par exemple une fonction qui s’appelle elle-même sans fin.');
  return null;
}

/* ------------------------------------------------------------------ runner pages */

/**
 * Every page is built for one mount of a screen and stamps its messages with that mount's session. iOS recycles the web view,
 * so a page left over from the screen before can still speak to the new one: the screen ignores any other session.
 */
const stamp = (page: string, session: string): string => page.replace(/__BOSH_SESSION__/g, session.replace(/[^A-Za-z0-9]/g, ''));

/**
 * What a page that gets its runtime from the app (rather than from the CDN) needs: ask the app for the files, run them, and
 * fall back to the CDN when the app has none. Inside the page's own function, after `post` exists.
 */
const PACK_HELPERS = `
var needPack = function (engine, names, done) {
  var timer = setTimeout(function () { window.removeEventListener('message', onPack); done(null); }, 90000);
  var onPack = function (e) {
    var d = e.data;
    if (!d || !d.boshPack || d.boshPack.engine !== engine) return;
    window.removeEventListener('message', onPack);
    clearTimeout(timer);
    done(d.boshPack.files || null);
  };
  window.addEventListener('message', onPack);
  post({ type: 'need', engine: engine, names: names });
};
var evalBytes = function (bytes) { (0, eval)(new TextDecoder().decode(new Uint8Array(bytes))); };
var addScript = function (src, then) {
  var s = document.createElement('script');
  s.src = src;
  s.onload = function () { then(); };
  s.onerror = function () { then(); };
  document.head.appendChild(s);
};
`;

const bridge = `
// The page runs in a sandboxed frame: it talks to the app through its parent, and gets jobs the same way. (It does not use
// window.ReactNativeWebView: the host web view may define its own, with a different meaning, in every frame.)
var post = function (m) {
  m.s = '__BOSH_SESSION__';
  var text = JSON.stringify(m);
  try {
    if (window.parent && window.parent !== window) window.parent.postMessage(text, '*');
    else window.ReactNativeWebView.postMessage(text);
  } catch (e) {}
};
if (!window.__boshListening) {
  window.__boshListening = true;
  window.addEventListener('message', function (e) { if (e.data && e.data.boshRun && window.__run) window.__run(e.data.boshRun); });
}
var cap = ${MAX_OUTPUT_LINES};
`;

/**
 * A sandboxed frame has no real localStorage / sessionStorage: reading them throws, and Pyodide reads sessionStorage while it
 * loads. This puts a small in-memory stand-in in their place (nothing is kept after the page closes).
 */
const STORAGE_SHIM = `<script>
(function () {
  var memory = function () {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      clear: function () { data = {}; },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; }
    };
  };
  ['sessionStorage', 'localStorage'].forEach(function (name) {
    try { void window[name]; } catch (e) {
      try { Object.defineProperty(window, name, { configurable: true, value: memory() }); } catch (x) {}
    }
  });
})();
</script>`;

export const javascriptRunnerPage = (session = ''): string => stamp(javascriptPage(), session);
export const cppRunnerPage = (session = '', packed = false): string => stamp(cppPage(packed), session);
export const sqlRunnerPage = (session = '', packed = false): string => stamp(sqlPage(packed), session);
export const pythonRunnerPage = (session = '', packed = false): string => stamp(pythonPage(packed), session);

/** The page that runs JavaScript. `window.__run({id, code, stdin})` runs a program and reports with messages. */
function javascriptPage(): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${STORAGE_SHIM}</head><body><script>
(function () {
${bridge}
function show(v, depth) {
  if (typeof v === 'string') return v;
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'function') return '[Function' + (v.name ? ': ' + v.name : '') + ']';
  if (typeof v === 'symbol' || typeof v === 'bigint') return String(v);
  if (v instanceof Error) return v.name + ': ' + v.message;
  if (typeof v === 'object') {
    if ((depth || 0) > 3) return Array.isArray(v) ? '[...]' : '{...}';
    try {
      if (Array.isArray(v)) return '[' + v.map(function (x) { return typeof x === 'string' ? JSON.stringify(x) : show(x, (depth || 0) + 1); }).join(', ') + ']';
      var keys = Object.keys(v);
      return '{' + keys.map(function (k) { return k + ': ' + (typeof v[k] === 'string' ? JSON.stringify(v[k]) : show(v[k], (depth || 0) + 1)); }).join(', ') + '}';
    } catch (e) { return String(v); }
  }
  return String(v);
}
window.__run = function (job) {
  var count = 0;
  var emit = function (stream, text) {
    count += 1;
    if (count > cap) { if (count === cap + 1) post({ type: 'err', id: job.id, text: '(output truncated after ' + cap + ' lines)' }); return; }
    post({ type: stream, id: job.id, text: text });
  };
  var line = function (stream) {
    return function () { emit(stream, Array.prototype.map.call(arguments, function (a) { return show(a, 0); }).join(' ')); };
  };
  var lines = String(job.stdin || '').split('\\n');
  var at = 0;
  var fakeConsole = { log: line('out'), info: line('out'), debug: line('out'), warn: line('err'), error: line('err'),
    table: line('out'), dir: line('out'), assert: function (c) { if (!c) emit('err', 'Assertion failed'); } };
  var fakePrompt = function (q) { if (q) emit('out', String(q)); return at < lines.length ? lines[at++] : null; };
  var t0 = Date.now();
  var finish = function (e) {
    post({ type: 'done', id: job.id, ms: Date.now() - t0, error: e ? { name: (e && e.name) || 'Error', message: String((e && e.message) || e) } : undefined });
  };
  try {
    var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    var fn = new AsyncFunction('console', 'prompt', 'alert', String(job.code));
    fn(fakeConsole, fakePrompt, function (m) { emit('out', show(m, 0)); }).then(function () { finish(); }, function (e) { finish(e); });
  } catch (e) { finish(e); }
};
post({ type: 'ready', version: 'ES2023' });
})();
</script></body></html>`;
}

/** The page that runs C and C++ with the interpreter. It loads the script (checked against its hash), then reports `ready`. */
function cppPage(packed = false): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${STORAGE_SHIM}</head><body>
${packed ? '' : `<script src="${JSCPP_URL}"></script>`}
<script>
(function () {
${bridge}
${packed ? PACK_HELPERS : ''}
window.__run = function (job) {
  var count = 0;
  var emit = function (stream, text) {
    count += 1;
    if (count > cap) { if (count === cap + 1) post({ type: 'err', id: job.id, text: '(output truncated after ' + cap + ' lines)' }); return; }
    post({ type: stream, id: job.id, text: text });
  };
  // The interpreter writes pieces ("Enter a number: "); lines are cut here, and a last piece without a newline is kept.
  var pending = '';
  var write = function (s) {
    pending += String(s);
    var at;
    while ((at = pending.indexOf('\\n')) !== -1) {
      emit('out', pending.slice(0, at));
      pending = pending.slice(at + 1);
    }
  };
  var t0 = Date.now();
  var finish = function (e) {
    if (pending !== '') { emit('out', pending); pending = ''; }
    post({ type: 'done', id: job.id, ms: Date.now() - t0, error: e ? { name: 'CppError', message: String((e && e.message) || e) } : undefined });
  };
  try {
    var exit = JSCPP.run(String(job.code), String(job.stdin || ''), { stdio: { write: write }, unsigned_overflow: 'warn' });
    if (typeof exit === 'number' && exit !== 0) emit('err', 'The program ended with exit code ' + exit + '.');
    finish();
  } catch (e) { finish(e); }
};
var announce = function () {
  if (typeof JSCPP === 'undefined') {
    post({ type: 'fatal', message: 'The C and C++ runner could not be downloaded. Check your internet connection and try again.' });
    return;
  }
  post({ type: 'ready', version: 'JSCPP 2.0.9' });
};
${packed ? `post({ type: 'status', text: 'Starting the C++ runner...' });
needPack('cpp', ${JSON.stringify(PACK_FILES.cpp)}, function (files) {
  if (files) {
    try { evalBytes(files['JSCPP.es5.min.js']); } catch (e) {}
  }
  if (typeof JSCPP === 'undefined') { addScript('${JSCPP_URL}', announce); } else { announce(); }
});` : 'announce();'}
})();
</script></body></html>`;
}

/** The page that runs SQL with SQLite (sql.js). Every run is a new, empty in-memory database. */
function sqlPage(packed = false): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${STORAGE_SHIM}</head><body>
${packed ? '' : `<script src="${SQLJS_BASE}sql-wasm.js"></script>`}
<script>
(function () {
${bridge}
${packed ? PACK_HELPERS : ''}
var SQL = null;
var boot = function (wasmBinary) {
  if (typeof initSqlJs !== 'function') {
    post({ type: 'fatal', message: 'The SQL engine could not be downloaded. Check your internet connection and try again.' });
    return;
  }
  post({ type: 'status', text: ${packed ? "'Starting SQL...'" : "'Getting SQL ready (about 0.7 MB, first run only)...'"} });
  initSqlJs(wasmBinary ? { wasmBinary: wasmBinary } : { locateFile: function (f) { return '${SQLJS_BASE}' + f; } }).then(function (lib) {
    SQL = lib;
    post({ type: 'ready', version: 'SQLite' });
  }).catch(function (e) {
    post({ type: 'fatal', message: 'The SQL engine could not start: ' + String((e && e.message) || e) });
  });
};
${packed ? `needPack('sql', ${JSON.stringify(PACK_FILES.sql)}, function (files) {
  if (files) {
    try {
      evalBytes(files['sql-wasm.js']);
      boot(new Uint8Array(files['sql-wasm.wasm']));
      return;
    } catch (e) {}
  }
  addScript('${SQLJS_BASE}sql-wasm.js', function () { boot(null); });
});` : 'boot(null);'}
window.__run = function (job) {
  if (!SQL) { post({ type: 'done', id: job.id, ms: 0, error: { name: 'RuntimeError', message: 'SQL is not ready yet.' } }); return; }
  var t0 = Date.now();
  var db = new SQL.Database();
  var shown = 0;
  var skipped = 0;
  var plain = function (v) {
    if (v === null || v === undefined) return null;
    if (v instanceof Uint8Array) return '<blob ' + v.length + ' bytes>';
    return v;
  };
  try {
    // One statement at a time, so the tables of the statements before a mistake are still shown.
    var it = db.iterateStatements(String(job.code));
    var next;
    while (!(next = it.next()).done) {
      var stmt = next.value;
      var columns = stmt.getColumnNames();
      if (columns.length === 0) { stmt.step(); continue; }
      var rows = [];
      var total = 0;
      while (stmt.step()) {
        total += 1;
        if (rows.length < ${MAX_TABLE_ROWS}) rows.push(stmt.get().map(plain));
      }
      if (shown >= 10) { skipped += 1; continue; }
      shown += 1;
      post({ type: 'table', id: job.id, columns: columns, rows: rows, truncated: total > rows.length, total: total });
    }
    if (skipped > 0) post({ type: 'err', id: job.id, text: '(' + skipped + ' more result tables are not shown)' });
    post({ type: 'done', id: job.id, ms: Date.now() - t0 });
  } catch (e) {
    post({ type: 'done', id: job.id, ms: Date.now() - t0, error: { name: 'SQLError', message: String((e && e.message) || e) } });
  } finally {
    try { db.close(); } catch (x) {}
  }
};
})();
</script></body></html>`;
}

/** The page that runs Python with Pyodide. It downloads the runtime first, then reports `ready`. */
function pythonPage(packed = false): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${STORAGE_SHIM}</head><body>
${packed ? '' : `<script src="${PYODIDE_BASE}pyodide.js"></script>`}
<script>
(function () {
${bridge}
${packed ? PACK_HELPERS : ''}
var py = null;
var PRELUDE = [
  'import builtins, sys',
  'builtins._bosh_echo = True',
  'def _bosh_input(prompt=""):',
  '    if builtins._bosh_echo:',
  '        sys.stdout.write(str(prompt))',
  '    line = sys.stdin.readline()',
  '    if line == "":',
  '        raise EOFError("EOF when reading a line")',
  '    line = line.rstrip("\\\\n")',
  '    if builtins._bosh_echo:',
  '        sys.stdout.write(line + "\\\\n")',
  '    return line',
  'builtins.input = _bosh_input'
].join('\\n');
var boot = function () {
if (typeof loadPyodide !== 'function') {
  post({ type: 'fatal', message: 'The Python runtime could not be downloaded. Check your internet connection and try again.' });
} else {
  post({ type: 'status', text: ${packed ? "'Starting Python...'" : "'Downloading the Python runtime (about ${PYTHON_DOWNLOAD_MB} MB, first run only)...'"} });
  loadPyodide({ indexURL: '${PYODIDE_BASE}' }).then(function (p) {
    py = p;
    // Compiled under its own file name, so it never shows up as a line of the student's code in a traceback.
    py.globals.set('__bosh_prelude', PRELUDE);
    py.runPython('exec(compile(__bosh_prelude, "<bosh>", "exec"))');
    post({ type: 'ready', version: py.runPython('import sys; sys.version.split()[0]') });
  }).catch(function (e) {
    post({ type: 'fatal', message: 'The Python runtime could not start: ' + String((e && e.message) || e) });
  });
}
};
${packed ? `needPack('python', ${JSON.stringify(PACK_FILES.python)}, function (files) {
  if (files) {
    try {
      // The runtime asks for its files by address: answer from the copy the app gave us, and leave every other address alone.
      var base = '${PYODIDE_BASE}';
      var realFetch = window.fetch.bind(window);
      window.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : (input && (input.href || input.url)) || '';
        var name = url.indexOf(base) === 0 ? url.slice(base.length).split('?')[0] : null;
        if (name && files[name]) {
          var type = /\\.wasm$/.test(name) ? 'application/wasm' : /\\.json$/.test(name) ? 'application/json' : 'application/octet-stream';
          return Promise.resolve(new Response(files[name], { status: 200, headers: { 'content-type': type } }));
        }
        return realFetch(input, init);
      };
      evalBytes(files['pyodide.asm.js']);
      evalBytes(files['pyodide.js']);
      boot();
      return;
    } catch (e) {}
  }
  addScript('${PYODIDE_BASE}pyodide.js', function () { boot(); });
});` : 'boot();'}
window.__run = function (job) {
  if (!py) { post({ type: 'done', id: job.id, ms: 0, error: { name: 'RuntimeError', message: 'Python is not ready yet.' } }); return; }
  var count = 0;
  var emit = function (stream, text) {
    count += 1;
    if (count > cap) { if (count === cap + 1) post({ type: 'err', id: job.id, text: '(output truncated after ' + cap + ' lines)' }); return; }
    post({ type: stream, id: job.id, text: text });
  };
  var lines = String(job.stdin || '').split('\\n');
  var at = 0;
  py.setStdin({ stdin: function () { return at < lines.length ? lines[at++] : null; } });
  // Each stream is read byte by byte and cut into lines here, so a last line with no newline is still shown (and cannot leak into the next run).
  var decoder = new TextDecoder();
  var buffers = { out: [], err: [] };
  var cut = function (stream) {
    var text = decoder.decode(new Uint8Array(buffers[stream]));
    buffers[stream] = [];
    emit(stream, text);
  };
  var sink = function (stream) {
    return { raw: function (b) { if (b === 10) cut(stream); else buffers[stream].push(b & 255); } };
  };
  py.setStdout(sink('out'));
  py.setStderr(sink('err'));
  // Python holds a last line with no newline in its own buffer: flush it into ours first.
  var drain = function () {
    try { py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()'); } catch (x) {}
    ['out', 'err'].forEach(function (k) { if (buffers[k].length) cut(k); });
  };
  py.globals.set('__bosh_echo_flag', job.echo !== false);
  py.runPython('import builtins; builtins._bosh_echo = bool(__bosh_echo_flag)');
  var t0 = Date.now();
  var g = py.globals.get('dict')();
  g.set('__name__', '__main__');
  py.runPythonAsync(String(job.code), { globals: g }).then(function () {
    g.destroy();
    drain();
    post({ type: 'done', id: job.id, ms: Date.now() - t0 });
  }).catch(function (e) {
    try { g.destroy(); } catch (x) {}
    drain();
    post({ type: 'done', id: job.id, ms: Date.now() - t0, error: { name: 'PythonError', message: String((e && e.message) || e) } });
  });
};
})();
</script></body></html>`;
}

/* ------------------------------------------------------------------ web preview */

const scriptSafe = (code: string): string => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const styleSafe = (css: string): string => css.replace(/<\/(style)/gi, '<\\/$1');

export interface WebPage {
  html: string;
  /** Problems found while building, for the student (a missing index.html, say). */
  warnings: string[];
}

/** The script that goes first in the page: it reports console calls, errors and the load time to the app. */
function previewBootstrap(): string {
  return `${STORAGE_SHIM}<script>
(function () {
${bridge}
var t0 = Date.now();
function show(v) {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.name + ': ' + v.message;
  try { return typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v); } catch (e) { return String(v); }
}
var sent = 0;
['log', 'info', 'warn', 'error'].forEach(function (level) {
  var original = console[level];
  console[level] = function () {
    sent += 1;
    if (sent <= cap) post({ type: 'console', level: level, text: Array.prototype.map.call(arguments, show).join(' ') });
    try { original.apply(console, arguments); } catch (e) {}
  };
});
window.addEventListener('error', function (e) { post({ type: 'pageerror', message: String(e.message || e), line: e.lineno || undefined }); });
window.addEventListener('unhandledrejection', function (e) { post({ type: 'pageerror', message: 'Unhandled promise rejection: ' + show(e.reason) }); });
window.addEventListener('load', function () {
  post({ type: 'loaded', ms: Date.now() - t0 });
});
document.addEventListener('click', function (e) {
  var a = e.target && e.target.closest ? e.target.closest('a') : null;
  if (a && a.getAttribute('href') && a.getAttribute('href').charAt(0) !== '#') e.preventDefault();
});
})();
</script>`;
}

/**
 * Builds the page a web project shows: `index.html` with its stylesheet and script written in where it links them (as a real
 * browser would load them), plus the bootstrap above.
 */
export function composeWebPage(files: CodeFile[], session = ''): WebPage {
  const warnings: string[] = [];
  const html = files.find((f) => /\.html?$/i.test(f.name)) ?? files[0];
  if (!html) return { html: '<!DOCTYPE html><html><body></body></html>', warnings: ['This project has no HTML file.'] };
  const byName = new Map(files.map((f) => [f.name.toLowerCase(), f.content]));

  let page = html.content;
  page = page.replace(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi, (tag, href: string) => {
    if (!/stylesheet/i.test(tag) && !/\.css(\?|#|$)/i.test(href)) return tag;
    const css = byName.get(href.replace(/^\.?\//, '').toLowerCase());
    if (css === undefined) {
      warnings.push(`${href} is linked but there is no file with that name.`);
      return tag;
    }
    return `<style>\n${styleSafe(css)}\n</style>`;
  });
  page = page.replace(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src: string) => {
    const js = byName.get(src.replace(/^\.?\//, '').toLowerCase());
    if (js === undefined) {
      warnings.push(`${src} is linked but there is no file with that name.`);
      return tag;
    }
    return `<script>\n${scriptSafe(js)}\n</script>`;
  });

  const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(page);
  const injected = `${hasViewport ? '' : '<meta name="viewport" content="width=device-width, initial-scale=1">'}${previewBootstrap()}`;
  if (/<head[^>]*>/i.test(page)) page = page.replace(/<head[^>]*>/i, (h) => `${h}${injected}`);
  else if (/<html[^>]*>/i.test(page)) page = page.replace(/<html[^>]*>/i, (h) => `${h}<head>${injected}</head>`);
  else page = `${injected}${page}`;
  return { html: stamp(page, session), warnings };
}
