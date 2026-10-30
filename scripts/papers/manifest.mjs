// Turning one row of metadata (from a manifest, or from another source such as the HND bank) plus its PDF into a library
// record, and refusing anything that is not clearly right. Nothing here publishes: every imported paper waits for review.
import { createHash } from 'node:crypto';

export const PATHS = ['GCE_OL', 'GCE_AL', 'HND', 'BTS'];
export const KINDS = ['question_paper', 'marking_scheme', 'examiner_report', 'specimen'];
export const LANGUAGES = ['en', 'fr', 'bilingual'];
export const MAX_BYTES = 100 * 1024 * 1024;

const PATH_LABEL = { GCE_OL: 'GCE O Level', GCE_AL: 'GCE A Level', HND: 'HND', BTS: 'BTS' };
const KIND_TITLE = { question_paper: '', marking_scheme: 'Marking Guide', examiner_report: 'Examiner Report', specimen: 'Specimen Paper' };

/** A small CSV reader (commas, double quotes, "" inside quotes, CRLF). The first row names the columns. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

const slug = (s) =>
  String(s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** A stable id from what the paper is, so importing the same paper again updates it instead of adding a copy. */
export function paperId(m) {
  const parts = [
    m.academic_path.toLowerCase().replace('_', ''),
    m.subject_id ?? slug(m.subject_code || m.subject_name).slice(0, 40),
    m.exam_year,
    m.exam_session ? slug(m.exam_session).slice(0, 12) : null,
    m.paper_number ? `p${slug(m.paper_number)}` : null,
    m.kind === 'question_paper' ? null : m.kind.replace('_', '-'),
    m.language === 'en' ? null : m.language,
  ];
  return `pp_${parts.filter((p) => p !== null && p !== '').join('_')}`.replace(/[^a-z0-9_.-]/g, '-').slice(0, 123);
}

export function defaultTitle(m) {
  const kind = KIND_TITLE[m.kind];
  return [PATH_LABEL[m.academic_path], m.subject_name, m.exam_year, m.paper_number ? `Paper ${m.paper_number}` : null, kind || null].filter(Boolean).join(' ');
}

const yearNow = () => new Date().getUTCFullYear();

/**
 * Checks one row of metadata. Returns { meta, problems, warnings }: `meta` is the cleaned record (without file facts), or
 * null when there are problems. Column names are those of the manifest (see scripts/papers/README.md).
 */
