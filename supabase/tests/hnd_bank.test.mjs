// The HND question bank migration, run on a real (in-process) Postgres. All papers here are SYNTHETIC test data.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0008_hnd_bank.sql', import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;

const doc = { id: 'doc_0123456789abcdef', filename: 'SYNTHETIC.pdf', sha256: 'a'.repeat(64), page_count: 3, status: 'verified', storage_path: 'sources/doc_0123456789abcdef.pdf' };
const exam = (id, year, extra = {}) => ({
  id, document_id: doc.id, schema_version: '1.0.0', authority: null, exam_title: null, exam_year: year, exam_session: null,
  specialty: 'SYNTHETIC Software Engineering (SWE)', specialty_codes: ['SWE'], subject: 'Synthetic Algorithms', subject_code: null, paper_number: '1',
  paper_type: null, duration: '3 hours', duration_minutes: 180, total_marks: 20, credit: null, language: 'en', general_instructions: ['Answer all'],
  sections: [], source_filename: 'SYNTHETIC.pdf', source_pages: [1], printed_page_count: null, question_count: 2, extraction_confidence: 0.9,
  review_status: 'verified', review_notes: null, fingerprint: `fp_${id}`, approved_by: 'admin', approved_at: '2026-10-15T00:00:00Z', ...extra,
});
const question = (examId, n, text, extra = {}) => ({
  id: `${examId}__q${n}`, exam_id: examId, position: n, section_id: null, question_number: String(n), label: `${n}.`, text, marks: 10, marks_text: null,
  question_type: 'short_answer', options: [], subquestions: [], diagrams: [], tables: [], formulas: [], unreadable: [], source_filename: 'SYNTHETIC.pdf',
  source_page: 1, source_pages: [1], extraction_confidence: 0.9, review_status: 'verified', review_flags: [], search_text: text, ...extra,
});
const publish = (e, qs, assets = []) =>
  call('select public.hnd_publish_exam($1::jsonb, $2::jsonb, $3::jsonb, $4::jsonb) as r', [JSON.stringify(doc), JSON.stringify(e), JSON.stringify(qs), JSON.stringify(assets)]);
const searchExams = (f = {}, limit = 20, cursor = null) => call('select public.hnd_search_exams($1::jsonb, $2, $3::jsonb) as r', [JSON.stringify(f), limit, cursor && JSON.stringify(cursor)]);
const searchQuestions = (f = {}, limit = 20, cursor = null) =>
  call('select public.hnd_search_questions($1::jsonb, $2, $3::jsonb) as r', [JSON.stringify(f), limit, cursor && JSON.stringify(cursor)]);

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('truncate public.hnd_documents, public.hnd_exams, public.hnd_questions, public.hnd_assets, public.hnd_pdf_requests cascade');
});

