// The past-paper library migration, run on a real (in-process) Postgres. All papers here are SYNTHETIC test data.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0014_past_papers.sql', import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;

let n = 0;
const hex = (len, seed) => (seed.toString(16).padStart(8, '0').repeat(Math.ceil(len / 8))).slice(0, len);
const paper = (id, extra = {}) => {
  n += 1;
  return {
    id, academic_path: 'GCE_OL', subject_id: 'ol-math', subject_name: 'Mathematics', subject_code: '0570', specialty_ids: [], exam_year: 2099,
    exam_session: 'June', paper_number: '1', kind: 'question_paper', language: 'en', title: `SYNTHETIC Mathematics Paper 1 ${id}`, description: null,
    page_count: 8, bytes: 120000, sha256: hex(64, n * 7919), md5: hex(32, n * 104729), storage_path: `papers/${id.replace(/^pp_/, '')}.pdf`,
    access: 'premium', source: 'manual', source_ref: null, ...extra,
  };
};
const upsert = (p) => call('select public.paper_upsert($1::jsonb) as r', [JSON.stringify(p)]);
const CHECKED = { level: true, subject: true, year: true };
const publish = (id, rights = 'own') => call("select public.paper_review($1, 'publish', 'tester', $2::jsonb, $3, 'synthetic') as r", [id, JSON.stringify(CHECKED), rights]);
const search = (path, f = {}, limit = 20, cursor = null) => call('select public.paper_search($1, $2::jsonb, $3, $4::jsonb) as r', [path, JSON.stringify(f), limit, cursor && JSON.stringify(cursor)]);

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.past_papers, public.past_paper_downloads cascade');
});

