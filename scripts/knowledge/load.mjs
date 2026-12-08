// Puts a knowledge snapshot (made by ingest.mjs) into the database and the pictures into Storage:
//
//   node scripts/knowledge/load.mjs [--snapshot services/knowledge/snapshot] [--no-upload] [--env .env.local]
//
// Reads SUPABASE_URL and SUPABASE_SECRET_KEY from the environment or the env file (the key is never printed). Needs
// supabase/migrations/0027_knowledge.sql to have been run. Safe to run again: unchanged articles are not rewritten
// (kb_upsert_document compares hashes), and pictures already in Storage are replaced in place.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const SNAPSHOT = join(ROOT, flag('snapshot', 'services/knowledge/snapshot'));
const UPLOAD = !args.includes('--no-upload');

const envFile = join(ROOT, flag('env', '.env.local'));
const fileEnv = {};
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) fileEnv[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const env = (k) => process.env[k] ?? fileEnv[k];
const URL_ = env('SUPABASE_URL')?.replace(/\/+$/, '');
const KEY = env('SUPABASE_SECRET_KEY') ?? env('SUPABASE_SERVICE_ROLE_KEY');
if (!URL_ || !KEY) {
  console.error('SUPABASE_URL and SUPABASE_SECRET_KEY are needed (environment or --env file).');
  process.exit(1);
}
if (!/^https:\/\//.test(URL_) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(URL_)) {
  console.error('SUPABASE_URL must be https (or a database on this computer).');
  process.exit(1);
}
const headers = { apikey: KEY, ...(KEY.startsWith('eyJ') ? { authorization: `Bearer ${KEY}` } : {}) };

async function rpc(name, body) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function upload(path, file, mime) {
  const res = await fetch(`${URL_}/storage/v1/object/kb-media/${path}`, {
    method: 'POST',
    headers: { ...headers, 'content-type': mime, 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
    body: readFileSync(file),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`upload ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

const read = (name) => {
  const file = join(SNAPSHOT, name);
  return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

const docs = read('documents.jsonl');
const ids = new Map();
let changed = 0;
let failed = 0;
for (const [i, r] of docs.entries()) {
  try {
    const out = await rpc('kb_upsert_document', { p_doc: r.doc, p_chunks: r.chunks });
    ids.set(r.key, out.id);
    if (out.changed) changed++;
  } catch (e) {
    failed++;
    console.warn(`  article "${r.doc.title}" (${r.doc.lang}): ${e.message}`);
  }
  if ((i + 1) % 200 === 0) console.log(`  articles ${i + 1}/${docs.length}`);
}
console.log(`Articles: ${docs.length} (${changed} new or changed, ${failed} failed).`);

const facts = read('facts.jsonl');
for (const f of facts) await rpc('kb_upsert_fact', { p_fact: f }).catch((e) => console.warn(`  fact ${f.qid}: ${e.message}`));
console.log(`Facts: ${facts.length}.`);

const media = read('media.jsonl');
let stored = 0;
for (const m of media) {
  try {
    if (UPLOAD) await upload(m.storage_path, join(SNAPSHOT, m.local_file), m.mime);
    const { docs: links, local_file: _local, ...row } = m;
    const linked = links.filter((l) => ids.has(l.key));
    if (linked.length === 0) await rpc('kb_upsert_media', { p_media: row, p_document_id: null, p_lead: false });
    for (const l of linked) await rpc('kb_upsert_media', { p_media: row, p_document_id: ids.get(l.key), p_lead: l.lead });
    stored++;
  } catch (e) {
    console.warn(`  picture ${m.file_title}: ${e.message}`);
  }
}
console.log(`Pictures: ${stored}/${media.length}${UPLOAD ? '' : ' (not uploaded: --no-upload)'}.`);
console.log('Store now:', JSON.stringify(await rpc('kb_stats', {})));
