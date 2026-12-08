/**
 * The practical notebook as a printable page, for sharing with a teacher as a PDF. Every value is escaped: entry text is
 * the student's own typing.
 */

import type { NotebookEntry } from './store';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const SUBJECT_NAME = { chemistry: 'Chemistry', physics: 'Physics', biology: 'Biology' } as const;

export const entryDate = (at: number): string => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function notebookHtml(entries: NotebookEntry[], studentName?: string): string {
  const rows = entries
    .map(
      (e) => `
      <section>
        <h2>${esc(e.title)} <span class="score">${e.score}/${e.max}</span></h2>
        <p class="meta">${esc(SUBJECT_NAME[e.subject])} &middot; ${esc(new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))} &middot; ${esc(e.summary)}</p>
        <ul>${e.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
      </section>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#1b1b2f;padding:28px}
    .brand{color:#3d5afe;font-weight:800;font-size:12px;letter-spacing:.08em;text-transform:uppercase}
    h1{font-size:22px;margin:6px 0 4px}
    .lead{color:#5c5f77;font-size:13px;margin:0 0 18px}
    section{border:1.5px solid #e3e1f5;border-radius:12px;padding:12px 14px;margin-bottom:12px;page-break-inside:avoid}
    h2{font-size:16px;margin:0}
    .score{float:right;color:#04694b}
    .meta{color:#5c5f77;font-size:12px;margin:4px 0 6px}
    ul{margin:0;padding-left:18px;font-size:13px;line-height:1.5}
    .foot{margin-top:20px;color:#8f92a1;font-size:11px}
  </style></head><body>
    <div class="brand">BoshPlus &middot; Practical Lab</div>
    <h1>Practical notebook${studentName ? ` &mdash; ${esc(studentName)}` : ''}</h1>
    <p class="lead">${entries.length} practical${entries.length === 1 ? '' : 's'} done in the BoshPlus Practical Lab, marked by Ollie. These are practice runs on a phone, not a school laboratory record.</p>
    ${rows}
    <p class="foot">Made with BoshPlus.</p>
  </body></html>`;
}
