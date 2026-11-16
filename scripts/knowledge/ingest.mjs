// Downloads the syllabus-sized knowledge set into a local snapshot (no database needed):
//
//   node scripts/knowledge/ingest.mjs [--subjects al-bio,ol-physics] [--max 40] [--no-media] [--out services/knowledge/snapshot]
//
// For every search phrase in scripts/knowledge/seeds.json (built from the syllabus topics by build_seeds.py):
//   1. finds the best English Wikipedia article and takes its full plain text, revision, Wikidata id, French twin and pictures;
//   2. takes the French article's plain text too;
//   3. takes the Wikidata facts (CC0) for each article's subject, in English and French;
//   4. checks every picture's licence on Wikimedia Commons, keeps only public domain / CC0 / CC BY / CC BY-SA files, and
//      downloads a 960-pixel copy with its author, licence and description.
// Then scripts/knowledge/load.mjs puts the snapshot into Supabase.
//
// Being a good guest (https://www.mediawiki.org/wiki/API:Etiquette): one request at a time, a pause between requests,
// maxlag=5, Retry-After obeyed, a User-Agent with a contact, and every answer cached on disk so a re-run asks nothing twice.
// This is a one-off download, not something the app does while students wait.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { classifyLicence, commonsAttribution, WIKIPEDIA_TEXT, wikipediaAttribution } from '../../src/server/knowledge/licences.ts';
import { chunkSections, firstSentences, fold, sha256, splitSections, stripMarkup } from '../../src/server/knowledge/text.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const OUT = join(ROOT, flag('out', 'services/knowledge/snapshot'));
const CACHE = join(ROOT, 'services/knowledge/cache');
const ONLY = flag('subjects', '') ? flag('subjects', '').split(',') : null;
const MAX = Number(flag('max', '0')) || Infinity;
const MEDIA = !args.includes('--no-media');
const MAX_TEXT = 9000; // characters kept per article: the free database plan is 500 MB, see the report
const PAUSE_MS = 250;
const CONTACT = process.env.KB_CONTACT ?? process.env.EDU_CONTACT_EMAIL ?? '';
const UA = `BoshPlusKnowledgeBot/1.0 (https://boshplus.vercel.app${CONTACT ? `; ${CONTACT}` : ''}) node/${process.versions.node}`;

/** Wikidata properties worth keeping as facts, with their English and French names. */
const PROPERTIES = {
  P31: ['instance of', 'nature de l’élément'],
  P279: ['subclass of', 'sous-classe de'],
  P361: ['part of', 'partie de'],
  P527: ['has part', 'comprend'],
  P274: ['chemical formula', 'formule chimique'],
  P246: ['element symbol', 'symbole chimique'],
  P1086: ['atomic number', 'numéro atomique'],
  P2067: ['mass', 'masse'],
  P2101: ['melting point', 'point de fusion'],
  P2102: ['boiling point', 'point d’ébullition'],
  P61: ['discoverer or inventor', 'découvreur ou inventeur'],
  P575: ['time of discovery or invention', 'date de découverte ou d’invention'],
  P2283: ['uses', 'utilise'],
  P366: ['has use', 'usage'],
  P1542: ['has effect', 'a pour effet'],
  P828: ['has cause', 'a pour cause'],
};

mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, 'media'), { recursive: true });
mkdirSync(CACHE, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let requests = 0;
let cached = 0;

/** GET with the disk cache, one at a time, obeying maxlag and Retry-After. */
async function get(url, as = 'json') {
  const key = createHash('sha256').update(url).digest('hex');
  const file = join(CACHE, `${key}.${as === 'json' ? 'json' : 'bin'}`);
  if (existsSync(file)) {
    cached++;
    return as === 'json' ? JSON.parse(readFileSync(file, 'utf8')) : readFileSync(file);
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    await wait(PAUSE_MS);
    requests++;
    let res;
    try {
      res = await fetch(url, { headers: { 'user-agent': UA, 'api-user-agent': UA, accept: as === 'json' ? 'application/json' : 'image/*' }, signal: AbortSignal.timeout(30000) });
    } catch (e) {
      console.warn(`  network trouble (${e.message}); retrying`);
      await wait(2000 * (attempt + 1));
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      const after = Number(res.headers.get('retry-after')) || 5 * (attempt + 1);
      console.warn(`  ${res.status} from ${new URL(url).host}; waiting ${after}s`);
      await wait(after * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    if (as === 'json') {
      const body = await res.json();
      if (body?.error?.code === 'maxlag' || /too-busy|ratelimited/.test(body?.error?.code ?? '')) {
        const after = Number(res.headers.get('retry-after')) || 5;
        console.warn(`  servers busy (${body.error.code}); waiting ${after}s`);
        await wait(after * 1000);
        continue;
      }
      if (body?.error) throw new Error(`API error ${body.error.code}: ${body.error.info}`);
      writeFileSync(file, JSON.stringify(body));
      return body;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(file, buf);
    return buf;
  }
  throw new Error(`gave up on ${url}`);
}

const api = (host, params) => `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
const pageUrl = (lang, title) => `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
/** Articles and pictures that are not for a school study app, whatever the search matched. */
const UNSUITABLE = /(vagin|penile|penis|erotic|pornograph|sexual intercourse|masturbat|nude|naked(?! eye)|sex work|prostitut|gore|corpse|autopsy|torture|suicide|execution)/i;
const DIAGRAM_FILE = /(diagram|schema|scheme|structure|cycle|anatomy|label|_en\.(svg|png)|en\.svg)/i;
const BAD_FILE = /(icon|logo|flag|symbol|stub|commons-logo|wiki|question_book|edit-clear|padlock|crystal|nuvola|portal|ambox|text-x|folder|disambig|red_pencil|increase|decrease|steady|map_marker|loudspeaker|audio|\.ogg|\.oga|\.webm|\.ogv|\.pdf|\.djvu|\.tif)/i;

/** The article as stored: passages cut from the plain text, with its credit line and content hash. */
function articleRecord(lang, page, subjectId, topic) {
  const sections = splitSections(page.title, (page.extract ?? '').slice(0, MAX_TEXT * 2));
  let budget = MAX_TEXT;
  const kept = [];
  for (const s of sections) {
    if (budget <= 0) break;
    kept.push({ heading: s.heading, body: s.body.slice(0, budget) });
    budget -= s.body.length;
  }
  const chunks = chunkSections(kept, 1200, 120).slice(0, 40);
  if (chunks.length === 0) return null;
  const text = chunks.map((c) => `${c.heading}\n${c.body}`).join('\n\n');
  return {
    doc: {
      source: 'wikipedia',
      lang,
      external_id: String(page.pageid),
      title: page.title,
      url: pageUrl(lang, page.title),
      revision: page.lastrevid ? String(page.lastrevid) : null,
      licence: WIKIPEDIA_TEXT.name,
      licence_url: WIKIPEDIA_TEXT.url,
      attribution: wikipediaAttribution(page.title, lang),
      qid: page.pageprops?.wikibase_item ?? null,
      subjects: [subjectId],
      topics: [topic].filter(Boolean),
      summary: firstSentences(chunks[0].body, 2, 600),
      content_hash: sha256(text),
      fetched_at: new Date().toISOString(),
    },
    chunks,
    media: [],
  };
}

const seeds = JSON.parse(readFileSync(join(ROOT, 'scripts/knowledge/seeds.json'), 'utf8')).filter((s) => !ONLY || ONLY.includes(s.subjectId));
const docs = new Map(); // `${lang}:${pageid}` -> record
const qids = new Set();
const files = new Map(); // file title -> { subjects:Set, docs: [{key, lead}] }
let skipped = 0;

const DISCIPLINE = [
  [/bio|food/, 'biology'],
  [/physics/, 'physics'],
  [/chem/, 'chemistry'],
  [/math/, 'mathematics'],
  [/-cs|ict/, 'computing'],
  [/geology/, 'geology'],
  [/geo/, 'geography'],
  [/econ/, 'economics'],
  [/commerce/, 'commerce'],
];
/** Short descriptions of pages that are not a school topic. */
const NOT_A_TOPIC =
  /\b(film|album|single|song|band|musician|singer|rapper|actor|actress|footballer|golfer|player|coach|politician|writer|poet|painter|businessman|television|tv series|novel by|video game|episode|company|brand|magazine|newspaper|journal|racehorse|fictional|character in|organi[sz]ation|society|agency|military|police|armed|region|national park|city|town|village)\b|\b\d{4} (book|documentary)\b|\(born \d{4}\)|\b\d{4}[–-]\d{4}\b/i;
/** Plural to singular, enough to match titles ("forces" = "Force", "viruses" = "Virus", "bodies" = "Body"). */
const stemOf = (w) => {
  if (w.length <= 3) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(ss|us|is)$/.test(w)) return w;
  if (/(s|x|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
};
const keyWords = (t) => fold(t).split(' ').filter((w) => w.length > 2 && !/^(the|and|for|with|of|in|on|to|its|their)$/.test(w)).map(stemOf);

/**
 * The article a phrase is really about: the first of the top results whose title shares a word with the phrase (so
 * "wet mounts" finds a microscopy article, not the first page that mentions it). When none does, the phrase is searched
 * again with its topic, and the first result is taken only if its title shares a word with phrase or topic.
 */
async function bestTitle(phrase, topic, subjectId) {
  const want = new Set(keyWords(phrase));
  const discipline = DISCIPLINE.find(([re]) => re.test(subjectId))?.[1] ?? '';
  const search = async (q) => (await get(api('en.wikipedia.org', { action: 'query', list: 'search', srsearch: q, srlimit: '6', srnamespace: '0', srprop: '' }))).query?.search ?? [];
  const ok = (r) => !UNSUITABLE.test(r.title) && !/\(disambiguation\)|^list of|^outline of|^index of|^timeline of|\((film|album|song|band|novel|tv series|video game)\)/i.test(r.title);
  // The subject's name keeps a word with several meanings in the right field: "couples physics", "fungi biology".
  const results = [...(await search(`${phrase} ${discipline}`.trim())), ...(await search(phrase))].filter(ok);
  const seen = new Set();
  const candidates = [];
  results.forEach((r, rank) => {
    if (seen.has(r.title)) return;
    seen.add(r.title);
    const words = new Set(keyWords(r.title.replace(/ \(.*\)$/, '')));
    const shared = [...want].filter((w) => words.has(w)).length;
    // Most of the phrase's words must be in the title: "wet mounts" does not match "Wet Tropics of Queensland".
    if (want.size === 0 || shared / want.size < 0.6) return;
    const isExact = words.size === want.size && shared === want.size;
    // Extra title words dilute the match ("Cephalopod size" is not "size").
    const extra = [...words].filter((w) => !want.has(w)).length;
    candidates.push({ title: r.title, score: (isExact ? 5 : 0) + (shared / want.size) * 3 - extra * 0.5 - rank * 0.05 });
  });
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length === 0) return null;
  // Short descriptions weed out films, people, companies and other pages that are not about the topic.
  const res = await get(api('en.wikipedia.org', { action: 'query', titles: candidates.slice(0, 4).map((c) => c.title).join('|'), prop: 'description|pageprops', ppprop: 'disambiguation', redirects: '1' }));
  const pages = new Map((res.query?.pages ?? []).map((p) => [p.title, p]));
  const redirected = new Map((res.query?.redirects ?? []).map((r) => [r.from, r.to]));
  // A description that names the subject or the topic is a good sign ("Couple (mechanics)": "system of forces...").
  const fieldWords = new Set([...keyWords(discipline), ...keyWords(topic ?? '')]);
  let best = null;
  for (const c of candidates.slice(0, 4)) {
    const p = pages.get(redirected.get(c.title) ?? c.title);
    if (!p || p.missing || p.pageprops?.disambiguation !== undefined) continue;
    const description = p.description ?? '';
    if (NOT_A_TOPIC.test(description) || UNSUITABLE.test(description)) continue;
    const score = c.score + (keyWords(description).some((w) => fieldWords.has(w)) ? 1.5 : 0) + (/\b(history|chinese|dynasty|period|war|battle|empire|religion)\b/i.test(description) && !/history|geo/.test(subjectId) ? -3 : 0);
    if (!best || score > best.score) best = { title: p.title, score };
  }
  return best && best.score > 1 ? best.title : null;
}

console.log(`Knowledge download: ${seeds.length} subjects, User-Agent "${UA}"`);
for (const { subjectId, phrases } of seeds) {
  let found = 0;
  for (const { phrase, topic } of phrases.slice(0, MAX)) {
    let page;
    try {
      const title = await bestTitle(phrase, topic, subjectId);
      if (!title) {
        skipped++;
        continue;
      }
      const res = await get(api('en.wikipedia.org', { action: 'query', titles: title, prop: 'extracts|info|pageprops|langlinks|pageimages|images', explaintext: '1', exsectionformat: 'wiki', lllang: 'fr', ppprop: 'wikibase_item|disambiguation', piprop: 'name', imlimit: 'max', redirects: '1' }));
      page = res.query?.pages?.[0];
    } catch (e) {
      console.warn(`  ${subjectId} "${phrase}": ${e.message}`);
      continue;
    }
    if (!page || page.missing || page.pageprops?.disambiguation !== undefined || (page.extract ?? '').length < 400 || UNSUITABLE.test(page.title)) {
      skipped++;
      continue;
    }
    const key = `en:${page.pageid}`;
    const existing = docs.get(key);
    if (existing) {
      if (!existing.doc.subjects.includes(subjectId)) existing.doc.subjects.push(subjectId);
      if (topic && !existing.doc.topics.includes(topic)) existing.doc.topics.push(topic);
      continue;
    }
    const record = articleRecord('en', page, subjectId, topic);
    if (!record) continue;
    docs.set(key, record);
    found++;
    if (record.doc.qid) qids.add(record.doc.qid);

    // Pictures: the lead picture, plus up to two diagrams from the article.
    if (MEDIA) {
      const picks = [];
      if (page.pageimage && !BAD_FILE.test(page.pageimage)) picks.push({ title: `File:${page.pageimage.replace(/_/g, ' ')}`, lead: true });
      for (const img of page.images ?? []) {
        if (picks.length >= 3) break;
        const t = img.title;
        if (BAD_FILE.test(t) || !DIAGRAM_FILE.test(t) || picks.some((p) => p.title.replace(/_/g, ' ') === t.replace(/_/g, ' '))) continue;
        picks.push({ title: t.replace(/_/g, ' '), lead: false });
      }
      for (const p of picks) {
        const entry = files.get(p.title) ?? { subjects: new Set(), docs: [] };
        entry.subjects.add(subjectId);
        entry.docs.push({ key, lead: p.lead });
        files.set(p.title, entry);
      }
    }

    // The French twin.
    const fr = page.langlinks?.find((l) => l.lang === 'fr')?.title;
    if (fr) {
      try {
        const res = await get(api('fr.wikipedia.org', { action: 'query', titles: fr, prop: 'extracts|info|pageprops', explaintext: '1', exsectionformat: 'wiki', ppprop: 'wikibase_item|disambiguation', redirects: '1' }));
        const fp = res.query?.pages?.[0];
        if (fp && !fp.missing && fp.pageprops?.disambiguation === undefined && (fp.extract ?? '').length >= 400) {
          const frRecord = articleRecord('fr', fp, subjectId, topic);
          if (frRecord) {
            frRecord.media = [];
            frRecord.twin = key;
            docs.set(`fr:${fp.pageid}`, frRecord);
          }
        }
      } catch (e) {
        console.warn(`  French "${fr}": ${e.message}`);
      }
    }
  }
  console.log(`  ${subjectId}: ${found} new articles (requests so far ${requests}, from cache ${cached})`);
}

// Wikidata facts, 50 entities per request, then the names of the values in a second pass.
const facts = [];
const entities = [...qids];
const valueIds = new Set();
const raw = [];
for (let i = 0; i < entities.length; i += 50) {
  const res = await get(api('www.wikidata.org', { action: 'wbgetentities', ids: entities.slice(i, i + 50).join('|'), props: 'labels|descriptions|claims|info', languages: 'en|fr' }));
  for (const e of Object.values(res.entities ?? {})) {
    if (e.missing !== undefined) continue;
    raw.push(e);
    for (const p of Object.keys(PROPERTIES)) for (const c of e.claims?.[p] ?? []) if (c.mainsnak?.datavalue?.value?.id) valueIds.add(c.mainsnak.datavalue.value.id);
  }
}
const labels = new Map();
const ids = [...valueIds];
for (let i = 0; i < ids.length; i += 50) {
  const res = await get(api('www.wikidata.org', { action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels', languages: 'en|fr' }));
  for (const [id, e] of Object.entries(res.entities ?? {})) labels.set(id, { en: e.labels?.en?.value ?? '', fr: e.labels?.fr?.value ?? '' });
}
const valueText = (dv) => {
  const v = dv?.value;
  if (v == null) return null;
  if (typeof v === 'string') return { en: v, fr: v };
  if (v.id) return labels.get(v.id) ?? null;
  if (v.amount) {
    const unit = v.unit && v.unit !== '1' ? labels.get(v.unit.split('/').pop())?.en ?? '' : '';
    const n = String(v.amount).replace(/^\+/, '');
    return { en: `${n}${unit ? ` ${unit}` : ''}`, fr: `${n}${unit ? ` ${unit}` : ''}` };
  }
  if (v.time) {
    const year = v.time.match(/^[+-]?0*(\d+)/)?.[1];
    return year ? { en: year, fr: year } : null;
  }
  return null;
};
for (const e of raw) {
  const claims = [];
  for (const [p, [en, fr]] of Object.entries(PROPERTIES)) {
    for (const c of (e.claims?.[p] ?? []).slice(0, 3)) {
      const v = valueText(c.mainsnak?.datavalue);
      if (v && (v.en || v.fr)) claims.push({ p, label: en, label_fr: fr, value: v.en || v.fr, value_fr: v.fr || v.en });
    }
  }
  facts.push({ qid: e.id, label_en: e.labels?.en?.value ?? '', label_fr: e.labels?.fr?.value ?? '', description_en: e.descriptions?.en?.value ?? '', description_fr: e.descriptions?.fr?.value ?? '', claims, revision: e.lastrevid ? String(e.lastrevid) : null });
}

// Pictures: licence checked file by file on Commons; a file that is not on Commons (a local, non-free upload) is skipped.
const media = [];
let refused = 0;
const titles = [...files.keys()];
for (let i = 0; i < titles.length; i += 40) {
  const res = await get(api('commons.wikimedia.org', { action: 'query', titles: titles.slice(i, i + 40).join('|'), prop: 'imageinfo', iiprop: 'url|size|sha1|mime|extmetadata', iiurlwidth: '960', iiextmetadatalanguage: 'en', redirects: '1' }));
  const renamed = new Map((res.query?.normalized ?? []).map((n) => [n.to, n.from]));
  for (const p of res.query?.pages ?? []) {
    const info = p.imageinfo?.[0];
    const original = renamed.get(p.title) ?? p.title;
    const entry = files.get(original) ?? files.get(p.title);
    if (!info || p.missing || !entry || UNSUITABLE.test(p.title) || UNSUITABLE.test(info.extmetadata?.ImageDescription?.value ?? '')) {
      refused++;
      continue;
    }
    const meta = info.extmetadata ?? {};
    const licence = classifyLicence(meta.LicenseShortName?.value, meta.LicenseUrl?.value);
    if (!licence || !info.thumburl || !/^image\/(png|jpeg|svg\+xml|webp|gif)$/.test(info.mime)) {
      refused++;
      continue;
    }
    const artist = stripMarkup(meta.Artist?.value ?? '', 300);
    const thumbMime = info.thumburl.endsWith('.png') ? 'image/png' : info.thumburl.match(/\.jpe?g$/i) ? 'image/jpeg' : info.thumburl.endsWith('.webp') ? 'image/webp' : info.thumburl.endsWith('.gif') ? 'image/gif' : info.mime;
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' }[thumbMime];
    const local = join(OUT, 'media', `${info.sha1}.${ext}`);
    if (!existsSync(local)) {
      try {
        const bytes = await get(info.thumburl, 'bin');
        if (bytes.length > 2 * 1024 * 1024) {
          refused++;
          continue;
        }
        writeFileSync(local, bytes);
      } catch (e) {
        console.warn(`  picture ${p.title}: ${e.message}`);
        continue;
      }
    }
    media.push({
      file_title: p.title,
      sha1: info.sha1,
      storage_path: `commons/${info.sha1.slice(0, 2)}/${info.sha1}.${ext}`,
      source_url: info.descriptionurl,
      mime: thumbMime,
      width: info.thumbwidth,
      height: info.thumbheight,
      licence: licence.name,
      licence_url: licence.url ?? '',
      artist,
      attribution: commonsAttribution(artist, licence),
      description_en: stripMarkup(meta.ImageDescription?.value ?? '', 1000),
      description_fr: '',
      subjects: [...entry.subjects],
      local_file: `media/${info.sha1}.${ext}`,
      docs: entry.docs,
    });
  }
}

const lines = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
writeFileSync(join(OUT, 'documents.jsonl'), lines([...docs.entries()].map(([key, r]) => ({ key, ...r }))));
writeFileSync(join(OUT, 'facts.jsonl'), lines(facts));
writeFileSync(join(OUT, 'media.jsonl'), lines(media));
const byLang = [...docs.keys()].reduce((acc, k) => ({ ...acc, [k.slice(0, 2)]: (acc[k.slice(0, 2)] ?? 0) + 1 }), {});
const textBytes = [...docs.values()].reduce((n, r) => n + r.chunks.reduce((m, c) => m + c.body.length, 0), 0);
writeFileSync(
  join(OUT, 'manifest.json'),
  JSON.stringify({ createdAt: new Date().toISOString(), subjects: seeds.map((s) => s.subjectId), documents: byLang, facts: facts.length, media: media.length, mediaRefused: refused, skippedSearches: skipped, textBytes, requests, fromCache: cached, userAgent: UA }, null, 2),
);
console.log(`Done: articles ${JSON.stringify(byLang)}, facts ${facts.length}, pictures ${media.length} (refused ${refused}), text ${(textBytes / 1e6).toFixed(1)} MB, ${requests} requests (${cached} from cache).`);
