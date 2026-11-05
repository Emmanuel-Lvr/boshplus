// SmartScan (0020) on top of the library (0014), on a real (in-process) Postgres. SYNTHETIC data only.
// Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const read = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
let db;
const call = async (fn, ...args) => {
  const marks = args.map((a, i) => (a !== null && typeof a === 'object' && !Array.isArray(a) ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(',');
  const values = args.map((a) => (a !== null && typeof a === 'object' && !Array.isArray(a) ? JSON.stringify(a) : a));
  return (await db.query(`select public.${fn}(${marks}) as r`, values)).rows[0].r;
};
const rows = async (sql, args = []) => (await db.query(sql, args)).rows;

let n = 0;
const hex = (len, seed) => seed.toString(16).padStart(8, '0').repeat(Math.ceil(len / 8)).slice(0, len);
const paper = (id, extra = {}) => {
  n += 1;
  return {
    id, academic_path: 'GCE_AL', subject_id: 'al-math', subject_name: 'Synthetic Mathematics', subject_code: null, specialty_ids: [], exam_year: 2099,
    exam_session: null, paper_number: '2', kind: 'question_paper', language: 'en', title: `SYNTHETIC ${id}`, description: null, page_count: 3,
    bytes: 5000, sha256: hex(64, n * 7919), md5: hex(32, n * 104729), storage_path: `papers/${id.slice(3)}.pdf`, access: 'free', source: 'manual', ...extra,
  };
};
const add = async (id, extra = {}, publish = true) => {
  await call('paper_upsert', paper(id, extra));
  if (publish) await db.query("select public.paper_review($1, 'publish', 'tester', '{\"level\": true, \"subject\": true, \"year\": true}'::jsonb, 'own', 'synthetic')", [id]);
};

const page = (text, extra = {}) => ({ kind: 'digital', source: 'text', confidence: 100, rotation: 0, text, lines: [{ t: text, b: [0.1, 0.1, 0.9, 0.2] }], figures: [], ...extra });
const q = (number, text, extra = {}) => ({ number, section: 'A', text, marks: 4, pageStart: 1, pageEnd: 1, hasMath: false, confidence: 95, flags: [], parts: [], assets: [], ...extra });

/** Claims the next document as w1, opens its pages and reads all of them with `texts`. */
async function readDoc(texts = ['SYNTHETIC page one', 'SYNTHETIC page two', 'SYNTHETIC page three'], worker = 'w1') {
  const c = await call('ss_doc_claim', worker, 600);
  await call('ss_doc_pages', c.doc.id, worker, texts.map((_, i) => ({ page: i + 1, kind: 'digital' })));
  for (let i = 0; i < texts.length; i++) await call('ss_page_put', c.doc.id, worker, i + 1, page(texts[i]));
  return c;
}

before(async () => {
  db = new PGlite();
  await db.exec(read('0014_past_papers.sql'));
  await db.exec(read('0020_smartscan.sql'));
  // Safe to run again.
  await db.exec(read('0020_smartscan.sql'));
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('truncate public.past_papers, public.past_paper_downloads, public.smartscan_docs cascade');
  await add('pp_math_2099');
});

describe('asking for a paper', () => {
  it('scans a paper once for everyone', async () => {
    const a = await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const b = await call('ss_request', 'user_b', 'GCE_AL', 'pp_math_2099', 5, 200);
    assert.equal(a.doc.id, b.doc.id);
    assert.equal(a.doc.status, 'queued');
    assert.equal(a.doc.pagesTotal, 3);
    assert.equal(a.paper.title, 'SYNTHETIC pp_math_2099');
    assert.equal((await rows('select count(*)::int c from public.smartscan_requests'))[0].c, 1, 'only the first request starts a scan');
  });

  it('only for published papers of the student path', async () => {
    await add('pp_draft_2099', {}, false);
    assert.deepEqual(await call('ss_request', 'user_a', 'GCE_AL', 'pp_draft_2099', 5, 200), { error: 'not_found' });
    assert.deepEqual(await call('ss_request', 'user_a', 'HND', 'pp_math_2099', 5, 200), { error: 'not_found' });
    assert.deepEqual(await call('ss_status', 'HND', 'pp_math_2099'), { error: 'not_found' });
    assert.deepEqual(await call('ss_questions', 'GCE_OL', 'pp_math_2099'), { error: 'not_found' });
  });

  it('keeps to the daily limits', async () => {
    await add('pp_math_2098');
    await add('pp_math_2097');
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 2, 200);
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2098', 2, 200);
    assert.deepEqual(await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2097', 2, 200), { error: 'quota' });
    // Asking for a paper that is already being read is free.
    assert.equal((await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 2, 200)).doc.status, 'queued');
    assert.deepEqual(await call('ss_request', 'user_b', 'GCE_AL', 'pp_math_2097', 5, 2), { error: 'busy' });
  });

  it('reads a changed file again', async () => {
    const first = await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    await db.query("update public.past_papers set sha256 = $1 where id = 'pp_math_2099'", ['e'.repeat(64)]);
    assert.equal((await call('ss_status', 'GCE_AL', 'pp_math_2099')).doc, null, 'the old scan is for the old file');
    const second = await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    assert.notEqual(second.doc.id, first.doc.id);
  });

  it('forgets who asked when the account goes', async () => {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    assert.equal(await call('ss_delete_user', 'user_a'), 1);
    assert.deepEqual(await rows('select requested_by from public.smartscan_docs'), [{ requested_by: null }]);
  });
});

describe('the worker', () => {
  it('reads page by page, then saves the questions', async () => {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const c = await call('ss_doc_claim', 'w1', 600);
    assert.equal(c.paper.storagePath, 'papers/math_2099.pdf');
    assert.equal(c.paper.current, true);
    assert.equal(await call('ss_doc_claim', 'w2', 600), null, 'one worker per document');
    assert.equal(await call('ss_doc_pages', c.doc.id, 'w1', [{ page: 1, kind: 'digital' }, { page: 2, kind: 'scanned' }]), 2);
    await call('ss_page_put', c.doc.id, 'w1', 1, page('1. Define the term capital expenditure.'));
    let s = await call('ss_status', 'GCE_AL', 'pp_math_2099');
    assert.equal(s.doc.status, 'reading');
    assert.equal(s.doc.pagesDone, 1);
    assert.equal(s.doc.pagesScanned, 1);
    await assert.rejects(call('ss_doc_put', c.doc.id, 'w1', { questions: [] }), /still has pages/);
    await call('ss_page_put', c.doc.id, 'w1', 2, page('2. Integrate x squared.', { kind: 'scanned', source: 'tesseract', confidence: 81 }));
    await call('ss_doc_step', c.doc.id, 'w1', 'structuring', 600);
    assert.equal((await call('ss_status', 'GCE_AL', 'pp_math_2099')).doc.status, 'structuring');
    const done = await call('ss_doc_put', c.doc.id, 'w1', {
      meta: { title: 'SYNTHETIC', sections: [{ name: 'A' }] },
      questions: [
        q('1', 'Define the term capital expenditure.', { marks: 2 }),
        q('3', 'Distinguish between:', { parts: [{ label: 'a', text: 'a trial balance and a balance sheet;', marks: 4 }, { label: 'b', text: 'bad debts and doubtful debts.', marks: 4 }] }),
        q('7', 'Prepare the income statement from Figure 2.', { pageStart: 2, pageEnd: 3, assets: [{ kind: 'table', page: 2, bbox: [0.1, 0.2, 0.9, 0.6], path: `smartscan/${c.doc.id}/fig-2-1.png`, caption: 'Figure 2' }] }),
      ],
    });
    assert.equal(done.status, 'ready');
    assert.equal(done.questions, 3);
    const list = await call('ss_questions', 'GCE_AL', 'pp_math_2099');
    assert.deepEqual(list.questions.map((x) => x.number), ['1', '3', '7']);
    assert.deepEqual(list.questions[1].parts.map((p) => p.label), ['a', 'b']);
    assert.equal(list.questions[2].assets[0].caption, 'Figure 2');
    assert.equal(list.questions[2].pageEnd, 3);
    assert.equal(list.questions[0].status, 'auto');
    assert.equal(list.questions[0].confidence, undefined, 'students never see raw confidence');
    assert.equal(list.meta.title, 'SYNTHETIC');
  });

  it('holds back unsure questions instead of showing them', async () => {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const c = await readDoc();
    const done = await call('ss_doc_put', c.doc.id, 'w1', {
      questions: [q('1', 'Sure question.'), q('2', 'Blurry question.', { confidence: 64 }), q('3', 'Text the model may have made up.', { flags: ['not_in_source'] }), q('4', 'A fine one with a mild flag.', { flags: ['marks_missing'] })],
    });
    assert.equal(done.questions, 2);
    assert.equal(done.held, 2);
    assert.deepEqual((await call('ss_questions', 'GCE_AL', 'pp_math_2099')).questions.map((x) => x.number), ['1', '4']);
  });

  it('retries a failed page on its own, and reports pages it could not read', async () => {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const c = await call('ss_doc_claim', 'w1', 600);
    await call('ss_doc_pages', c.doc.id, 'w1', [1, 2, 3].map((p) => ({ page: p, kind: 'scanned' })));
    await call('ss_page_put', c.doc.id, 'w1', 1, page('1. A question.'));
    assert.equal(await call('ss_page_put', c.doc.id, 'w1', 2, { error: 'OCR timed out', retryable: true }), 'pending');
    assert.equal(await call('ss_page_put', c.doc.id, 'w1', 3, { error: 'too faint to read', retryable: false }), 'failed');
    await call('ss_doc_release', c.doc.id, 'w1');
    assert.equal(await call('ss_doc_claim', 'w1', 600), null, 'not before the page is due');
    await db.query('update public.smartscan_pages set next_attempt_at = now() where status = $1', ['pending']);
    await db.query('update public.smartscan_docs set next_attempt_at = now()');
    const again = await call('ss_doc_claim', 'w2', 600);
    assert.deepEqual(again.pages.map((p) => [p.page, p.status]), [[1, 'done'], [2, 'pending'], [3, 'failed']]);
    assert.equal(again.pages[0].text, '1. A question.', 'read pages are not read again');
    await call('ss_page_put', c.doc.id, 'w2', 2, page('2. Another.'));
    const done = await call('ss_doc_put', c.doc.id, 'w2', { questions: [q('1', 'A question.'), q('2', 'Another.', { pageStart: 2, pageEnd: 2 })] });
    assert.equal(done.status, 'partial');
    assert.deepEqual(done.pagesFailed, [3]);
  });

  it('only the worker holding a document may write to it', async () => {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const c = await call('ss_doc_claim', 'w1', 600);
    await assert.rejects(call('ss_doc_pages', c.doc.id, 'w2', [{ page: 1, kind: 'digital' }]), /not held/);
    await db.query("update public.smartscan_docs set locked_until = now() - interval '1 second'");
    await assert.rejects(call('ss_doc_pages', c.doc.id, 'w1', [{ page: 1, kind: 'digital' }]), /not held/, 'a lease that ran out is gone');
    assert.equal((await call('ss_doc_claim', 'w2', 600)).doc.id, c.doc.id, 'another worker takes over');
  });

  it('gives up after three failed tries to find the questions', async () => {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    let c = await readDoc();
    for (let i = 0; i < 3; i++) {
      assert.equal(await call('ss_doc_fail', c.doc.id, 'w1', 'model unreachable', true), i < 2 ? 'reading' : 'failed');
      await db.query('update public.smartscan_docs set next_attempt_at = now()');
      if (i < 2) c = await call('ss_doc_claim', 'w1', 600);
    }
    // A student can ask again later.
    await db.query("update public.smartscan_docs set updated_at = now() - interval '2 hours'");
    assert.equal((await call('ss_request', 'user_b', 'GCE_AL', 'pp_math_2099', 5, 200)).doc.status, 'queued');
  });

  it('says so when a PDF has no questions, or no page could be read', async () => {
    await add('pp_scheme_2099', { kind: 'marking_scheme' });
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_scheme_2099', 5, 200);
    const c = await readDoc(['Marking guide']);
    assert.equal((await call('ss_doc_put', c.doc.id, 'w1', { questions: [] })).status, 'empty');

    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const d = await call('ss_doc_claim', 'w1', 600);
    await call('ss_doc_pages', d.doc.id, 'w1', [{ page: 1, kind: 'scanned' }]);
    await call('ss_page_put', d.doc.id, 'w1', 1, { error: 'blank page', retryable: false });
    assert.equal((await call('ss_doc_put', d.doc.id, 'w1', { questions: [] })).status, 'failed');
  });
});

describe('admins', () => {
  async function scanned() {
    await call('ss_request', 'user_a', 'GCE_AL', 'pp_math_2099', 5, 200);
    const c = await readDoc();
    await call('ss_doc_put', c.doc.id, 'w1', { questions: [q('1', 'Clear question.'), q('8', 'Calculate on 1 5OO OOO FCFA.', { confidence: 64, flags: ['unreadable_symbols'] }), q('9', 'Not a question at all.')] });
    return c.doc.id;
  }

  it('see held questions first, correct them and mark them checked', async () => {
    const id = await scanned();
    const doc = await call('ss_admin_doc', id);
    assert.equal(doc.questions[0].number, '8');
    assert.equal(doc.questions[0].status, 'review');
    assert.equal(doc.questions[0].confidence, 64);
    assert.deepEqual(doc.questions[0].flags, ['unreadable_symbols']);
    const saved = await call('ss_admin_save', doc.questions[0].id, 'admin_1', { text: 'Calculate on 1 500 000 FCFA.', marks: 6 }, true);
    assert.equal(saved.status, 'checked');
    assert.equal(saved.marks, 6);
    assert.equal(saved.checkedBy, 'admin_1');
    assert.deepEqual(await call('ss_admin_save', doc.questions[0].id, 'admin_1', { text: '  ' }, false), { error: 'bad_request' });
    const nine = doc.questions.find((x) => x.number === '9');
    assert.equal(await call('ss_admin_remove', nine.id, 'admin_1'), true);
    const shown = (await call('ss_questions', 'GCE_AL', 'pp_math_2099')).questions;
    assert.deepEqual(shown.map((x) => [x.number, x.status]), [['1', 'auto'], ['8', 'checked']]);
    assert.equal(shown[1].text, 'Calculate on 1 500 000 FCFA.');
  });

  it('keep their corrections when pages are read again', async () => {
    const id = await scanned();
    const doc = await call('ss_admin_doc', id);
    await call('ss_admin_save', doc.questions[0].id, 'admin_1', { text: 'Calculate on 1 500 000 FCFA.' }, true);
    await call('ss_admin_remove', doc.questions.find((x) => x.number === '9').id, 'admin_1');
    assert.equal(await call('ss_admin_retry', id, [2]), 1);
    const c = await call('ss_doc_claim', 'w1', 600);
    assert.deepEqual(c.pages.filter((p) => p.status === 'pending').map((p) => p.page), [2]);
    await call('ss_page_put', id, 'w1', 2, page('again'));
    await call('ss_doc_put', id, 'w1', { questions: [q('1', 'Clear question.'), q('8', 'Calculate on 1 5OO OOO FCFA.', { confidence: 64 }), q('9', 'Not a question at all.'), q('10', 'New one.')] });
    const shown = (await call('ss_questions', 'GCE_AL', 'pp_math_2099')).questions;
    assert.deepEqual(shown.map((x) => [x.number, x.text]), [['1', 'Clear question.'], ['8', 'Calculate on 1 500 000 FCFA.'], ['10', 'New one.']]);
  });

  it('see what students reported, and checking a question clears the reports', async () => {
    const id = await scanned();
    const one = (await call('ss_questions', 'GCE_AL', 'pp_math_2099')).questions[0];
    assert.equal(await call('ss_report', 'GCE_AL', one.id, 'wrong_figure'), true);
    assert.equal(await call('ss_report', 'GCE_AL', one.id, 'wrong_figure'), true);
    assert.equal(await call('ss_report', 'GCE_AL', one.id, 'shouting'), false);
    assert.equal(await call('ss_report', 'HND', one.id, 'wrong_text'), false, 'only from the path it belongs to');
    let doc = await call('ss_admin_doc', id);
    const reported = doc.questions.find((x) => x.id === one.id);
    assert.equal(reported.reports, 2);
    assert.deepEqual(reported.flags, ['reported_wrong_figure']);
    assert.equal(doc.questions[1].id, one.id, 'right after the held one');
    assert.equal((await call('ss_admin_docs', 10))[0].reported, 1);
    assert.equal((await call('ss_questions', 'GCE_AL', 'pp_math_2099')).questions[0].id, one.id, 'a report does not hide it');
    await call('ss_admin_save', one.id, 'admin_1', {}, true);
    doc = await call('ss_admin_doc', id);
    assert.equal(doc.questions.find((x) => x.id === one.id).reports, 0);
    assert.deepEqual(doc.questions.find((x) => x.id === one.id).flags, []);
  });

  it('list documents, queue any library paper and read one again from scratch', async () => {
    await add('pp_draft_2099', {}, false);
    assert.deepEqual((await call('ss_admin_unscanned', null, 30)).map((p) => p.id).sort(), ['pp_draft_2099', 'pp_math_2099']);
    const queued = await call('ss_admin_queue', 'pp_draft_2099', 'admin_1');
    assert.equal(queued.status, 'queued');
    const id = await scanned();
    const docs = await call('ss_admin_docs', 50);
    assert.equal(docs.length, 2);
    assert.equal(docs[0].held, 1);
    assert.equal(await call('ss_admin_reprocess', id), true);
    assert.equal((await rows('select count(*)::int c from public.smartscan_pages where doc_id = $1', [id]))[0].c, 0);
    assert.equal((await call('ss_status', 'GCE_AL', 'pp_math_2099')).doc.status, 'queued');
  });
});

describe('search', () => {
  async function library() {
    const texts = {
      pp_math_2099: ['Show that the integral of x squared from 0 to 2 equals 8/3, using integration by parts.', 'Find the turning points of the curve.'],
      pp_math_2098: ['Integrate x ln x by parts and evaluate the integral between 1 and e.'],
      pp_math_2097: ['Solve the quadratic equation 2x^2 - 3x + 1 = 0.'],
    };
    for (const [id, qs] of Object.entries(texts)) {
      if (id !== 'pp_math_2099') await add(id, { exam_year: Number(id.slice(-4)) });
      await call('ss_request', 'user_a', 'GCE_AL', id, 50, 200);
      const c = await readDoc(['page']);
      await call('ss_doc_put', c.doc.id, 'w1', { questions: qs.map((t, i) => q(String(i + 1), t, { section: 'B' })) });
    }
    await add('pp_other_path', { academic_path: 'HND', subject_id: null });
    await call('ss_request', 'user_a', 'HND', 'pp_other_path', 50, 200);
    const c = await readDoc(['page']);
    await call('ss_doc_put', c.doc.id, 'w1', { questions: [q('1', 'Integration of HND things.')] });
  }

  it('finds words in any form, only in the student path', async () => {
    await library();
    const r = await call('ss_search', 'GCE_AL', 'integrate', {}, 30);
    assert.equal(r.total, 2);
    assert.deepEqual(r.years, [2098, 2099]);
    assert.equal(r.papers, 2);
    assert.ok(r.items.every((x) => x.paper.academicPath === 'GCE_AL'));
    assert.equal((await call('ss_search', 'GCE_AL', 'integrate', { year: '2098' }, 30)).total, 1);
    assert.equal((await call('ss_search', 'GCE_AL', 'integrate', { paper: 'pp_math_2099' }, 30)).total, 1);
    assert.equal((await call('ss_search', 'GCE_AL', '   ', {}, 30)).total, 0);
  });

  it('finds related questions in other papers', async () => {
    await library();
    const mine = (await call('ss_questions', 'GCE_AL', 'pp_math_2099')).questions[0];
    const related = await call('ss_related', 'GCE_AL', mine.id, 5);
    assert.deepEqual(related.items.map((x) => x.paper.id), ['pp_math_2098']);
    assert.deepEqual(await call('ss_related', 'HND', mine.id, 5), { error: 'not_found' });
  });

  it('hides held and removed questions from search', async () => {
    await library();
    const mine = (await call('ss_questions', 'GCE_AL', 'pp_math_2098')).questions[0];
    await call('ss_admin_remove', mine.id, 'admin_1');
    assert.equal((await call('ss_search', 'GCE_AL', 'integrate', {}, 30)).total, 1);
    assert.deepEqual(await call('ss_question', 'GCE_AL', mine.id), { error: 'not_found' });
  });
});
