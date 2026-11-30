// Migration 0029 (reading lessons a page at a time), run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;
const page = (status, beforeId, limit = 200) => call('select public.kb_lessons_page($1, $2, $3) as r', [status, beforeId, limit]);

const APPROVED = 450;

before(async () => {
  db = new PGlite();
  await db.exec(read('0027_knowledge.sql'));
  await db.exec(read('0029_kb_lessons_page.sql'));
  // 450 approved lessons and 30 drafts, more than the 200 the older kb_lessons_list could ever return.
  await db.exec(`
    insert into public.kb_lessons (subject_id, topic, level, lang, version, status, content, content_hash)
    select 'al-bio', 'Topic ' || g, 'A Level', 'en', 1, 'approved', jsonb_build_object('title', 'Topic ' || g), 'approved-hash-' || g
    from generate_series(1, ${APPROVED}) g;
    insert into public.kb_lessons (subject_id, topic, level, lang, version, status, content, content_hash)
    select 'al-bio', 'Draft ' || g, 'A Level', 'en', 1, 'draft', jsonb_build_object('title', 'Draft ' || g), 'draft-hash-' || g
    from generate_series(1, 30) g;
  `);
});
after(async () => {
  await db.close();
});

describe('0029 kb_lessons_page', () => {
  it('returns every approved lesson, newest first, a page of at most 200 at a time', async () => {
    const seen = [];
    let cursor = null;
    for (let i = 0; i < 10; i++) {
      const rows = await page('approved', cursor);
      assert.ok(rows.length <= 200);
      seen.push(...rows);
      if (rows.length < 200) break;
      cursor = Math.min(...rows.map((r) => r.id));
    }
    assert.equal(seen.length, APPROVED);
    assert.equal(new Set(seen.map((r) => r.id)).size, APPROVED);
    assert.ok(seen.every((r) => r.status === 'approved'));
    // Newest first across pages, with no lesson repeated at a page boundary.
    assert.deepEqual(seen.map((r) => r.id), [...seen.map((r) => r.id)].sort((a, b) => b - a));
  });

  it('keeps the shape of kb_lessons_list, so the server reads both the same way', async () => {
    const [row] = await page('approved', null, 1);
    assert.deepEqual(Object.keys(row).sort(), ['content', 'createdAt', 'id', 'lang', 'level', 'quality', 'sources', 'status', 'subjectId', 'topic', 'version']);
    const [old] = await call("select public.kb_lessons_list('approved', 1) as r");
    assert.deepEqual(Object.keys(old).sort(), Object.keys(row).sort());
  });

  it('filters by status, and reads drafts the same way', async () => {
    const drafts = await page('draft', null);
    assert.equal(drafts.length, 30);
    assert.ok(drafts.every((r) => r.status === 'draft'));
  });

  it('never returns more than 200 at once, whatever is asked', async () => {
    assert.equal((await page('approved', null, 5000)).length, 200);
    assert.equal((await page('approved', null, 0)).length, 1);
  });

  it('is what was missing: the older function stops at 200', async () => {
    assert.equal((await call("select public.kb_lessons_list('approved', 200) as r")).length, 200);
  });
});
