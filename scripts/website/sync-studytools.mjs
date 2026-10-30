// Copies the app's study-tool logic and data (periodic table, unit converter, formula library) into the website, so the
// website's free tools use exactly the same numbers and code as the app. Run after changing anything in the list below:
//   node scripts/website/sync-studytools.mjs
// A Jest test (src/__tests__/website-studytools-sync.test.ts) fails when the copies are out of date.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const OUT = 'website/shared/studytools/';

export const FILES = [
  'chemistry/elements.ts',
  'chemistry/search.ts',
  'chemistry/shells.ts',
  'units/data.ts',
  'units/convert.ts',
  'math/format.ts',
  'formulas/types.ts',
  'formulas/data.ts',
  'formulas/markup.ts',
  'formulas/search.ts',
];

const HEADER = (file) => `// Copied from src/studytools/${file} by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.\n`;

/** The website copy of one app file: a header, and the app's `@/academic/types` import pointed at the local copy. */
export function websiteCopy(file) {
  const text = readFileSync(`${root}src/studytools/${file}`, 'utf8');
  const depth = file.split('/').length - 1;
  const academic = `${'../'.repeat(depth) || './'}academic-types`;
  return HEADER(file) + text.replaceAll("from '@/academic/types'", `from '${academic}'`);
}

/** Only the AcademicPath type, taken from the app (the rest of that file is not needed). */
export function academicTypes() {
  const text = readFileSync(`${root}src/academic/types.ts`, 'utf8');
  const line = text.split('\n').find((l) => l.startsWith('export type AcademicPath ='));
  if (!line) throw new Error('AcademicPath not found in src/academic/types.ts');
  return `// Copied from src/academic/types.ts by scripts/website/sync-studytools.mjs. Do not edit here.\n${line}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const file of FILES) {
    const out = `${root}${OUT}${file}`;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, websiteCopy(file));
  }
  writeFileSync(`${root}${OUT}academic-types.ts`, academicTypes());
  console.log(`Copied ${FILES.length} study-tool files into ${OUT}`);
}
