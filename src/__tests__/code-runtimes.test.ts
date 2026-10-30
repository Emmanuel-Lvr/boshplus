import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { cppRunnerPage, javascriptRunnerPage, pythonRunnerPage, sqlRunnerPage, PACK_FILES, PYODIDE_BASE, SQLJS_BASE, JSCPP_URL } from '@/studytools/code/runner';
import { packBytes, RUNTIME_PACKS, toBase64 } from '@/studytools/code/runtimes';

// A phone's folder, in memory: files are made by "downloads" (sized by the test) and read back in pieces.
const mockDisk = new Map<string, Uint8Array>();
let mockDownloadSizes: Record<string, number> = {};
let mockFailDownload = false;

jest.mock('expo-file-system', () => {
  const join = (...parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/').replace(/\/+/g, '/');
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return true;
    }
    create() {}
    delete() {
      for (const k of [...mockDisk.keys()]) if (k.startsWith(this.uri)) mockDisk.delete(k);
    }
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    get size() {
      return mockDisk.get(this.uri)?.length ?? 0;
    }
    delete() {
      mockDisk.delete(this.uri);
    }
    open() {
      const bytes = mockDisk.get(this.uri) as Uint8Array;
      return {
        offset: 0,
        readBytesSync(this: { offset: number }, n: number) {
          return bytes.slice(this.offset, this.offset + n);
        },
        close() {},
      };
    }
    static async downloadFileAsync(url: string, dir: { uri: string }) {
      if (mockFailDownload) throw new Error('network down');
      const name = url.split('/').pop() as string;
      const target = `${dir.uri}/${name}`.replace(/\/+/g, '/');
      const size = mockDownloadSizes[name] ?? 1;
      mockDisk.set(target, new Uint8Array(size).map((_, i) => i % 251));
      return new File(target);
    }
  }
  return { Directory, File, FileMode: { ReadOnly: 'r' }, Paths: { document: { uri: '/doc' } } };
});

// eslint-disable-next-line import/first
import { clearPacks, ensurePack, packReady, readRuntime } from '@/studytools/code/runtimeCache';

const fullSizes = (engine: 'python' | 'cpp' | 'sql') => Object.fromEntries(RUNTIME_PACKS[engine].files.map((f) => [f.name, f.size]));

beforeEach(() => {
  mockDisk.clear();
  mockDownloadSizes = {};
  mockFailDownload = false;
});

describe('what is kept on the phone', () => {
  it('lists every file of each language with an address, an exact size, and a version', () => {
    for (const engine of ['python', 'cpp', 'sql'] as const) {
      const pack = RUNTIME_PACKS[engine];
      expect(pack.files.map((f) => f.name)).toEqual([...PACK_FILES[engine]]);
      for (const f of pack.files) {
        expect(f.size).toBeGreaterThan(1000);
        expect(f.url.startsWith('https://')).toBe(true);
        // The saved file is named after the end of its address.
        expect(f.url.split('/').pop()).toBe(f.name);
      }
      expect(pack.version).not.toBe('');
    }
    expect(RUNTIME_PACKS.python.files.find((f) => f.name === 'pyodide.asm.wasm')?.url).toBe(`${PYODIDE_BASE}pyodide.asm.wasm`);
    expect(RUNTIME_PACKS.sql.files[0].url.startsWith(SQLJS_BASE)).toBe(true);
    expect(RUNTIME_PACKS.cpp.files[0].url).toBe(JSCPP_URL);
    expect(packBytes('python')).toBeGreaterThan(12_000_000);
  });

  it('encodes bytes as standard base64', () => {
    expect(toBase64(new Uint8Array([]))).toBe('');
    expect(toBase64(new Uint8Array([72]))).toBe('SA==');
    expect(toBase64(new Uint8Array([72, 105]))).toBe('SGk=');
    expect(toBase64(new Uint8Array([72, 105, 33]))).toBe('SGkh');
    const bytes = new Uint8Array(1000).map((_, i) => (i * 37) % 256);
    expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });
});

