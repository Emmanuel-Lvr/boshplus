import { JSCPP_URL, PACK_FILES, PYODIDE_BASE, PYODIDE_VERSION, SQLJS_BASE, SQLJS_VERSION, JSCPP_COMMIT, type PackEngine } from './runner';

/**
 * What the app keeps on the phone so that a language that has run once runs again with no network. Every file has the exact
 * size it must have: a download that stopped half way is not kept (it would otherwise be handed to the page as the runtime).
 */

export interface RuntimeFile {
  name: string;
  url: string;
  /** Exact size in bytes. */
  size: number;
}

export interface RuntimePack {
  engine: PackEngine;
  /** Changes whenever the files do, so an old copy is never mixed with new code. */
  version: string;
  /** What to call it when telling the student what is downloading. */
  label: string;
  files: RuntimeFile[];
}

const SIZES: Record<string, number> = {
  'pyodide.asm.js': 1130465,
  'pyodide.js': 16698,
  'pyodide-lock.json': 88866,
  'python_stdlib.zip': 2323181,
  'pyodide.asm.wasm': 9002149,
  'JSCPP.es5.min.js': 619555,
  'sql-wasm.js': 49857,
  'sql-wasm.wasm': 655300,
};

const urlFor = (engine: PackEngine, name: string): string => (engine === 'python' ? `${PYODIDE_BASE}${name}` : engine === 'sql' ? `${SQLJS_BASE}${name}` : JSCPP_URL);

const versionFor = (engine: PackEngine): string => (engine === 'python' ? PYODIDE_VERSION : engine === 'sql' ? SQLJS_VERSION : JSCPP_COMMIT.slice(0, 8));

const LABEL: Record<PackEngine, string> = { python: 'Python', cpp: 'the C and C++ runner', sql: 'SQL' };

export const RUNTIME_PACKS: Record<PackEngine, RuntimePack> = Object.fromEntries(
  (Object.keys(PACK_FILES) as PackEngine[]).map((engine) => [
    engine,
    { engine, version: versionFor(engine), label: LABEL[engine], files: PACK_FILES[engine].map((name) => ({ name, url: urlFor(engine, name), size: SIZES[name] })) } satisfies RuntimePack,
  ]),
) as Record<PackEngine, RuntimePack>;

export const packBytes = (engine: PackEngine): number => RUNTIME_PACKS[engine].files.reduce((n, f) => n + f.size, 0);

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
let pairTable: string[] | null = null;
/** Every pair of base64 letters, so 12 bits are written at a time: Python is 12 MB, and the page cannot answer the keyboard meanwhile. */
const letterPairs = (): string[] => (pairTable ??= Array.from({ length: 4096 }, (_, i) => LETTERS[i >> 6] + LETTERS[i & 63]));

/** Standard base64 of some bytes (the bridge to the web view carries text, not binary). */
export function toBase64(bytes: Uint8Array): string {
  const pairs = letterPairs();
  const whole = bytes.length - (bytes.length % 3);
  const parts: string[] = new Array(whole / 3);
  let k = 0;
  for (let i = 0; i < whole; i += 3) {
    const v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    parts[k++] = pairs[v >> 12] + pairs[v & 4095];
  }
  if (whole < bytes.length) {
    const two = whole + 1 < bytes.length;
    const v = (bytes[whole] << 16) | ((two ? bytes[whole + 1] : 0) << 8);
    parts.push(pairs[v >> 12] + (two ? pairs[v & 4095][0] + '=' : '=='));
  }
  return parts.join('');
}