describe('the past-paper library migration', () => {
  it('can be run twice without error', async () => {
    await db.exec(MIGRATION);
  });

  it('imports a paper as needs_review, never published', async () => {
    assert.deepEqual(await upsert(paper('pp_test_a')), { id: 'pp_test_a', action: 'inserted', version: 1, status: 'needs_review' });
    assert.deepEqual((await search('GCE_OL')).items, [], 'an unchecked paper is not shown');
    await assert.rejects(upsert(paper('pp_test_b', { status: 'published' })), /cannot publish/);
  });

  it('refuses to publish until level, subject, year and rights are checked', async () => {
    await upsert(paper('pp_test_a'));
    await assert.rejects(call("select public.paper_review('pp_test_a', 'publish', 'tester', '{}'::jsonb, 'own') as r"), /past_papers_publish_checked/);
    await assert.rejects(call("select public.paper_review('pp_test_a', 'publish', 'tester', $1::jsonb, null) as r", [JSON.stringify(CHECKED)]), /past_papers_publish_checked/, 'rights unknown');
    await assert.rejects(call("select public.paper_review('pp_test_a', 'publish', '', $1::jsonb, 'own') as r", [JSON.stringify(CHECKED)]), /who checked/);
    assert.equal((await publish('pp_test_a')).status, 'published');
    assert.equal((await search('GCE_OL')).items.length, 1);
  });

  it('refuses a GCE paper with no subject id and an undated paper', async () => {
    await upsert(paper('pp_test_a', { subject_id: null }));
    await assert.rejects(publish('pp_test_a'), /past_papers_publish_checked/);
    await upsert(paper('pp_test_b', { exam_year: null }));
    await assert.rejects(publish('pp_test_b'), /past_papers_publish_checked/);
  });

  it('shows a path only its own papers, and never the storage path', async () => {
    await upsert(paper('pp_test_ol'));
    await upsert(paper('pp_test_al', { academic_path: 'GCE_AL', subject_id: 'al-math', subject_name: 'Pure Mathematics with Mechanics', subject_code: '0765' }));
    await publish('pp_test_ol');
    await publish('pp_test_al');
    const ol = await search('GCE_OL');
    assert.deepEqual(ol.items.map((p) => p.id), ['pp_test_ol']);
    assert.equal(ol.items[0].storagePath, undefined);
    assert.equal(ol.items[0].md5.length, 32);
    assert.deepEqual((await search('GCE_AL')).items.map((p) => p.id), ['pp_test_al']);
    assert.equal(await call("select public.paper_get('GCE_AL', 'pp_test_ol') as r"), null, 'another path\'s paper is not found');
    const got = await call("select public.paper_get('GCE_OL', 'pp_test_ol') as r");
    assert.equal(got.storagePath, 'papers/test_ol.pdf');
  });

  it('pages 20 at a time, newest year first, without repeats', async () => {
    for (let i = 0; i < 45; i++) {
      const id = `pp_test_${String(i).padStart(2, '0')}`;
      await upsert(paper(id, { exam_year: 2000 + (i % 9) }));
      await publish(id);
    }
    const seen = [];
    let cursor = null;
    let pages = 0;
    do {
      const page = await search('GCE_OL', {}, 20, cursor);
      seen.push(...page.items);
      cursor = page.next;
      pages += 1;
    } while (cursor);
    assert.equal(pages, 3);
    assert.equal(seen.length, 45);
    assert.equal(new Set(seen.map((p) => p.id)).size, 45);
    const years = seen.map((p) => p.year);
    assert.deepEqual(years, [...years].sort((a, b) => b - a));
    assert.equal((await search('GCE_OL', {}, 40)).items.length, 40);
    assert.equal((await search('GCE_OL', {}, 500)).items.length, 45, 'a page is capped at 50, and there are only 45');
  });

  it('filters by subject, year, kind, access and words, and HND by specialty', async () => {
    await upsert(paper('pp_test_m2020', { exam_year: 2020 }));
    await upsert(paper('pp_test_m2021', { exam_year: 2021, kind: 'marking_scheme', title: 'SYNTHETIC Mathematics Marking Guide', access: 'free' }));
    await upsert(paper('pp_test_p2021', { exam_year: 2021, subject_id: 'ol-physics', subject_name: 'Physics', subject_code: '0580', title: 'SYNTHETIC Physics Paper 2' }));
    for (const id of ['pp_test_m2020', 'pp_test_m2021', 'pp_test_p2021']) await publish(id);
    const ids = async (f) => (await search('GCE_OL', f)).items.map((p) => p.id).sort();
    assert.deepEqual(await ids({ subject: 'ol-math' }), ['pp_test_m2020', 'pp_test_m2021']);
    assert.deepEqual(await ids({ year: 2021 }), ['pp_test_m2021', 'pp_test_p2021']);
    assert.deepEqual(await ids({ yearFrom: 2021, yearTo: 2030 }), ['pp_test_m2021', 'pp_test_p2021']);
    assert.deepEqual(await ids({ kind: 'marking_scheme' }), ['pp_test_m2021']);
    assert.deepEqual(await ids({ access: 'free' }), ['pp_test_m2021']);
    assert.deepEqual(await ids({ q: 'physics' }), ['pp_test_p2021']);
    assert.deepEqual(await ids({ q: 'Marking Gui' }), ['pp_test_m2021'], 'part of a title');
    assert.deepEqual(await ids({ q: '0580' }), ['pp_test_p2021'], 'a subject code');
    assert.deepEqual(await ids({ q: '100%_' }), [], 'wildcards are not wildcards');

    await upsert(paper('pp_test_hnd_swe', { academic_path: 'HND', subject_id: null, subject_name: 'Algorithms', subject_code: 'SWE301', specialty_ids: ['hnd-software-engineering'] }));
    await upsert(paper('pp_test_hnd_all', { academic_path: 'HND', subject_id: null, subject_name: 'Law', subject_code: null, specialty_ids: [] }));
    await upsert(paper('pp_test_hnd_acc', { academic_path: 'HND', subject_id: null, subject_name: 'Accounting', subject_code: null, specialty_ids: ['hnd-accountancy'] }));
    for (const id of ['pp_test_hnd_swe', 'pp_test_hnd_all', 'pp_test_hnd_acc']) await publish(id);
    const hnd = async (f) => (await search('HND', f)).items.map((p) => p.id).sort();
    assert.deepEqual(await hnd({ specialty: 'hnd-software-engineering' }), ['pp_test_hnd_all', 'pp_test_hnd_swe'], 'own programme plus papers for everyone');
    assert.equal((await hnd({})).length, 3);
  });

  it('lists what the filter chips can offer, per path', async () => {
    await upsert(paper('pp_test_a', { exam_year: 2020 }));
    await upsert(paper('pp_test_b', { exam_year: 2022, subject_id: 'ol-physics', subject_name: 'Physics', subject_code: '0580', language: 'fr' }));
    await upsert(paper('pp_test_c', { exam_year: 2023 }));
    await publish('pp_test_a');
    await publish('pp_test_b');
    const f = await call("select public.paper_facets('GCE_OL') as r");
    assert.equal(f.total, 2, 'unpublished papers are not counted');
    assert.deepEqual(f.subjects, [{ id: 'ol-math', name: 'Mathematics', code: '0570', papers: 1 }, { id: 'ol-physics', name: 'Physics', code: '0580', papers: 1 }]);
    assert.deepEqual(f.years, [2022, 2020]);
    assert.deepEqual(f.languages, ['en', 'fr']);
    assert.equal((await call("select public.paper_facets('BTS') as r")).total, 0);
  });

  it('a changed file goes back to review with a new version; a changed year too', async () => {
    const p = paper('pp_test_a');
    await upsert(p);
    await publish('pp_test_a');
    assert.equal((await upsert(p)).action, 'unchanged');
    assert.deepEqual(await upsert({ ...p, description: 'Two pages, clean scan' }), { id: 'pp_test_a', action: 'updated', version: 1, status: 'published' }, 'a description change keeps it published');

    const changed = await upsert({ ...p, sha256: 'f'.repeat(64), md5: 'e'.repeat(32), bytes: 99, storage_path: 'papers/test_a.ffff.pdf' });
    assert.deepEqual(changed, { id: 'pp_test_a', action: 'file_changed', version: 2, status: 'needs_review', replacedPath: 'papers/test_a.pdf' });
    assert.deepEqual(await call("select public.paper_import_state(array['pp_test_a', 'pp_nope']) as r"), [{ id: 'pp_test_a', sha256: 'f'.repeat(64), storagePath: 'papers/test_a.ffff.pdf', status: 'needs_review' }]);
    assert.equal((await search('GCE_OL')).items.length, 0);
    await publish('pp_test_a');
    assert.equal((await search('GCE_OL')).items[0].version, 2);

    const moved = await upsert({ ...p, sha256: 'f'.repeat(64), md5: 'e'.repeat(32), bytes: 99, storage_path: 'papers/test_a.ffff.pdf', exam_year: 2098 });
    assert.equal(moved.status, 'needs_review', 'the year that was checked is no longer the year');
  });

  it('never stores the same file twice', async () => {
    const p = paper('pp_test_a');
    await upsert(p);
    await assert.rejects(upsert({ ...paper('pp_test_b'), sha256: p.sha256 }), /already in the library as pp_test_a/);
  });

  it('tells a phone which downloaded papers are gone or newer', async () => {
    await upsert(paper('pp_test_a'));
    await upsert(paper('pp_test_b'));
    await publish('pp_test_a');
    await publish('pp_test_b');
    await call("select public.paper_withdraw('pp_test_b', 'synthetic') as r");
    const r = await call("select public.paper_check('GCE_OL', array['pp_test_a', 'pp_test_b', 'pp_nope']) as r");
    assert.deepEqual(r.map((x) => [x.id, x.status]), [['pp_test_a', 'published'], ['pp_test_b', 'gone'], ['pp_nope', 'gone']]);
    assert.equal(r[0].version, 1);
    assert.equal((await call("select public.paper_check('GCE_AL', array['pp_test_a']) as r"))[0].status, 'gone', 'another path');
  });

  it('logs downloads and forgets them with the account', async () => {
    await upsert(paper('pp_test_a'));
    await publish('pp_test_a');
    await call("select public.paper_log_download('user_test_1', 'pp_test_a') as r");
    await call("select public.paper_log_download('user_test_1', 'pp_test_a') as r");
    await call("select public.paper_log_download('user_test_2', 'pp_test_a') as r");
    assert.equal(await call("select public.paper_delete_user('user_test_1') as r"), 2);
    assert.equal(await call('select count(*)::int as r from public.past_paper_downloads'), 1);
  });

  it('lists the review queue with what is still missing', async () => {
    await upsert(paper('pp_test_a'));
    await upsert(paper('pp_test_b'));
    await publish('pp_test_b');
    const q = await call('select public.paper_review_queue(10) as r');
    assert.deepEqual(q.map((x) => [x.id, x.missing]), [['pp_test_a', ['level', 'subject', 'year', 'rights']]]);
    await call("select public.paper_review('pp_test_a', 'reject', 'tester', '{}'::jsonb, null, 'blurred') as r");
    assert.deepEqual(await call('select public.paper_review_queue(10) as r'), []);
  });
});

