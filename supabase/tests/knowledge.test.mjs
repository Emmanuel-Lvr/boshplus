// The knowledge store migration, run on a real (in-process) Postgres. Run with:  npm run test:db
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

const MIGRATION = readFileSync(new URL('../migrations/0027_knowledge.sql', import.meta.url), 'utf8');
let db;
const call = async (sql, params = []) => (await db.query(sql, params)).rows[0].r;

const doc = (over = {}) => ({
  source: 'wikipedia',
  lang: 'en',
  external_id: '24544',
  title: 'Photosynthesis',
  url: 'https://en.wikipedia.org/wiki/Photosynthesis',
  revision: '1234',
  licence: 'CC BY-SA 4.0',
  licence_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  attribution: '"Photosynthesis" by Wikipedia contributors, CC BY-SA 4.0',
  qid: 'Q11982',
  subjects: ['al-bio'],
  topics: ['Plant nutrition'],
  summary: 'Photosynthesis is how plants make food from light.',
  content_hash: 'hash-one-aaaa',
  ...over,
});
const chunks = [
  { heading: 'Photosynthesis', body: 'Photosynthesis is a process used by plants to convert light energy into chemical energy stored in glucose.' },
  { heading: 'Light-dependent reactions', body: 'In the thylakoid membranes, chlorophyll absorbs light and water is split, releasing oxygen.' },
  { heading: 'Calvin cycle', body: 'Carbon dioxide is fixed by the enzyme RuBisCO in the stroma of the chloroplast.' },
];
const upsert = (d, c = chunks) => call('select public.kb_upsert_document($1::jsonb, $2::jsonb) as r', [JSON.stringify(d), JSON.stringify(c)]);
const search = (q, lang = 'en', subjects = null, limit = 8) => call('select public.kb_search($1, $2, $3::jsonb, $4) as r', [q, lang, subjects ? JSON.stringify(subjects) : null, limit]);

before(async () => {
  db = new PGlite();
  await db.exec(MIGRATION);
});
after(async () => {
  await db.close();
});

