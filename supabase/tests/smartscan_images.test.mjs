// 0021: the private papers bucket also takes SmartScan's page pictures and diagram crops. Supabase's storage schema does not
// exist in plain Postgres, so a stand-in `storage.buckets` table is made here first.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
let db;
const bucket = async () => (await db.query("select public, allowed_mime_types from storage.buckets where id = 'boshplus-papers'")).rows[0];

before(async () => {
  db = new PGlite();
  await db.exec(`create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);`);
  await db.exec(read('0014_past_papers.sql'));
});
after(async () => db.close());

describe('the papers bucket', () => {
  it('takes PDFs only after 0014, then PDFs, PNG and JPEG after 0021, and stays private', async () => {
    assert.deepEqual((await bucket()).allowed_mime_types, ['application/pdf']);
    await db.exec(read('0021_smartscan_images.sql'));
    assert.deepEqual(await bucket(), { public: false, allowed_mime_types: ['application/pdf', 'image/jpeg', 'image/png'] });
    // Safe to run again, and keeps any other type someone added by hand.
    await db.exec("update storage.buckets set allowed_mime_types = array['application/pdf', 'image/webp'] where id = 'boshplus-papers'");
    await db.exec(read('0021_smartscan_images.sql'));
    assert.deepEqual((await bucket()).allowed_mime_types, ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
  });
});
