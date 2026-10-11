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

/** Standard base64 of some bytes (the bridge to the web view carries text, not binary). */
export function toBase64(bytes: Uint8Array): string {
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    parts.push(table[a >> 2] + table[((a & 3) << 4) | (b >> 4)] + (i + 1 < bytes.length ? table[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < bytes.length ? table[c & 63] : '='));
  }
  return parts.join('');
}
