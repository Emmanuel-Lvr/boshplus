#!/usr/bin/env node
// Bulk import of past-paper PDFs into the library (supabase/migrations/0014_past_papers.sql). See scripts/papers/README.md.
//
//   node scripts/papers/import.mjs --manifest papers.csv --dir ./pdfs --dry-run      check everything, send nothing
//   node scripts/papers/import.mjs --manifest papers.csv --dir ./pdfs                upload + record (as needs_review)
//   node scripts/papers/import.mjs --hnd-bank ./hnd-export --specialty hnd-...       the HND bank's re-typeset papers
//   node scripts/papers/import.mjs --queue                                           what is waiting for review
//
// It reads SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local and never prints them. It never publishes a paper: the
// owner does that with public.paper_review after checking level, subject, year and the right to share it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

import { loadCatalog } from './catalog.mjs';
import { pdfFacts, storagePathFor, validateMeta } from './manifest.mjs';
import { hndBankSource, manifestSource, resolveDir } from './sources.mjs';

export const BUCKET = 'boshplus-papers';

/** The two things the import needs from Supabase, over HTTP with the secret key. */
export function supabaseClient(env, fetchImpl = fetch) {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY are needed (in .env.local)');
  if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) throw new Error('SUPABASE_URL must be https');
  const headers = (extra = {}) => ({ apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}), ...extra });
  const bucket = env.PAPERS_BUCKET?.trim() || BUCKET;
  return {
    async rpc(fn, args) {
      const r = await fetchImpl(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers({ 'content-type': 'application/json' }), body: JSON.stringify(args) });
      const text = await r.text();
      if (!r.ok) throw new Error(`${fn}: ${r.status} ${text.slice(0, 300)}`);
      return text ? JSON.parse(text) : null;
    },
    async upload(path, bytes) {
      const r = await fetchImpl(`${url}/storage/v1/object/${bucket}/${path}`, { method: 'POST', headers: headers({ 'content-type': 'application/pdf', 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }), body: bytes });
      if (!r.ok) throw new Error(`upload ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
    },
    async remove(path) {
      const r = await fetchImpl(`${url}/storage/v1/object/${bucket}`, { method: 'DELETE', headers: headers({ 'content-type': 'application/json' }), body: JSON.stringify({ prefixes: [path] }) });
      if (!r.ok) throw new Error(`remove ${path}: ${r.status}`);
    },
  };
}

/**
 * Imports every candidate of `source`. Each one is checked (metadata against the app catalogue, the file as a PDF), then,
 * unless `dryRun`, uploaded under a content-named path (skipped when that exact file is already there) and recorded with
 * public.paper_upsert. One bad row never stops the others. Returns the report.
 */
export async function runImport({ source, catalog = loadCatalog(), client = null, dryRun = true, readFile = (f) => readFileSync(f), log = () => undefined }) {
  const report = { source: source.name, dryRun, at: new Date().toISOString(), counts: { ok: 0, inserted: 0, updated: 0, file_changed: 0, unchanged: 0, invalid: 0, failed: 0 }, items: [] };
  const seenSha = new Map();
  const seenId = new Map();
  const items = [];

  for (const c of source.candidates()) {
    const item = { ref: c.ref, id: null, problems: [], warnings: [] };
    items.push(item);
    const { meta, problems, warnings } = validateMeta(c.row, catalog);
    item.problems.push(...problems);
    item.warnings.push(...warnings);
    let bytes = null;
    if (!c.file) item.problems.push('no PDF file for this row');
    else if (!existsSync(c.file)) item.problems.push(`file not found: ${c.file}`);
    else bytes = readFile(c.file);
    const facts = bytes ? pdfFacts(bytes) : null;
    if (facts) item.problems.push(...facts.problems);
    if (meta) {
      item.id = meta.id;
      if (seenId.has(meta.id)) item.problems.push(`same paper as ${seenId.get(meta.id)} (same path, subject, year, session, paper, kind and language): give one of them an explicit id`);
      else seenId.set(meta.id, c.ref);
    }
    if (facts && !facts.problems.length) {
      if (seenSha.has(facts.sha256)) item.problems.push(`the same file as ${seenSha.get(facts.sha256)}`);
      else seenSha.set(facts.sha256, c.ref);
    }
    if (item.problems.length) {
      report.counts.invalid += 1;
      continue;
    }
    item.record = { ...meta, page_count: facts.pages, bytes: facts.bytes, sha256: facts.sha256, md5: facts.md5, storage_path: storagePathFor(meta.id, facts.sha256) };
    item.bytes = bytes;
    report.counts.ok += 1;
  }

  if (!dryRun) {
    if (!client) throw new Error('A Supabase client is needed unless this is a dry run');
    const ready = items.filter((i) => i.record);
    // What is already there, 500 at a time, so an unchanged file is not sent again.
    const known = new Map();
    for (let i = 0; i < ready.length; i += 500) {
      for (const k of (await client.rpc('paper_import_state', { p_ids: ready.slice(i, i + 500).map((r) => r.id) })) ?? []) known.set(k.id, k);
    }
    for (const [n, item] of ready.entries()) {
      try {
        const before = known.get(item.id);
        if (!before || before.sha256 !== item.record.sha256 || before.storagePath !== item.record.storage_path) await client.upload(item.record.storage_path, item.bytes);
        const r = await client.rpc('paper_upsert', { p: item.record });
        item.result = r.action;
        report.counts[r.action] = (report.counts[r.action] ?? 0) + 1;
        if (r.replacedPath) {
          try {
            await client.remove(r.replacedPath);
          } catch (e) {
            item.warnings.push(`the old file ${r.replacedPath} could not be deleted from the bucket: ${e.message}`);
          }
        }
        log(`[${n + 1}/${ready.length}] ${item.id}: ${r.action}`);
      } catch (e) {
        item.problems.push(e.message);
        report.counts.failed += 1;
        log(`[${n + 1}/${ready.length}] ${item.id}: FAILED ${e.message}`);
      }
    }
  }

  report.items = items.map(({ bytes: _b, record, ...rest }) => ({ ...rest, ...(record ? { title: record.title, path: record.academic_path, year: record.exam_year, bytes: record.bytes, pages: record.page_count } : {}) }));
  return report;
}

/* ------------------------------------------------------------------------------------------------ command line */

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = true;
    else {
      out[a.slice(2)] = next;
      i++;
    }
  }
  return out;
}

function readEnv() {
  const path = new URL('../../.env.local', import.meta.url);
  const env = { ...process.env };
  if (existsSync(path)) {
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] ??= m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return env;
}

async function main() {
  const a = args(process.argv.slice(2));
  if (a.queue) {
    const queue = await supabaseClient(readEnv()).rpc('paper_review_queue', { p_limit: Number(a.limit) || 50 });
    if (!queue.length) console.log('Nothing is waiting for review.');
    for (const q of queue) console.log(`${q.id}  ${q.path} ${q.subject} ${q.year ?? '?'}  still to check: ${q.missing.join(', ') || 'nothing'}  (${q.storagePath})`);
    return;
  }
  let source;
  if (a.manifest && a.dir) source = manifestSource(resolveDir(a.manifest), resolveDir(a.dir));
  else if (a['hnd-bank']) source = hndBankSource(resolveDir(a['hnd-bank']), { specialtyIds: a.specialty ? String(a.specialty).split(/[;,]/) : [] });
  else {
    console.log('Usage: node scripts/papers/import.mjs --manifest <file.csv|json> --dir <folder of PDFs> [--dry-run] [--report out.json]\n       node scripts/papers/import.mjs --hnd-bank <folder> [--specialty <official id>] [--dry-run]\n       node scripts/papers/import.mjs --queue');
    process.exitCode = 2;
    return;
  }
  const dryRun = !!a['dry-run'];
  const report = await runImport({ source, dryRun, client: dryRun ? null : supabaseClient(readEnv()), log: (l) => console.log(l) });
  for (const i of report.items) {
    if (i.problems.length) console.log(`✖ ${i.ref}${i.id ? ` [${i.id}]` : ''}\n    ${i.problems.join('\n    ')}`);
    for (const w of i.warnings) console.log(`! ${i.ref}: ${w}`);
  }
  const c = report.counts;
  console.log(`\n${dryRun ? 'Dry run: nothing was sent. ' : ''}${c.ok} ready, ${c.invalid} refused${dryRun ? '' : `, ${c.inserted} new, ${c.file_changed} with a new file, ${c.updated} updated, ${c.unchanged} unchanged, ${c.failed} failed`}.`);
  if (!dryRun && c.inserted + c.file_changed + c.updated > 0) console.log('Imported papers are NOT visible to students yet. Check each one, then run public.paper_review (see docs/backend-setup.md).');
  if (a.report) {
    writeFileSync(resolveDir(a.report), JSON.stringify(report, null, 2));
    console.log(`Report written to ${a.report}`);
  }
  process.exitCode = c.invalid + c.failed > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