describe('direct access from the Supabase roles', () => {
  // A small stand-in for Supabase: its two client roles and the storage tables. The migration must lock them out.
  let sb;
  before(async () => {
    sb = new PGlite();
    await sb.exec(`
      create role anon nologin; create role authenticated nologin;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage, public to anon, authenticated;
      grant select, insert, update, delete on storage.objects to anon, authenticated;
      -- A careless broad policy, as someone might add later for another bucket.
      create policy "anyone reads anything" on storage.objects for all to anon, authenticated using (true) with check (true);
      insert into storage.objects values ('boshplus-papers', 'papers/secret.pdf'), ('avatars', 'a.png');`);
    await sb.exec(MIGRATION);
    await sb.exec(MIGRATION);
  });
  after(async () => {
    await sb.close();
  });

  const as = async (role, sql) => {
    await sb.exec(`set role ${role}`);
    try {
      return await sb.query(sql);
    } finally {
      await sb.exec('reset role');
    }
  };

  it('makes a private, PDF-only bucket', async () => {
    const { rows } = await sb.query("select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'boshplus-papers'");
    assert.deepEqual(rows, [{ public: false, file_size_limit: 104857600, allowed_mime_types: ['application/pdf'] }]);
  });

  it('hides the bucket from both roles even under a broad policy', async () => {
    for (const role of ['anon', 'authenticated']) {
      const { rows } = await as(role, 'select bucket_id, name from storage.objects order by 1');
      assert.deepEqual(rows, [{ bucket_id: 'avatars', name: 'a.png' }], role);
      await assert.rejects(as(role, "insert into storage.objects values ('boshplus-papers', 'papers/x.pdf')"), /row-level security/, role);
      const del = await as(role, "delete from storage.objects where bucket_id = 'boshplus-papers'");
      assert.equal(del.affectedRows, 0, role);
    }
    assert.equal((await sb.query("select count(*)::int c from storage.objects where bucket_id = 'boshplus-papers'")).rows[0].c, 1);
  });

  it('keeps both roles out of the tables and the functions', async () => {
    await sb.exec("select public.paper_upsert('" + JSON.stringify(paper('pp_test_rls')).replace(/'/g, "''") + "'::jsonb)");
    for (const role of ['anon', 'authenticated']) {
      await assert.rejects(as(role, 'select * from public.past_papers'), /permission denied/, role);
      await assert.rejects(as(role, "select public.paper_search('GCE_OL')"), /permission denied/, role);
      await assert.rejects(as(role, "select public.paper_review('pp_test_rls', 'reject', 'x')"), /permission denied/, role);
    }
    // Even if someone grants the table later, the restrictive policy still shows nothing.
    await sb.exec('grant select on public.past_papers to authenticated');
    try {
      assert.equal((await as('authenticated', 'select count(*)::int c from public.past_papers')).rows[0].c, 0);
    } finally {
      await sb.exec('revoke select on public.past_papers from authenticated');
    }
  });
});
