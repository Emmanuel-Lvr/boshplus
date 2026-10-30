// The past-paper import tool, end to end against a real (in-process) Postgres running 0014. All papers are SYNTHETIC.
// Run with:  npm run test:papers
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { loadCatalog, readSubjects } from './catalog.mjs';
import { runImport } from './import.mjs';
import { parseCsv, paperId, pdfFacts, validateMeta } from './manifest.mjs';
import { hndBankSource, manifestSource } from './sources.mjs';

const catalog = loadCatalog();
const pdf = (label, pages = 2) =>
  Buffer.from(`%PDF-1.4\n% SYNTHETIC ${label}\n${Array.from({ length: pages }, (_, i) => `${i + 3} 0 obj << /Type /Page /Parent 2 0 R >> endobj\n`).join('')}2 0 obj << /Type /Pages /Count ${pages} >> endobj\ntrailer << >>\n%%EOF\n`, 'latin1');

let dir;
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'papers-import-'));
});
after(() => rmSync(dir, { recursive: true, force: true }));

describe('reading metadata', () => {
  it('reads CSV with quotes, commas and blank lines', () => {
    const rows = parseCsv('﻿file,title,description\r\na.pdf,"Maths, Paper 1","He said ""hi"""\r\n\r\nb.pdf,,\n');
    assert.deepEqual(rows, [{ file: 'a.pdf', title: 'Maths, Paper 1', description: 'He said "hi"' }, { file: 'b.pdf', title: '', description: '' }]);
  });

  it('reads the app\'s own subject catalogue and specialty ids', () => {
    assert.deepEqual(catalog.subjects.get('ol-math'), { path: 'GCE_OL', code: '570', name: 'Mathematics' });
    assert.equal(catalog.subjects.get('hnd-swe-law')?.path, 'HND');
    assert.equal(catalog.specialties.get('hnd-computer-engineering-software-engineering')?.path, 'HND');
    // Every subject line in the catalogue is read (a change of layout there must not silently drop subjects here).
    const lines = readFileSync(new URL('../../src/academic/subjects.ts', import.meta.url), 'utf8').match(/^\s*\{ id: '[a-z0-9-]+'/gm);
    assert.equal(readSubjects().size, lines.length);
    assert.ok(lines.length > 40);
  });

  it('accepts a clean GCE row and fills what the catalogue knows', () => {
    const { meta, problems } = validateMeta({ path: 'gce_ol', subject_id: 'ol-math', year: '2023', session: 'June', paper_number: '1', access: 'free' }, catalog);
    assert.deepEqual(problems, []);
    assert.equal(meta.subject_name, 'Mathematics');
    assert.equal(meta.subject_code, '0570');
    assert.equal(meta.title, 'GCE O Level Mathematics 2023 Paper 1');
    assert.equal(meta.id, 'pp_gceol_ol-math_2023_june_p1');
    assert.equal(paperId({ ...meta, kind: 'marking_scheme', language: 'fr' }), 'pp_gceol_ol-math_2023_june_p1_marking-scheme_fr');
  });

  it('refuses what is not clearly right', () => {
    const bad = (row) => validateMeta(row, catalog).problems.join(' | ');
    assert.match(bad({ path: 'GCE_OL', year: '2023', subject_name: 'Maths' }), /need a subject_id/);
    assert.match(bad({ path: 'GCE_AL', subject_id: 'ol-math', year: '2023' }), /belongs to GCE_OL/);
    assert.match(bad({ path: 'GCE_OL', subject_id: 'ol-nope', year: '2023' }), /not in the app's subject catalogue/);
    assert.match(bad({ path: 'GCE_OL', subject_id: 'ol-math', year: '20' }), /not a real exam year/);
    assert.match(bad({ path: 'GCE_OL', subject_id: 'ol-math', year: String(new Date().getUTCFullYear() + 3) }), /not a real exam year/);
    assert.match(bad({ path: 'HND', subject_name: 'Law', year: '2022', specialty_ids: 'hnd-made-up' }), /not an official HND specialty/);
    assert.match(bad({ path: 'HND', subject_name: 'Law', year: '2022', specialty_ids: 'bts-genie-logiciel' }), /belongs to BTS/);
    assert.match(bad({ path: 'MARS', subject_name: 'Law', year: '2022' }), /path must be one of/);
    assert.match(bad({ path: 'GCE_OL', subject_id: 'ol-math', year: '2023', kind: 'answers' }), /kind must be/);
    assert.match(bad({ path: 'GCE_OL', subject_id: 'ol-math', year: '2023', access: 'paid' }), /access must be/);
  });

  it('warns when a printed code differs from the catalogue\'s unverified one', () => {
    const { warnings, problems } = validateMeta({ path: 'GCE_OL', subject_id: 'ol-math', year: '2023', subject_code: '0571' }, catalog);
    assert.deepEqual(problems, []);
    assert.match(warnings[0], /differs from the catalogue/);
    assert.deepEqual(validateMeta({ path: 'GCE_OL', subject_id: 'ol-math', year: '2023', subject_code: '0570' }, catalog).warnings, []);
  });

  it('checks the file is a whole PDF and counts its pages', () => {
    assert.deepEqual(pdfFacts(pdf('a', 3)).problems, []);
    assert.equal(pdfFacts(pdf('a', 3)).pages, 3);
    assert.match(pdfFacts(Buffer.from('<html>not a pdf</html>')).problems.join(), /not a PDF/);
    assert.match(pdfFacts(Buffer.from('%PDF-1.4\n1 0 obj')).problems.join(), /cut off/);
    assert.match(pdfFacts(Buffer.alloc(0)).problems.join(), /empty/);
    assert.equal(pdfFacts(pdf('a')).md5.length, 32);
  });
});

describe('a dry run', () => {
  it('reports every problem and sends nothing', async () => {
    const d = join(dir, 'dry');
    mkdirSync(d);
    writeFileSync(join(d, 'a.pdf'), pdf('a'));
    writeFileSync(join(d, 'a-copy.pdf'), pdf('a'));
    writeFileSync(join(d, 'b.pdf'), pdf('b'));
    writeFileSync(join(d, 'notes.pdf'), 'just text');
    writeFileSync(join(d, 'm.csv'), [
      'file,path,subject_id,subject_name,year,paper_number',
      'a.pdf,GCE_OL,ol-math,,2023,1',
      'a-copy.pdf,GCE_OL,ol-math,,2022,1',
      'b.pdf,GCE_OL,ol-math,,2023,1',
      'notes.pdf,GCE_OL,ol-physics,,2023,2',
      '../../etc/passwd,GCE_OL,ol-math,,2021,1',
      'missing.pdf,GCE_OL,ol-math,,2020,1',
    ].join('\n'));
    const report = await runImport({ source: manifestSource(join(d, 'm.csv'), d), dryRun: true });
    assert.equal(report.counts.ok, 1);
    assert.equal(report.counts.invalid, 5);
    const problems = Object.fromEntries(report.items.map((i) => [i.ref.split(' (')[0], i.problems.join(' | ')]));
    assert.match(problems['m.csv row 3'], /the same file as m.csv row 2/);
    assert.match(problems['m.csv row 4'], /same paper as m.csv row 2/);
    assert.match(problems['m.csv row 5'], /not a PDF/);
    assert.match(problems['m.csv row 6'], /no PDF file/);
    assert.match(problems['m.csv row 7'], /file not found/);
  });
});

describe('importing into the database', () => {
  let db;
  let bucket;
  let calls;
  const client = {
    rpc: async (fn, args) => {
      calls.push(fn);
      const [name, val] = Object.entries(args)[0];
      const cast = name === 'p_ids' ? 'text[]' : 'jsonb';
      return (await db.query(`select public.${fn}($1::${cast}) as r`, [cast === 'jsonb' ? JSON.stringify(val) : val])).rows[0].r;
    },
    upload: async (path, bytes) => {
      calls.push(`upload ${path}`);
      bucket.set(path, bytes);
    },
    remove: async (path) => {
      calls.push(`remove ${path}`);
      bucket.delete(path);
    },
  };
  before(async () => {
    db = new PGlite();
    await db.exec(readFileSync(new URL('../../supabase/migrations/0014_past_papers.sql', import.meta.url), 'utf8'));
    bucket = new Map();
  });
  after(async () => db.close());

  it('uploads and records papers as needs_review, and publishes none', async () => {
    const d = join(dir, 'real');
    mkdirSync(d);
    writeFileSync(join(d, 'm.pdf'), pdf('maths'));
    writeFileSync(join(d, 'p.pdf'), pdf('physics', 5));
    writeFileSync(join(d, 'm.csv'), 'file,path,subject_id,year,paper_number,access\nm.pdf,GCE_OL,ol-math,2023,1,free\np.pdf,GCE_OL,ol-physics,2023,2,premium\n');
    calls = [];
    const report = await runImport({ source: manifestSource(join(d, 'm.csv'), d), dryRun: false, client });
    assert.deepEqual([report.counts.inserted, report.counts.invalid, report.counts.failed], [2, 0, 0]);
    assert.equal(bucket.size, 2);
    assert.deepEqual(calls.filter((c) => !c.startsWith('upload')), ['paper_import_state', 'paper_upsert', 'paper_upsert']);
    const rows = (await db.query("select id, status, access, page_count, storage_path from public.past_papers order by id")).rows;
    assert.deepEqual(rows.map((r) => [r.id, r.status, r.access, r.page_count]), [['pp_gceol_ol-math_2023_p1', 'needs_review', 'free', 2], ['pp_gceol_ol-physics_2023_p2', 'needs_review', 'premium', 5]]);
    assert.ok(bucket.has(rows[0].storage_path));
    assert.deepEqual((await db.query("select public.paper_search('GCE_OL') as r")).rows[0].r.items, [], 'students see nothing yet');

    // Running it again sends no file and changes nothing.
    calls = [];
    const again = await runImport({ source: manifestSource(join(d, 'm.csv'), d), dryRun: false, client });
    assert.equal(again.counts.unchanged, 2);
    assert.equal(calls.filter((c) => c.startsWith('upload')).length, 0);

    // A corrected scan: a new file under a new name, the old one deleted, and back to review.
    await db.query("select public.paper_review('pp_gceol_ol-math_2023_p1', 'publish', 'tester', '{\"level\": true, \"subject\": true, \"year\": true}'::jsonb, 'own', 'synthetic')");
    writeFileSync(join(d, 'm.pdf'), pdf('maths corrected'));
    calls = [];
    const fixed = await runImport({ source: manifestSource(join(d, 'm.csv'), d), dryRun: false, client });
    assert.equal(fixed.counts.file_changed, 1);
    assert.ok(calls.some((c) => c === `remove ${rows[0].storage_path}`));
    assert.equal(bucket.size, 2);
    const after1 = (await db.query("select status, version from public.past_papers where id = 'pp_gceol_ol-math_2023_p1'")).rows[0];
    assert.deepEqual(after1, { status: 'needs_review', version: 2 });
  });
});

describe('the HND bank source (for later)', () => {
  it('turns a re-typeset paper and its exam row into a candidate that waits for review', async () => {
    const d = join(dir, 'hnd');
    mkdirSync(d);
    writeFileSync(join(d, 'hnd_2099_synthetic_01.pdf'), pdf('hnd'));
    writeFileSync(join(d, 'hnd_2099_synthetic_01.json'), JSON.stringify({ exam_year: 2024, subject: 'Synthetic Algorithms', paper_number: '1', language: 'en' }));
    const report = await runImport({ source: hndBankSource(d, { specialtyIds: ['hnd-computer-engineering-software-engineering'] }), dryRun: true });
    assert.deepEqual(report.items[0].problems, []);
    assert.equal(report.items[0].title, 'HND Synthetic Algorithms 2024 Paper 1 (re-typeset)');
    const [c] = [...hndBankSource(d).candidates()];
    assert.equal(c.row.source, 'hnd_bank');
    assert.equal(c.row.source_ref, 'hnd_2099_synthetic_01');
  });
});
