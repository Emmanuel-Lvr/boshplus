// Writes the lessons the owner approved into the app's bundled courses (src/content/generated.json):
//
//   node scripts/knowledge/export-lessons.mjs [--env .env.local] [--dry-run]
//
// For each subject and topic only the newest approved version is exported. A lesson keeps the same id across versions
// (gen-<subject>-<topic>), so a student's progress on it survives an update. Lessons for a subject that has no course in
// the app yet are listed and skipped. Ship the result with the next app update (eas update), like any content change.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { slug, toAppLesson } from '../../src/content/from-generated.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const envFile = join(ROOT, flag('env', '.env.local'));
const fileEnv = {};
if (existsSync(envFile)) for (const line of readFileSync(envFile, 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) fileEnv[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
}
const env = (k) => process.env[k] ?? fileEnv[k];
const URL_ = env('SUPABASE_URL')?.replace(/\/+$/, '');
const KEY = env('SUPABASE_SECRET_KEY') ?? env('SUPABASE_SERVICE_ROLE_KEY');
if (!URL_ || !KEY) {
  console.error('SUPABASE_URL and SUPABASE_SECRET_KEY are needed.');
  process.exit(1);
}

// subjectId -> course id, read from the course files (each starts "id: '<course>'," then "subjectId: '<subject>',").
const courseOf = new Map();
for (const f of readdirSync(join(ROOT, 'src/content')).filter((x) => x.endsWith('.ts'))) {
  const text = readFileSync(join(ROOT, 'src/content', f), 'utf8');
  for (const m of text.matchAll(/: Course = \{\s*id: '([a-z0-9-]+)',\s*academicPath: '[A-Z_]+',\s*subjectId: '([a-z0-9-]+)'/g)) courseOf.set(m[2], m[1]);
}

const res = await fetch(`${URL_}/rest/v1/rpc/kb_lessons_list`, {
  method: 'POST',
  headers: { apikey: KEY, ...(KEY.startsWith('eyJ') ? { authorization: `Bearer ${KEY}` } : {}), 'content-type': 'application/json' },
  body: JSON.stringify({ p_status: 'approved', p_limit: 200 }),
});
if (!res.ok) {
  console.error(`kb_lessons_list failed: ${res.status}`);
  process.exit(1);
}
const approved = await res.json();
const newest = new Map();
for (const l of approved) {
  const key = `${l.subjectId}:${l.lang}:${l.topic.toLowerCase()}`;
  if (!newest.has(key) || newest.get(key).version < l.version) newest.set(key, l);
}

const out = [];
for (const l of newest.values()) {
  const courseId = courseOf.get(l.subjectId);
  if (!courseId) {
    console.warn(`  skipped "${l.topic}" (${l.subjectId}): the app has no course for this subject yet`);
    continue;
  }
  const id = `gen-${l.subjectId}-${slug(l.topic)}${l.lang === 'fr' ? '-fr' : ''}`;
  out.push({ courseId, unitId: `${courseId}-more`, unitTitle: l.lang === 'fr' ? 'Plus de leçons' : 'More lessons', lesson: toAppLesson(l.content, id), version: l.version, kbLessonId: l.id });
}
out.sort((a, b) => a.courseId.localeCompare(b.courseId) || a.lesson.title.localeCompare(b.lesson.title));
if (args.includes('--dry-run')) console.log(JSON.stringify(out.map((o) => ({ course: o.courseId, id: o.lesson.id, title: o.lesson.title, version: o.version, blocks: o.lesson.blocks.length })), null, 2));
else {
  writeFileSync(join(ROOT, 'src/content/generated.json'), JSON.stringify({ lessons: out }, null, 1) + '\n');
  console.log(`Exported ${out.length} approved lesson(s) to src/content/generated.json.`);
}
