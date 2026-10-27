// What a past paper's metadata may name: the app's subject ids (src/academic/subjects.ts) and the official HND / BTS
// specialty ids (src/academic/syllabus/specialties.json). Read straight from those files so the import tool and the app never
// disagree; scripts/papers/import.test.mjs checks that every subject line is read.
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);

/** Subjects by id: { path, code, name }. `code` is the catalogue's GCE code without the leading 0 (for example '570'), or null. */
export function readSubjects(source = readFileSync(new URL('src/academic/subjects.ts', ROOT), 'utf8')) {
  const subjects = new Map();
  for (const block of source.matchAll(/forPath\('(GCE_OL|GCE_AL|HND|BTS)',\s*\[([\s\S]*?)\n\]\);/g)) {
    const [, path, body] = block;
    for (const m of body.matchAll(/\{\s*id:\s*'([a-z0-9-]+)',(?:\s*code:\s*'([0-9]+)',)?\s*name:\s*'((?:[^'\\]|\\.)*)'/g)) {
      subjects.set(m[1], { path, code: m[2] ?? null, name: m[3].replace(/\\'/g, "'") });
    }
  }
  return subjects;
}

/** Official specialty ids by id: { path, name }. */
export function readSpecialties(json = readFileSync(new URL('src/academic/syllabus/specialties.json', ROOT), 'utf8')) {
  const out = new Map();
  for (const s of JSON.parse(json)) out.set(s.id, { path: s.path, name: s.option ? `${s.name} (${s.option})` : s.name });
  return out;
}

export const loadCatalog = () => ({ subjects: readSubjects(), specialties: readSpecialties() });
