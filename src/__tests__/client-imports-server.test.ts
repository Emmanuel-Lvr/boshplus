import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The app bundle must never contain the server's own code: it pulls in the AI SDKs and the database client, and the app
 * then fails at start-up on a phone (Jest runs in Node, where those load without complaint, so only a check like this sees it).
 * The app may `import type` from a server module (erased when built), but never import a value from one.
 */
const ROOT = join(__dirname, '..');
const SKIP = new Set(['server', '__tests__']);

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (dir === ROOT && SKIP.has(name)) continue;
      // The API routes are server code too.
      if (name === 'api' && dir.endsWith('app')) continue;
      files(full, out);
    } else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe('the app and the server', () => {
  it('keeps the server\'s modules out of the app: only `import type` may reach them', () => {
    const offenders: string[] = [];
    for (const file of files(ROOT)) {
      const text = readFileSync(file, 'utf8');
      // import ... from '@/server/x'  or  from '../server/x', without the word `type` right after `import`.
      for (const m of text.matchAll(/^\s*(import|export)\s+(?!type\b)([^;]*?)from\s+['"]((?:@\/server|(?:\.\.?\/)+server)\/[^'"]+)['"]/gm)) {
        offenders.push(`${file.slice(ROOT.length + 1)}: ${m[0].trim().slice(0, 120)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
