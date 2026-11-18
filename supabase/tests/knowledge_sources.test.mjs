// Migration 0028 (OpenStax and owner documents in the knowledge store), on a real in-process Postgres. npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const upsert = (doc, chunks = [{ heading: doc.title, body: 'Some text long enough to be a passage of the document.' }]) =>
  call('select public.kb_upsert_document($1::jsonb, $2::jsonb) as r', [JSON.stringify(doc), JSON.stringify(chunks)]);

const base = { lang: 'en', title: 'SYSCOHADA accounting', revision: null, qid: null, subjects: ['bts-accounting'], topics: [], summary: '', content_hash: 'hash-owner-aaaa' };

describe('0028: OpenStax and owner documents', () => {
  before(async () => {
    db = new PGlite();
    await db.exec(read('0027_knowledge.sql'));
    await db.exec(read('0028_kb_sources.sql'));
    await db.exec(read('0028_kb_sources.sql')); // safe to run twice
  });
  after(async () => db?.close());

  it('stores an owner document with no public address, lists it, and deletes it', async () => {
    const out = await upsert({ ...base, source: 'owner', external_id: 'abc123', url: null, licence: 'Used with permission', licence_url: null, attribution: 'SYSCOHADA accounting, course notes, used with permission' });
    assert.equal(out.changed, true);
    const list = await call('select public.kb_owner_documents() as r');
    assert.equal(list.length, 1);
    assert.equal(list[0].title, 'SYSCOHADA accounting');
    assert.equal(list[0].passages, 1);
    assert.deepEqual(list[0].subjects, ['bts-accounting']);
    const found = await call(`select public.kb_search('SYSCOHADA accounting', 'en', '["bts-accounting"]'::jsonb, 5) as r`);
    assert.equal(found[0].source, 'owner');
    assert.equal(await call('select public.kb_owner_document_delete($1) as r', [out.id]), true);
    assert.equal((await call('select public.kb_owner_documents() as r')).length, 0);
  });

  it('stores an OpenStax page but never deletes open-source articles through the owner function', async () => {
    const out = await upsert({ ...base, source: 'openstax', external_id: 'cce64fde:5f0710fe', title: 'Physics: Definitions of Physics', url: 'https://openstax.org/books/physics/pages/1-1-physics-definitions-and-applications', licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'OpenStax Physics', content_hash: 'hash-openstax-1' });
    assert.equal(await call('select public.kb_owner_document_delete($1) as r', [out.id]), false);
  });

  it('still refuses an unknown source, and a missing address on anything but an owner document', async () => {
    await assert.rejects(upsert({ ...base, source: 'blog', external_id: 'x1', url: 'https://x.test', licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'x' }));
    await assert.rejects(upsert({ ...base, source: 'wikipedia', external_id: 'x2', url: null, licence: 'CC BY-SA 4.0', licence_url: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: 'x', content_hash: 'hash-x2-aaaa' }));
  });
});