export function validateMeta(row, catalog) {
  const problems = [];
  const warnings = [];
  const get = (k) => (row[k] === undefined || row[k] === null ? '' : String(row[k]).trim());

  const path = get('path').toUpperCase();
  if (!PATHS.includes(path)) problems.push(`path must be one of ${PATHS.join(', ')} (got "${get('path')}")`);

  let subjectId = get('subject_id') || null;
  let subjectName = get('subject_name') || null;
  let subjectCode = get('subject_code') || null;
  if (subjectId) {
    const s = catalog.subjects.get(subjectId);
    if (!s) problems.push(`subject_id "${subjectId}" is not in the app's subject catalogue`);
    else if (PATHS.includes(path) && s.path !== path) problems.push(`subject_id "${subjectId}" belongs to ${s.path}, not ${path}`);
    else {
      subjectName ??= s.name;
      if (s.code && !subjectCode) subjectCode = s.code.padStart(4, '0');
      else if (s.code && subjectCode && subjectCode.replace(/^0+/, '') !== s.code) warnings.push(`subject_code ${subjectCode} differs from the catalogue's ${s.code} (the catalogue's codes are unverified: check the paper)`);
    }
  } else if (path === 'GCE_OL' || path === 'GCE_AL') {
    problems.push('GCE papers need a subject_id from the app catalogue (for example ol-math)');
  }
  if (!subjectName || subjectName.length < 2) problems.push('subject_name is missing');
  if (subjectCode && !/^[A-Za-z0-9 ./-]{1,20}$/.test(subjectCode)) problems.push(`subject_code "${subjectCode}" is not a code`);

  const specialtyIds = get('specialty_ids') ? get('specialty_ids').split(/[;|]/).map((s) => s.trim()).filter(Boolean) : [];
  for (const id of specialtyIds) {
    const sp = catalog.specialties.get(id);
    if (!sp) problems.push(`specialty "${id}" is not an official ${path} specialty id (src/academic/syllabus/specialties.json)`);
    else if (sp.path !== path) problems.push(`specialty "${id}" belongs to ${sp.path}, not ${path}`);
  }
  if (specialtyIds.length && (path === 'GCE_OL' || path === 'GCE_AL')) problems.push('GCE papers have no specialties');

  const year = Number(get('year'));
  if (!Number.isInteger(year) || year < 1980 || year > yearNow() + 1) problems.push(`year "${get('year')}" is not a real exam year`);

  const kind = (get('kind') || 'question_paper').toLowerCase();
  if (!KINDS.includes(kind)) problems.push(`kind must be one of ${KINDS.join(', ')}`);
  const language = (get('language') || 'en').toLowerCase();
  if (!LANGUAGES.includes(language)) problems.push(`language must be one of ${LANGUAGES.join(', ')}`);
  const access = (get('access') || 'premium').toLowerCase();
  if (access !== 'free' && access !== 'premium') problems.push('access must be free or premium');
  const paperNumber = get('paper_number') || null;
  if (paperNumber && !/^[A-Za-z0-9 ]{1,10}$/.test(paperNumber)) problems.push(`paper_number "${paperNumber}" is not a paper number`);
  const session = get('session') || null;
  if (session && session.length > 40) problems.push('session is too long');
  const description = get('description') || null;
  if (description && description.length > 1000) problems.push('description is too long (1000 characters at most)');
  const title = get('title') || null;
  if (title && (title.length < 3 || title.length > 200)) problems.push('title must be 3 to 200 characters');

  if (problems.length) return { meta: null, problems, warnings };
  const meta = {
    academic_path: path,
    subject_id: subjectId,
    subject_name: subjectName,
    subject_code: subjectCode,
    specialty_ids: specialtyIds,
    exam_year: year,
    exam_session: session,
    paper_number: paperNumber,
    kind,
    language,
    description,
    access,
    source: get('source') === 'hnd_bank' ? 'hnd_bank' : 'manual',
    source_ref: get('source_ref') || null,
  };
  meta.title = title ?? defaultTitle(meta);
  meta.id = get('id') || paperId(meta);
  if (!/^pp_[a-z0-9][a-z0-9_.-]{2,120}$/.test(meta.id)) return { meta: null, problems: [`id "${meta.id}" must look like pp_ol_ol-math_2023_p1`], warnings };
  return { meta, problems, warnings };
}

/**
 * Facts about the file itself: is it a PDF, how big, its sha256 and md5, and roughly how many pages (counted from the
 * page objects; null when it cannot tell, for example in compressed object streams).
 */
export function pdfFacts(bytes) {
  const problems = [];
  if (!bytes || bytes.length === 0) problems.push('the file is empty');
  else if (bytes.length > MAX_BYTES) problems.push(`the file is ${(bytes.length / 1e6).toFixed(1)} MB; the limit is 100 MB`);
  if (bytes?.length && Buffer.from(bytes.subarray(0, 5)).toString('latin1') !== '%PDF-') problems.push('the file is not a PDF');
  if (bytes?.length && !Buffer.from(bytes.subarray(Math.max(0, bytes.length - 2048))).toString('latin1').includes('%%EOF')) problems.push('the PDF looks cut off (no %%EOF at the end)');
  const text = bytes?.length ? Buffer.from(bytes).toString('latin1') : '';
  const pages = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  return {
    problems,
    bytes: bytes?.length ?? 0,
    sha256: createHash('sha256').update(bytes ?? Buffer.alloc(0)).digest('hex'),
    md5: createHash('md5').update(bytes ?? Buffer.alloc(0)).digest('hex'),
    pages: pages > 0 && pages <= 2000 ? pages : null,
  };
}

/** Where the file goes in the bucket: named after the paper and its content, so a corrected file never overwrites the old one in place. */
export const storagePathFor = (id, sha256) => `papers/${id.replace(/^pp_/, '')}.${sha256.slice(0, 12)}.pdf`;