describe('0027 knowledge store', () => {
  it('can be run twice without error', async () => {
    await db.exec(MIGRATION);
  });

  it('stores an article with its passages, and does not rewrite it when the text is unchanged', async () => {
    const first = await upsert(doc());
    assert.deepEqual([first.version, first.changed], [1, true]);
    const again = await upsert(doc({ subjects: ['ol-bio'] }));
    assert.deepEqual([again.id, again.version, again.changed], [first.id, 1, false]);
    const { rows } = await db.query('select subjects, (select count(*)::int from public.kb_chunks where document_id = $1) n from public.kb_documents where id = $1', [first.id]);
    assert.deepEqual(rows[0], { subjects: ['al-bio', 'ol-bio'], n: 3 });
  });

  it('keeps a new version when the article changed, and replaces its passages', async () => {
    const changed = await upsert(doc({ content_hash: 'hash-two-bbbb', revision: '1240' }), chunks.slice(0, 2));
    assert.deepEqual([changed.version, changed.changed], [2, true]);
    const { rows } = await db.query('select count(*)::int n from public.kb_chunks where document_id = $1', [changed.id]);
    assert.equal(rows[0].n, 2);
    await upsert(doc({ content_hash: 'hash-three-cc', revision: '1250' }));
  });

  it('refuses an article with no passages, a bad address or an unknown language', async () => {
    await assert.rejects(upsert(doc({ external_id: 'x1' }), []));
    await assert.rejects(upsert(doc({ external_id: 'x2', url: 'http://insecure.example' })));
    await assert.rejects(upsert(doc({ external_id: 'x3', lang: 'de' })));
  });

  it('finds passages by stemmed words, best first, with what is needed to credit the source', async () => {
    const rows = await search('how do plants convert light energy');
    assert.ok(rows.length >= 1);
    assert.equal(rows[0].title, 'Photosynthesis');
    assert.match(rows[0].body, /convert light energy/);
    for (const key of ['url', 'licence', 'licenceUrl', 'attribution', 'revision', 'version']) assert.ok(rows[0][key] !== undefined, key);
  });

  it('falls back to any word when no passage has them all', async () => {
    const rows = await search('chloroplast stroma unicorn');
    assert.ok(rows.some((r) => r.heading === 'Calvin cycle'));
  });

  it('searches French text with French stemming, and keeps languages apart', async () => {
    await upsert(
      doc({ lang: 'fr', external_id: '3720', title: 'Photosynthèse', url: 'https://fr.wikipedia.org/wiki/Photosynth%C3%A8se', content_hash: 'hash-fr-aaaa' }),
      [{ heading: 'Photosynthèse', body: 'La photosynthèse permet aux végétaux de transformer l’énergie lumineuse en énergie chimique.' }],
    );
    const fr = await search('végétal lumineux', 'fr');
    assert.equal(fr[0].title, 'Photosynthèse');
    assert.ok((await search('végétal lumineux', 'fr')).every((r) => r.lang === 'fr'));
    assert.ok((await search('photosynthesis', 'en')).every((r) => r.lang === 'en'));
  });

  it('filters by subject, keeps at most two passages per article and caps the number of rows', async () => {
    assert.equal((await search('light', 'en', ['ol-physics'])).length, 0);
    assert.ok((await search('light', 'en', ['al-bio'])).length > 0);
    for (let i = 0; i < 4; i++) await upsert(doc({ external_id: `p${i}`, title: `Light ${i}`, url: `https://en.wikipedia.org/wiki/L${i}`, content_hash: `hash-l${i}-xxxx` }), chunks);
    const rows = await search('light chlorophyll energy', 'en', null, 30);
    const perDoc = new Map();
    for (const r of rows) perDoc.set(r.documentId, (perDoc.get(r.documentId) ?? 0) + 1);
    assert.ok([...perDoc.values()].every((n) => n <= 2));
    assert.equal((await search('light', 'en', null, 3)).length, 3);
  });

  it('answers an empty or over-long question with nothing', async () => {
    assert.deepEqual(await search(''), []);
    assert.deepEqual(await search('x'.repeat(501)), []);
    assert.deepEqual(await search('the of and'), []);
  });

  it('keeps pictures with their licence and finds them by article or by words', async () => {
    const { rows } = await db.query("select id from public.kb_documents where external_id = '24544' and lang = 'en'");
    const media = {
      file_title: 'File:Photosynthesis en.svg',
      sha1: 'a'.repeat(40),
      storage_path: 'commons/aa/photosynthesis-en.png',
      source_url: 'https://commons.wikimedia.org/wiki/File:Photosynthesis_en.svg',
      mime: 'image/png',
      width: 800,
      height: 600,
      licence: 'CC BY-SA 3.0',
      licence_url: 'https://creativecommons.org/licenses/by-sa/3.0',
      artist: 'At09kg',
      attribution: 'At09kg, CC BY-SA 3.0, via Wikimedia Commons',
      description_en: 'Diagram of photosynthesis in a leaf',
      subjects: ['al-bio'],
    };
    const id = await call('select public.kb_upsert_media($1::jsonb, $2, true) as r', [JSON.stringify(media), rows[0].id]);
    assert.ok(Number(id) > 0);
    const byDoc = await call('select public.kb_media_for($1::jsonb, null, $2, 4) as r', [JSON.stringify([rows[0].id]), 'en']);
    assert.equal(byDoc[0].licence, 'CC BY-SA 3.0');
    assert.equal(byDoc[0].description, 'Diagram of photosynthesis in a leaf');
    const byWords = await call("select public.kb_media_for(null, 'leaf diagram', 'en', 4) as r");
    assert.equal(byWords[0].fileTitle, 'File:Photosynthesis en.svg');
    await assert.rejects(call('select public.kb_upsert_media($1::jsonb, null, false) as r', [JSON.stringify({ ...media, file_title: 'File:x', sha1: 'b'.repeat(40), mime: 'text/html' })]));
  });

  it('finds a stored article by its title, with its opening text and lead picture', async () => {
    const found = await call("select public.kb_document_by_title('photosynthesis', 'en') as r");
    assert.equal(found.title, 'Photosynthesis');
    assert.match(found.text, /convert light energy/);
    assert.equal(found.image, 'commons/aa/photosynthesis-en.png');
    assert.equal(await call("select public.kb_document_by_title('Nothing like this', 'en') as r"), null);
  });

  it('keeps Wikidata facts', async () => {
    await call('select public.kb_upsert_fact($1::jsonb) as r', [JSON.stringify({ qid: 'Q11982', label_en: 'photosynthesis', label_fr: 'photosynthèse', claims: [{ p: 'P31', label: 'instance of', value: 'biological process' }] })]);
    const facts = await call("select public.kb_facts_for('[\"Q11982\"]'::jsonb) as r");
    assert.equal(facts[0].label_fr, 'photosynthèse');
  });

  it('keeps a drawn diagram once per description', async () => {
    const d = { spec_hash: 'spec-hash-1', kind: 'binary-tree', title: 'A tree', lang: 'en', subjects: ['al-cs'], spec: { kind: 'binary-tree' }, svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' };
    const a = await call('select public.kb_diagram_put($1::jsonb) as r', [JSON.stringify(d)]);
    const b = await call('select public.kb_diagram_put($1::jsonb) as r', [JSON.stringify(d)]);
    assert.equal(a, b);
    assert.equal((await call("select public.kb_diagram_get('spec-hash-1') as r")).kind, 'binary-tree');
    assert.equal(await call("select public.kb_diagram_get('nope-nope') as r"), null);
  });

  it('numbers lesson versions per topic, keeps identical content once, and records the review', async () => {
    const lesson = (hash) => JSON.stringify({ subject_id: 'al-bio', topic: 'Photosynthesis', level: 'A Level', lang: 'en', content: { title: 'Photosynthesis' }, sources: [], quality: { ok: true }, content_hash: hash, created_by: 'user_1' });
    const v1 = await call('select public.kb_lesson_put($1::jsonb) as r', [lesson('lesson-hash-1')]);
    const v2 = await call('select public.kb_lesson_put($1::jsonb) as r', [lesson('lesson-hash-2')]);
    const dup = await call('select public.kb_lesson_put($1::jsonb) as r', [lesson('lesson-hash-2')]);
    assert.deepEqual([v1.version, v2.version, dup.duplicate, dup.id], [1, 2, true, v2.id]);
    assert.equal(await call('select public.kb_lesson_review($1, $2, $3) as r', [v2.id, 'approved', 'owner']), true);
    assert.equal(await call('select public.kb_lesson_review($1, $2, $3) as r', [v2.id, 'published', 'owner']), false);
    const approved = await call("select public.kb_lessons_list('approved', 10) as r");
    assert.deepEqual(approved.map((l) => l.version), [2]);
  });

  it('reports its size', async () => {
    const s = await call('select public.kb_stats() as r');
    assert.ok(s.documents >= 5 && s.chunks > 0 && s.media === 1 && s.bytes > 0);
    assert.deepEqual(Object.keys(s.documentsByLang).sort(), ['en', 'fr']);
  });

  it('is closed to the app: row level security on every table', async () => {
    const { rows } = await db.query("select relname, relrowsecurity from pg_class where relname like 'kb\\_%' and relkind = 'r' order by relname");
    assert.equal(rows.length, 7);
    assert.ok(rows.every((r) => r.relrowsecurity));
  });
});