describe('the HND bank migration', () => {
  it('can be run twice without error', async () => {
    await db.exec(MIGRATION);
  });

  it('publishes an approved paper and serves it whole', async () => {
    const e = exam('hnd_2099_algo_01', 2099);
    const asset = { id: 'hnd_2099_algo_01__a1', exam_id: e.id, kind: 'diagram', caption: 'Figure 1', source_page: 1, bbox: [1, 2, 3, 4], width: 10, height: 10, sha256: 'b'.repeat(64), path: 'assets/x.png' };
    const r = await publish(e, [question(e.id, 1, 'Define an algorithm.'), question(e.id, 2, 'Sort the list.', { diagrams: [{ asset_id: asset.id, kind: 'diagram', caption: null, source_page: 1 }] })], [asset]);
    assert.deepEqual(r, { exam: e.id, questions: 2, assets: 1, duplicate_of: null });
    const got = await call('select public.hnd_get_exam($1) as r', [e.id]);
    assert.equal(got.exam.subject, 'Synthetic Algorithms');
    assert.deepEqual(got.questions.map((q) => q.question_text), ['Define an algorithm.', 'Sort the list.']);
    assert.equal(got.assets[0].id, asset.id);
    assert.equal(got.exam.approved_by, undefined, 'reviewer names stay private');
  });

  it('refuses papers or questions that are not verified', async () => {
    await assert.rejects(publish(exam('hnd_2099_a_01', 2099, { review_status: 'needs_review' }), [question('hnd_2099_a_01', 1, 'x')]), /only verified/);
    await assert.rejects(publish(exam('hnd_2099_a_01', 2099), [question('hnd_2099_a_01', 1, 'x', { review_status: 'needs_review' })]), /must belong/);
    await assert.rejects(publish(exam('hnd_2099_a_01', 2099), []), /at least one question/);
    await assert.rejects(publish(exam('hnd_2099_a_01', 2099), [question('hnd_other_01', 1, 'x')]), /must belong/);
  });

  it('publishing again replaces the paper without duplicates', async () => {
    const e = exam('hnd_2099_algo_01', 2099);
    await publish(e, [question(e.id, 1, 'Old one.'), question(e.id, 2, 'Old two.')]);
    await publish(e, [question(e.id, 1, 'Corrected one.')]);
    const got = await call('select public.hnd_get_exam($1) as r', [e.id]);
    assert.deepEqual(got.questions.map((q) => q.question_text), ['Corrected one.']);
    assert.equal(got.exam.question_count, 1);
    assert.equal((await db.query('select count(*)::int n from public.hnd_questions')).rows[0].n, 1);
  });

  it('warns when the same paper is already in the bank (and keeps both)', async () => {
    await publish(exam('hnd_2099_a_01', 2099, { fingerprint: 'same' }), [question('hnd_2099_a_01', 1, 'x')]);
    const r = await publish(exam('hnd_2099_b_02', 2099, { fingerprint: 'same' }), [question('hnd_2099_b_02', 1, 'x')]);
    assert.equal(r.duplicate_of, 'hnd_2099_a_01');
    assert.equal((await searchExams()).items.length, 2);
  });

  it('filters papers by specialty (name or code), subject, year range and paper', async () => {
    await publish(exam('hnd_2021_a_01', 2021), [question('hnd_2021_a_01', 1, 'x')]);
    await publish(exam('hnd_2023_a_01', 2023, { subject: 'Engineering  MATHEMATICS', specialty: 'Civil (CET)', specialty_codes: ['CET', 'UPL'] }), [question('hnd_2023_a_01', 1, 'x')]);
    await publish(exam('hnd_2025_a_01', 2025, { paper_number: '2' }), [question('hnd_2025_a_01', 1, 'x')]);
    const ids = async (f) => (await searchExams(f)).items.map((e) => e.id);
    assert.deepEqual(await ids({}), ['hnd_2025_a_01', 'hnd_2023_a_01', 'hnd_2021_a_01'], 'newest first');
    assert.deepEqual(await ids({ specialty: 'upl' }), ['hnd_2023_a_01'], 'by code, any capitals');
    assert.deepEqual(await ids({ specialty: 'software engineering' }), ['hnd_2025_a_01', 'hnd_2021_a_01'], 'by name');
    assert.deepEqual(await ids({ subject: 'engineering mathematics' }), ['hnd_2023_a_01']);
    assert.deepEqual(await ids({ yearFrom: 2022, yearTo: 2025 }), ['hnd_2025_a_01', 'hnd_2023_a_01']);
    assert.deepEqual(await ids({ year: 2021 }), ['hnd_2021_a_01']);
    assert.deepEqual(await ids({ paperNumber: '2' }), ['hnd_2025_a_01']);
    const facets = await call('select public.hnd_facets() as r');
    assert.deepEqual(facets.years, [2025, 2023, 2021]);
    assert.ok(facets.specialties.some((s) => s.name === 'Civil (CET)' && s.codes.includes('UPL')));
  });

  it('pages through papers and questions without repeats or gaps', async () => {
    for (let y = 2010; y < 2017; y++) {
      const id = `hnd_${y}_a_01`;
      await publish(exam(id, y), [question(id, 1, `q1 ${y}`), question(id, 2, `q2 ${y}`), question(id, 3, `q3 ${y}`)]);
    }
    const seen = [];
    let cursor = null;
    do {
      const page = await searchExams({}, 3, cursor);
      seen.push(...page.items.map((e) => e.year));
      cursor = page.next;
    } while (cursor);
    assert.deepEqual(seen, [2016, 2015, 2014, 2013, 2012, 2011, 2010]);

    const qs = [];
    cursor = null;
    do {
      const page = await searchQuestions({ yearFrom: 2014 }, 4, cursor);
      assert.ok(page.items.length <= 4);
      qs.push(...page.items.map((q) => q.text));
      cursor = page.next;
    } while (cursor);
    assert.equal(qs.length, 9);
    assert.equal(new Set(qs).size, 9);
    assert.deepEqual(qs.slice(0, 4), ['q1 2016', 'q2 2016', 'q3 2016', 'q1 2015']);
  });

  it('caps a page at 50', async () => {
    const id = 'hnd_2020_a_01';
    await publish(exam(id, 2020), Array.from({ length: 60 }, (_, i) => question(id, i + 1, `q${i + 1}`)));
    const page = await searchQuestions({}, 1000);
    assert.equal(page.items.length, 50);
    assert.ok(page.next);
  });

  it('searches question words and returns where each question came from', async () => {
    await publish(exam('hnd_2022_a_01', 2022), [question('hnd_2022_a_01', 1, 'Explain the OSI model.'), question('hnd_2022_a_01', 2, 'Define recursion.')]);
    const page = await searchQuestions({ q: 'osi' });
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0].exam.year, 2022);
    assert.equal(page.items[0].number, '1');
  });

  it('gets questions by id in the order asked, leaving out unknown ones', async () => {
    await publish(exam('hnd_2022_a_01', 2022), [question('hnd_2022_a_01', 1, 'one'), question('hnd_2022_a_01', 2, 'two')]);
    const got = await call('select public.hnd_get_questions($1) as r', [['hnd_2022_a_01__q2', 'nope', 'hnd_2022_a_01__q1']]);
    assert.deepEqual(got.map((g) => g.question.question_text), ['two', 'one']);
    assert.equal(got[0].exam.exam_year, 2022);
  });

  it('unpublishing removes the paper and its questions', async () => {
    await publish(exam('hnd_2022_a_01', 2022), [question('hnd_2022_a_01', 1, 'one')]);
    assert.equal(await call('select public.hnd_unpublish_exam($1) as r', ['hnd_2022_a_01']), true);
    assert.equal(await call('select public.hnd_get_exam($1) as r', ['hnd_2022_a_01']), null);
    assert.equal((await db.query('select count(*)::int n from public.hnd_questions')).rows[0].n, 0);
  });

  it('remembers generated PDFs once and forgets a deleted account', async () => {
    const id = 'c'.repeat(64);
    await db.query('select public.hnd_pdf_put($1, $2, $3, $4::jsonb, $5, $6)', [id, 'user_1', 'original', '{}', 'generated/x.pdf', 4]);
    await db.query('select public.hnd_pdf_put($1, $2, $3, $4::jsonb, $5, $6)', [id, 'user_1', 'original', '{}', 'generated/y.pdf', 9]);
    assert.deepEqual(await call('select public.hnd_pdf_get($1) as r', [id]), { path: 'generated/x.pdf', pages: 4 });
    assert.equal(await call('select public.hnd_pdf_delete_user($1) as r', ['user_1']), 1);
  });
});
