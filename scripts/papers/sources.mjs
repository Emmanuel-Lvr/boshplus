// Where papers to import come from. A source is anything that yields { file, row, ref }:
//   file  the PDF's path on this computer
//   row   its metadata, with the manifest's column names (see README.md); checked by validateMeta, never trusted
//   ref   how to find it again in the source (shown in the report)
// New sources (a scanner's export, the HND bank) only need to yield the same thing; the import does the rest.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join, resolve } from 'node:path';

import { parseCsv } from './manifest.mjs';

/** A manifest (CSV or JSON array) whose `file` column names a PDF in `dir`. */
export function manifestSource(manifestPath, dir) {
  const text = readFileSync(manifestPath, 'utf8');
  const rows = extname(manifestPath).toLowerCase() === '.json' ? JSON.parse(text) : parseCsv(text);
  if (!Array.isArray(rows)) throw new Error('A JSON manifest must be an array of rows');
  return {
    name: 'manifest',
    *candidates() {
      for (const [i, row] of rows.entries()) {
        const file = String(row.file ?? '').trim();
        // A file name only: the manifest must not reach outside the folder it describes.
        const safe = file && basename(file) === file && !isAbsolute(file);
        yield { file: safe ? join(dir, file) : null, row, ref: `${basename(manifestPath)} row ${i + 2}${file ? ` (${file})` : ''}` };
      }
    },
  };
}

/**
 * Papers re-typeset by the HND bank pipeline (services/hnd-bank), for later: a folder of `<exam id>.pdf` (made with
 * `hndbank render`, kind "original") each next to `<exam id>.json` holding that paper's row in `hnd_exams`
 * (supabase/migrations/0008). The bank's specialty codes (for example SWE) are not official specialty ids, so each JSON
 * also needs `specialty_ids` (or pass one for the whole folder). These PDFs are re-typeset from scans, not facsimiles,
 * and the title says so; like every import they wait for review, rights included.
 */
export function hndBankSource(dir, { specialtyIds = [] } = {}) {
  return {
    name: 'hnd-bank',
    *candidates() {
      for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
        const examId = name.slice(0, -5);
        const exam = JSON.parse(readFileSync(join(dir, name), 'utf8'));
        const pdf = join(dir, `${examId}.pdf`);
        const subject = exam.subject ?? exam.subjectName ?? null;
        const ids = exam.specialty_ids ?? specialtyIds;
        yield {
          file: existsSync(pdf) ? pdf : null,
          ref: `hnd-bank ${examId}`,
          row: {
            path: 'HND',
            subject_name: subject,
            subject_code: exam.subject_code ?? null,
            specialty_ids: Array.isArray(ids) ? ids.join(';') : String(ids ?? ''),
            year: exam.exam_year ?? exam.year,
            session: exam.exam_session ?? null,
            paper_number: exam.paper_number ?? null,
            kind: 'question_paper',
            language: exam.language === 'fr' ? 'fr' : 'en',
            title: subject && (exam.exam_year ?? exam.year) ? `HND ${subject} ${exam.exam_year ?? exam.year}${exam.paper_number ? ` Paper ${exam.paper_number}` : ''} (re-typeset)` : '',
            description: 'Re-typeset by BoshPlus from a scanned paper; the layout is not the original.',
            access: 'premium',
            source: 'hnd_bank',
            source_ref: examId,
          },
        };
      }
    },
  };
}

export const resolveDir = (d) => resolve(process.cwd(), d);
