import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The website's free study tools use copies of the app's tool code (website/shared/studytools). They must match.
// If this fails, run:  node scripts/website/sync-studytools.mjs
const ROOT = join(__dirname, '..', '..');
const FILES = ['chemistry/elements.ts', 'chemistry/search.ts', 'chemistry/shells.ts', 'units/data.ts', 'units/convert.ts', 'math/format.ts', 'formulas/types.ts', 'formulas/data.ts', 'formulas/markup.ts', 'formulas/search.ts'];

const body = (text: string) => text.replace(/^\/\/ Copied from [^\n]*\n/, '').replaceAll(/from '(\.\.\/|\.\/)+academic-types'/g, "from '@/academic/types'");

describe("the website's copy of the study tools", () => {
  it.each(FILES)('%s matches the app', (file) => {
    const app = readFileSync(join(ROOT, 'src/studytools', file), 'utf8');
    const site = readFileSync(join(ROOT, 'website/shared/studytools', file), 'utf8');
    expect(body(site)).toBe(app);
  });
});