describe('fetching and checking a language', () => {
  it('is not ready until every file is whole, and then is', async () => {
    expect(packReady('sql')).toBe(false);
    mockDownloadSizes = fullSizes('sql');
    const seen: number[] = [];
    const ok = await ensurePack('sql', (p) => seen.push(p.done));
    expect(ok).toBe(true);
    expect(packReady('sql')).toBe(true);
    // Progress goes from nothing to everything.
    expect(seen[0]).toBe(0);
    expect(seen[seen.length - 1]).toBe(packBytes('sql'));
  });

  it('does not keep, or trust, a download that came up short', async () => {
    mockDownloadSizes = { ...fullSizes('sql'), 'sql-wasm.wasm': 100 };
    expect(await ensurePack('sql')).toBe(false);
    expect(packReady('sql')).toBe(false);
  });

  it('says false (and does not throw) when there is no network', async () => {
    mockFailDownload = true;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await ensurePack('cpp')).toBe(false);
    warn.mockRestore();
  });

  it('shares one download between two askers, and skips files it already has', async () => {
    mockDownloadSizes = fullSizes('sql');
    const [a, b] = await Promise.all([ensurePack('sql'), ensurePack('sql')]);
    expect(a && b).toBe(true);
    let downloads = 0;
    const original = mockDownloadSizes;
    mockDownloadSizes = new Proxy(original, {
      get(target, key) {
        downloads += 1;
        return target[key as string];
      },
    });
    expect(await ensurePack('sql')).toBe(true);
    expect(downloads).toBe(0);
  });

  it('can be cleared to free the space', async () => {
    mockDownloadSizes = fullSizes('cpp');
    await ensurePack('cpp');
    expect(packReady('cpp')).toBe(true);
    clearPacks();
    expect(packReady('cpp')).toBe(false);
  });
});

describe('reading a file for the page', () => {
  it('gives the size, then the bytes piece by piece, and refuses what is not whole', async () => {
    expect(readRuntime('sql', 'sql-wasm.js', 0, 0)).toBeNull();
    mockDownloadSizes = fullSizes('sql');
    await ensurePack('sql');
    const size = RUNTIME_PACKS.sql.files[0].size;
    expect(readRuntime('sql', 'sql-wasm.js', 0, 0)).toEqual({ size, data: '' });
    const first = readRuntime('sql', 'sql-wasm.js', 0, 6);
    expect(first?.size).toBe(size);
    expect(Buffer.from(first?.data ?? '', 'base64')).toEqual(Buffer.from([0, 1, 2, 3, 4, 5]));
    // A piece in the middle, and one that runs past the end is cut at the end.
    expect(Buffer.from(readRuntime('sql', 'sql-wasm.js', 10, 3)?.data ?? '', 'base64')).toEqual(Buffer.from([10, 11, 12]));
    expect(Buffer.from(readRuntime('sql', 'sql-wasm.js', size - 2, 50)?.data ?? '', 'base64')).toHaveLength(2);
    // Not a file of any language.
    expect(readRuntime('sql', '../secrets', 0, 4)).toBeNull();
    expect(readRuntime('nope', 'sql-wasm.js', 0, 4)).toBeNull();
  });
});

describe('the pages', () => {
  /** The code inside every inline <script> of a page, to check it at least parses (a typo here would only show on a phone). */
  const scripts = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

  it('parse, in both ways of loading', () => {
    const pages = {
      pythonCdn: pythonRunnerPage('s1', false),
      pythonPhone: pythonRunnerPage('s1', true),
      cppCdn: cppRunnerPage('s1', false),
      cppPhone: cppRunnerPage('s1', true),
      sqlCdn: sqlRunnerPage('s1', false),
      sqlPhone: sqlRunnerPage('s1', true),
      js: javascriptRunnerPage('s1'),
    };
    for (const [name, html] of Object.entries(pages)) {
      const code = scripts(html);
      expect(code.length).toBeGreaterThan(0);
      for (const c of code) {
        expect(() => new Function(c)).not.toThrow();
      }
      expect({ name, hasMarker: html.includes('__BOSH_SESSION__') }).toEqual({ name, hasMarker: false });
    }
  });

  it('load from the CDN with script tags when not packed, and not at all when packed', () => {
    expect(pythonRunnerPage('s', false)).toContain(`<script src="${PYODIDE_BASE}pyodide.js"></script>`);
    expect(cppRunnerPage('s', false)).toContain(`<script src="${JSCPP_URL}"></script>`);
    expect(sqlRunnerPage('s', false)).toContain(`<script src="${SQLJS_BASE}sql-wasm.js"></script>`);
    for (const html of [pythonRunnerPage('s', true), cppRunnerPage('s', true), sqlRunnerPage('s', true)]) {
      expect(html).not.toMatch(/<script src=/);
      expect(html).toContain('needPack(');
      // The network is still the way out when the app has no copy.
      expect(html).toContain('addScript(');
    }
  });

  it('ask for exactly the files of the language', () => {
    expect(pythonRunnerPage('s', true)).toContain(JSON.stringify(PACK_FILES.python));
    expect(sqlRunnerPage('s', true)).toContain(JSON.stringify(PACK_FILES.sql));
    expect(cppRunnerPage('s', true)).toContain(JSON.stringify(PACK_FILES.cpp));
  });
});
